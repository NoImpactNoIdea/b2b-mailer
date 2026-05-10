import mongoose from 'mongoose';
import { logger } from '../config/logger';

/**
 * Single-flight lock for the signal dispatcher. Both the cron path
 * (`runScheduled`) and the admin "fire now" route go through
 * `withDispatcherLock` so two runs can never overlap and double-fire.
 *
 * Storage shape: a single document at `_id = 'global'` in the
 * `dispatcher_locks` collection holding `holderId` and `expiresAt`.
 * A second runner can take over the lock once `expiresAt` is in the
 * past, so a crashed run never permanently blocks future runs.
 *
 * No Mongoose model on purpose — this is infra plumbing, not a domain
 * entity, and we want the raw `findOneAndUpdate` semantics without
 * schema validation overhead. The collection only ever holds one
 * document, so there's no growth concern and no TTL index needed.
 */

const COLLECTION = 'dispatcher_locks';
const LOCK_ID = 'global';

/**
 * 15 minutes. Comfortably above any normal `runOnce` duration (a full
 * pass over due subscriptions on the current scale takes seconds), and
 * comfortably below the smallest Heroku Scheduler cadence (10 minutes)
 * — so a stuck run is reclaimed by the next tick rather than blocking
 * the platform indefinitely.
 */
const DEFAULT_TTL_MS = 15 * 60 * 1000;

interface LockDoc {
  _id: string;
  holderId: string;
  acquiredAt: Date;
  expiresAt: Date;
}

const getCollection = () => {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('[dispatcherLock] mongoose connection is not ready');
  }
  return db.collection<LockDoc>(COLLECTION);
};

const isDuplicateKeyError = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;

export interface AcquireOptions {
  /** How long the lock is valid before another runner may take over. */
  ttlMs?: number;
}

/**
 * Try to claim the dispatcher lock for `holderId`. Returns `true` if we
 * got it (either fresh or by reclaiming an expired lock), `false` if
 * another active runner already holds it.
 */
export const tryAcquireLock = async (
  holderId: string,
  options: AcquireOptions = {},
): Promise<boolean> => {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const coll = getCollection();

  // Path 1: fresh claim. Succeeds when no document exists yet (first
  // run ever, or a clean release left no doc behind).
  try {
    await coll.insertOne({
      _id: LOCK_ID,
      holderId,
      acquiredAt: now,
      expiresAt,
    });
    return true;
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
  }

  // Path 2: a doc already exists. Take it over only if its `expiresAt`
  // is in the past — i.e. the previous holder crashed or hung past TTL.
  // The conditional filter here is what makes this safe under
  // concurrent runners: at most one of them matches the predicate.
  const result = await coll.findOneAndUpdate(
    { _id: LOCK_ID, expiresAt: { $lt: now } },
    { $set: { holderId, acquiredAt: now, expiresAt } },
    { returnDocument: 'after' },
  );

  return result?.holderId === holderId;
};

/**
 * Release the lock IFF we still hold it. The `holderId` predicate is
 * what makes this safe when our run overran TTL and another runner
 * already took over: we never delete someone else's lock.
 */
export const releaseLock = async (holderId: string): Promise<void> => {
  const coll = getCollection();
  await coll.deleteOne({ _id: LOCK_ID, holderId });
};

export type LockOutcome<T> = { acquired: true; result: T } | { acquired: false };

/**
 * Acquire the dispatcher lock, run `fn`, then release. Returns
 * `{ acquired: false }` (NOT an error) if another run holds the lock —
 * an overlap is the expected outcome of a slow run + the next
 * scheduled tick, not a bug.
 */
export const withDispatcherLock = async <T>(
  holderId: string,
  fn: () => Promise<T>,
  options: AcquireOptions = {},
): Promise<LockOutcome<T>> => {
  const acquired = await tryAcquireLock(holderId, options);
  if (!acquired) {
    logger.info({ holderId }, '[dispatcherLock] another run holds the lock; skipping');
    return { acquired: false };
  }

  try {
    const result = await fn();
    return { acquired: true, result };
  } finally {
    try {
      await releaseLock(holderId);
    } catch (err) {
      // Failing to release is non-fatal: the lock will time out at TTL
      // and the next runner will reclaim it. Log loudly so it's visible
      // if it starts happening repeatedly.
      logger.warn({ err, holderId }, '[dispatcherLock] failed to release lock');
    }
  }
};
