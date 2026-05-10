import os from 'node:os';
import { Subscription } from '../models/Subscription';
import { Mailer, type SignalType, type Vertical } from '../models/Mailer';
import { User } from '../models/User';
import { getSignalProvider } from './signals/registry';
import { sendSignalAlertEmail } from '../config/emails';
import { enrichSignalEmail } from './ai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { withDispatcherLock, type AcquireOptions } from './dispatcherLock';

export interface DispatcherStats {
  evaluated: number;
  fired: number;
  delivered: number;
  errors: number;
  skipped: number;
}

export interface RunOptions {
  /** Only evaluate this signalType (debug). */
  signalType?: SignalType;
  /** Only evaluate this single mailer slug (debug). */
  mailerSlug?: string;
  /** Hard cap to avoid runaway runs in dev. */
  limit?: number;
}

/**
 * One pass over all due subscriptions.
 *
 * NOTE: this is the lockless inner entry. Production callers (cron
 * script + admin "fire now" route) go through `runScheduled` so two
 * runs cannot overlap. `runOnce` stays exported for unit tests and
 * any future caller that already holds its own lock.
 *
 * Cadence is enforced per-subscription via the parent mailer's
 * `cadenceMinutes`: a sub is "due" when (now - lastEvaluatedAt) >= cadence.
 */
export const runOnce = async (options: RunOptions = {}): Promise<DispatcherStats> => {
  const stats: DispatcherStats = {
    evaluated: 0,
    fired: 0,
    delivered: 0,
    errors: 0,
    skipped: 0,
  };

  const mailerFilter: Record<string, unknown> = { active: true };
  if (options.signalType) mailerFilter.signalType = options.signalType;
  if (options.mailerSlug) mailerFilter.slug = options.mailerSlug;
  const mailers = await Mailer.find(mailerFilter).exec();
  if (mailers.length === 0) return stats;

  const now = new Date();

  for (const mailer of mailers) {
    const provider = getSignalProvider(mailer.signalType as SignalType);
    if (!provider) {
      stats.skipped++;
      logger.warn(
        { signal: mailer.signalType, mailer: mailer.slug },
        '[dispatcher] no provider registered',
      );
      continue;
    }

    const dueBefore = new Date(now.getTime() - mailer.cadenceMinutes * 60_000);
    const subscriptions = await Subscription.find({
      mailerId: mailer._id,
      status: 'active',
      $or: [{ lastEvaluatedAt: null }, { lastEvaluatedAt: { $lte: dueBefore } }],
    })
      .limit(options.limit ?? 1000)
      .exec();

    for (const sub of subscriptions) {
      stats.evaluated++;
      try {
        const user = await User.findById(sub.userId);
        if (!user) {
          // Orphaned subscription — clean it.
          await Subscription.deleteOne({ _id: sub._id });
          stats.skipped++;
          continue;
        }

        const evaluation = await provider.evaluate({
          subscriptionId: sub._id.toString(),
          config: sub.config,
          since: sub.lastEvaluatedAt ?? null,
          user: {
            id: user._id.toString(),
            email: user.email,
            name: user.name ?? undefined,
          },
          mailer: {
            id: mailer._id.toString(),
            slug: mailer.slug,
            name: mailer.name,
          },
        });

        sub.lastEvaluatedAt = now;

        if (evaluation.fired) {
          stats.fired++;

          // Optional AI polish layer. The provider's evaluation is the
          // ground truth — we only let the LLM REPHRASE the summary
          // (and optionally extend `details`). On any failure we fall
          // back to the original copy so the email always goes out.
          let summary = evaluation.summary;
          let details: Record<string, unknown> | undefined = evaluation.details;
          if (mailer.aiEnrichmentEnabled !== false) {
            const enriched = await enrichSignalEmail({
              user: {
                email: user.email,
                ...(user.name ? { name: user.name } : {}),
              },
              mailer: {
                name: mailer.name,
                slug: mailer.slug,
                vertical: mailer.vertical as Vertical,
                signalType: mailer.signalType as SignalType,
              },
              evaluation: {
                title: evaluation.title,
                summary: evaluation.summary,
                ...(evaluation.details ? { details: evaluation.details } : {}),
              },
            });
            if (!enriched.skipped) {
              summary = enriched.summary;
              if (enriched.details) details = enriched.details;
            } else {
              logger.debug(
                { mailerSlug: mailer.slug, reason: enriched.reason },
                '[dispatcher] enrichment skipped — using provider summary',
              );
            }
          }

          const result = await sendSignalAlertEmail({
            to: user.email,
            ...(user.name ? { recipientName: user.name } : {}),
            mailerName: mailer.name,
            mailerSlug: mailer.slug,
            title: evaluation.title,
            summary,
            ...(details ? { details } : {}),
            occurredAt: evaluation.occurredAt ?? now,
            // Drop the user on their dashboard, where they can pause/edit the
            // signal that fired. Account-level concerns (profile, password,
            // delete account) live separately at /account.
            manageUrl: `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/dashboard`,
          });

          if (result.ok) {
            sub.lastDeliveredAt = now;
            stats.delivered++;
          } else {
            logger.warn(
              {
                subscriptionId: sub._id.toString(),
                mailer: mailer.slug,
                reason: result.reason,
              },
              '[dispatcher] mail not delivered',
            );
            if (!env.isProd && result.skipped) {
              logger.info(
                {
                  to: user.email,
                  mailer: mailer.slug,
                  title: evaluation.title,
                },
                '[dispatcher] would have sent (dev, no SendGrid)',
              );
            }
          }
        }

        await sub.save();
      } catch (err) {
        stats.errors++;
        logger.error(
          { err, subscriptionId: sub._id.toString(), mailer: mailer.slug },
          '[dispatcher] subscription evaluation failed',
        );
      }
    }
  }

  return stats;
};

