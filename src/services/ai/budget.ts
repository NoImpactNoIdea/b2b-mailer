import mongoose from 'mongoose';

import { env } from '../../config/env';
import { logger } from '../../config/logger';
import type { AIFeature } from './types';

/**
 * Daily, per-process token cap shared across every AI feature.
 *
 * Why a Mongo-backed cap and not in-memory: production runs the
 * dispatcher as a one-off Heroku dyno, the API as web dynos, and
 * occasionally `heroku run`s. They all share one budget. An in-memory
 * counter would let any of those dynos blow past the cap independently.
 *
 * Storage: a single doc at `_id='global'` in `ai_budget`. Each call
 * does a conditional `findOneAndUpdate` that increments tokens only
 * when the new total stays within the cap and the day hasn't rolled.
 *
 * No Mongoose model on purpose — this is infra plumbing, same as
 * `dispatcher_locks`.
 */

const COLLECTION = 'ai_budget';
const BUDGET_ID = 'global';

interface BudgetDoc {
  _id: string;
  /** UTC YYYY-MM-DD string. Reset trigger when this changes. */
  day: string;
  tokensUsed: number;
  updatedAt: Date;
}

const today = (): string => new Date().toISOString().slice(0, 10);

const getCollection = () => {
  const db = mongoose.connection.db;
  if (!db) throw new Error('[ai/budget] mongoose connection is not ready');
  return db.collection<BudgetDoc>(COLLECTION);
};

export interface ChargeOk {
  ok: true;
  tokensUsedToday: number;
  capacity: number;
}

export interface ChargeRejected {
  ok: false;
  reason: 'budget_exceeded' | 'cap_zero';
  tokensUsedToday: number;
  capacity: number;
}

export type ChargeResult = ChargeOk | ChargeRejected;

/**
 * Atomically reserve `tokens` against today's budget for `feature`.
 *
 * The increment is conditional: the update only runs when the post-
 * increment total stays at or below `AI_DAILY_TOKEN_CAP`. If the cap
 * has already rolled to a new UTC day, we reset to today first.
 *
 * Returns `{ ok: false, reason: 'budget_exceeded' }` when over cap —
 * callers should treat this as a graceful skip, not an exception.
 */
export const chargeTokens = async (feature: AIFeature, tokens: number): Promise<ChargeResult> => {
  const cap = env.AI_DAILY_TOKEN_CAP;
  if (cap <= 0) {
    return { ok: false, reason: 'cap_zero', tokensUsedToday: 0, capacity: 0 };
  }

  const day = today();
  const coll = getCollection();
  const now = new Date();

  // Step 1: ensure today's doc exists / is reset for the new day.
  await coll.updateOne(
    { _id: BUDGET_ID },
    {
      $setOnInsert: { _id: BUDGET_ID, tokensUsed: 0, day, updatedAt: now },
    },
    { upsert: true },
  );

  // If the day rolled, reset counter atomically. Use a guarded update
  // so two callers racing on the rollover don't double-reset.
  await coll.updateOne(
    { _id: BUDGET_ID, day: { $ne: day } },
    { $set: { day, tokensUsed: 0, updatedAt: now } },
  );

  // Step 2: conditional increment. The filter ensures we never push
  // tokensUsed past the cap.
  const result = await coll.findOneAndUpdate(
    {
      _id: BUDGET_ID,
      day,
      tokensUsed: { $lte: cap - tokens },
    },
    { $inc: { tokensUsed: tokens }, $set: { updatedAt: now } },
    { returnDocument: 'after' },
  );

  if (!result) {
    const current = await coll.findOne({ _id: BUDGET_ID });
    logger.warn(
      { feature, requested: tokens, day, tokensUsedToday: current?.tokensUsed ?? 0, cap },
      '[ai/budget] charge rejected — over cap',
    );
    return {
      ok: false,
      reason: 'budget_exceeded',
      tokensUsedToday: current?.tokensUsed ?? 0,
      capacity: cap,
    };
  }

  return { ok: true, tokensUsedToday: result.tokensUsed, capacity: cap };
};

/** Read-only snapshot of today's spend. Used by the admin budget endpoint. */
export const readBudgetSnapshot = async (): Promise<{
  day: string;
  tokensUsed: number;
  capacity: number;
}> => {
  const coll = getCollection();
  const day = today();
  const doc = await coll.findOne({ _id: BUDGET_ID });
  // If the doc is from a previous day, treat today's usage as zero —
  // the next `chargeTokens` will reset it for real.
  if (!doc || doc.day !== day) {
    return { day, tokensUsed: 0, capacity: env.AI_DAILY_TOKEN_CAP };
  }
  return { day: doc.day, tokensUsed: doc.tokensUsed, capacity: env.AI_DAILY_TOKEN_CAP };
};
