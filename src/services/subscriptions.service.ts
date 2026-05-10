import { Mailer, type SignalType } from '../models/Mailer';
import {
  Subscription,
  toPublicSubscription,
  type PublicSubscription,
  type SubscriptionDoc,
  type SubscriptionStatus,
} from '../models/Subscription';
import { ErrorCode, HttpError } from '../middleware/errors';
import { buildPage, decodeCursor, type Page } from '../middleware/pagination';
import { validateSubscriptionConfig } from './signals/configSchemas';

export const subscribeUser = async (input: {
  userId: string;
  mailerSlug: string;
  config: unknown;
}): Promise<PublicSubscription> => {
  const mailer = await Mailer.findOne({ slug: input.mailerSlug, active: true });
  if (!mailer) throw new HttpError(404, 'Mailer not found', ErrorCode.NotFound);

  const cleanConfig = validateSubscriptionConfig(mailer.signalType as SignalType, input.config);

  // Idempotent on (userId, mailerId): if one exists in any status — including
  // `canceled` from a soft-cancel — we re-activate it with the new config.
  // This is what makes "I changed my mind" a one-click subscribe again.
  const existing = await Subscription.findOne({ userId: input.userId, mailerId: mailer._id });
  if (existing) {
    existing.config = cleanConfig;
    existing.signalType = mailer.signalType;
    existing.mailerSlug = mailer.slug;
    existing.status = 'active';
    await existing.save();
    return toPublicSubscription(existing);
  }

  const created = await Subscription.create({
    userId: input.userId,
    mailerId: mailer._id,
    mailerSlug: mailer.slug,
    signalType: mailer.signalType,
    config: cleanConfig,
    status: 'active',
  });
  return toPublicSubscription(created);
};

export interface ListSubscriptionsOptions {
  limit?: number;
  cursor?: string;
  /**
   * Include rows where `status === 'canceled'`. Defaults to `false` so the
   * dashboard never shows zombies; the dispatcher and an eventual admin
   * audit view are the only callers that should pass `true`.
   */
  includeCanceled?: boolean;
}

/**
 * Cursor-paginated, newest-first subscriptions for a user.
 *
 * Sort is `_id: -1` (newest first) and the cursor is a strict less-than
 * on `_id`. ObjectIds are monotonically increasing so this is order-stable
 * even if `createdAt` ties.
 */
export const listSubscriptionsForUser = async (
  userId: string,
  opts: ListSubscriptionsOptions = {},
): Promise<Page<PublicSubscription>> => {
  const { limit = 100, cursor, includeCanceled = false } = opts;

  const filter: Record<string, unknown> = {
    userId,
    ...(includeCanceled ? {} : { status: { $ne: 'canceled' } }),
    ...(cursor ? { _id: { $lt: decodeCursor(cursor) } } : {}),
  };

  const docs = await Subscription.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .exec();

  return buildPage<SubscriptionDoc, PublicSubscription>(docs, limit, toPublicSubscription);
};

export const updateSubscriptionStatus = async (
  userId: string,
  subscriptionId: string,
  status: SubscriptionStatus,
): Promise<PublicSubscription> => {
  const sub = await Subscription.findOne({ _id: subscriptionId, userId });
  if (!sub) throw new HttpError(404, 'Subscription not found', ErrorCode.NotFound);
  sub.status = status;
  await sub.save();
  return toPublicSubscription(sub);
};

/**
 * Soft-cancel a subscription.
 *
 * The row is preserved with `status: 'canceled'` so we keep the audit
 * trail (when did they cancel?, what config were they using?) and so a
 * later "I changed my mind" subscribe just flips the status back. The
 * dashboard filters canceled rows out by default — see
 * `listSubscriptionsForUser`.
 */
export const cancelSubscription = async (userId: string, subscriptionId: string): Promise<void> => {
  const sub = await Subscription.findOne({ _id: subscriptionId, userId });
  if (!sub) throw new HttpError(404, 'Subscription not found', ErrorCode.NotFound);
  // Idempotent: re-cancelling a canceled sub is a no-op.
  if (sub.status === 'canceled') return;
  sub.status = 'canceled';
  await sub.save();
};