export interface ScheduledRunResult extends DispatcherStats {
  /** False when another active run held the lock and we skipped. */
  acquired: boolean;
  /** Wall-clock duration of the run, including lock acquisition. */
  durationMs: number;
  /** Identifier of the runner that attempted the lock. */
  holderId: string;
}

/**
 * Build a dispatcher run identifier that's unique per scheduler tick
 * across all runners (Heroku Scheduler one-off dynos, the admin
 * fire-now route, and local dev). The Heroku-provided `DYNO` name
 * disambiguates concurrent dynos; pid + monotonic timestamp covers
 * everything else.
 */
const buildHolderId = (): string => {
  const dyno = process.env.DYNO ?? os.hostname();
  return `${dyno}.${process.pid}.${Date.now()}`;
};

/**
 * Scheduler-safe wrapper around `runOnce`. Acquires a single-flight
 * Mongo-backed lock so the cron tick and admin "fire now" can never
 * overlap and double-fire alert emails.
 *
 * If the lock is already held by another active runner, this returns
 * `{ acquired: false, ...zero stats }` — overlap is the *expected*
 * outcome of a slow run + the next scheduled tick, not an error.
 */
export const runScheduled = async (
  options: RunOptions & AcquireOptions = {},
): Promise<ScheduledRunResult> => {
  const { ttlMs, ...runOptions } = options;
  const holderId = buildHolderId();
  const startedAt = Date.now();

  const outcome = await withDispatcherLock(
    holderId,
    () => runOnce(runOptions),
    ttlMs !== undefined ? { ttlMs } : {},
  );

  const durationMs = Date.now() - startedAt;

  if (!outcome.acquired) {
    return {
      acquired: false,
      durationMs,
      holderId,
      evaluated: 0,
      fired: 0,
      delivered: 0,
      errors: 0,
      skipped: 0,
    };
  }

  return { acquired: true, durationMs, holderId, ...outcome.result };
};
