import mongoose from 'mongoose';

import { env } from '../../config/env';
import { logger } from '../../config/logger';
import type { AIFeature, AIRunResult } from './types';

/**
 * Structured logging for every AI call. Pino is always emitted; the
 * Mongo `ai_calls` collection is opt-in via `AI_PERSIST_TRACES=true`
 * for cost / latency analytics.
 *
 * No Mongoose model — these rows are write-only telemetry, never read
 * by feature code.
 */

const COLLECTION = 'ai_calls';

interface AICallRow {
  feature: AIFeature;
  model: string;
  ok: boolean;
  stopKind: AIRunResult['stop']['kind'];
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  /** Optional contextual ids — present when the caller has them. */
  userId?: string;
  mailerId?: string;
  /** Number of tool invocations during the run. */
  toolCallCount: number;
  createdAt: Date;
}

export interface TraceContext {
  feature: AIFeature;
  model: string;
  userId?: string;
  mailerId?: string;
}

export const recordTrace = async (ctx: TraceContext, result: AIRunResult): Promise<void> => {
  // Always log. This is the primary signal during dev + day-to-day ops.
  logger.info(
    {
      feature: ctx.feature,
      model: ctx.model,
      ok: result.ok,
      stop: result.stop.kind,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      durationMs: result.durationMs,
      toolCalls: result.toolCalls.length,
      userId: ctx.userId,
      mailerId: ctx.mailerId,
    },
    '[ai] call',
  );

  if (!env.aiPersistTraces) return;

  try {
    const db = mongoose.connection.db;
    if (!db) return;
    const row: AICallRow = {
      feature: ctx.feature,
      model: ctx.model,
      ok: result.ok,
      stopKind: result.stop.kind,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      durationMs: result.durationMs,
      toolCallCount: result.toolCalls.length,
      createdAt: new Date(),
      ...(ctx.userId ? { userId: ctx.userId } : {}),
      ...(ctx.mailerId ? { mailerId: ctx.mailerId } : {}),
    };
    await db.collection<AICallRow>(COLLECTION).insertOne(row);
  } catch (err) {
    // Tracing is best-effort. Never let analytics drop a feature.
    logger.warn({ err, feature: ctx.feature }, '[ai] failed to persist trace');
  }
};
