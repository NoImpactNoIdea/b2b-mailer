import crypto from 'node:crypto';
import { z } from 'zod';
import type { SignalDefinition } from './types';
import { serviceAreaZipsSchema } from './_shared';

/**
 * Mock signal — the deterministic in-process signal we use for development,
 * smoke tests, and demos. Stays in production code on purpose: it's the
 * one signal that exercises the full dispatcher → email pipeline without
 * any upstream dependency, so it doubles as a permanent canary.
 */

export const mockConfigSchema = z.object({
  zips: serviceAreaZipsSchema,
  /** 0..1, higher means fewer alerts. */
  minScore: z.number().min(0).max(1).default(0.5),
});

export type MockConfig = z.infer<typeof mockConfigSchema>;

export const mockDefinition: SignalDefinition<'mock', MockConfig> = {
  type: 'mock',
  vertical: 'other',
  catalog: {
    slug: 'demo-signal',
    name: 'Demo Signal',
    description:
      'A deterministic mock mailer for development and demos. Fires reliably so you can exercise the dispatch + email pipeline end to end.',
    defaultCadenceMinutes: 5,
    // Hide from the public catalog so trade-business visitors only see
    // real signals. Subscribers can still reach it via /subscribe/demo-signal
    // for end-to-end smoke tests.
    isPublic: false,
  },
  configSchema: mockConfigSchema,
  provider: {
    signalType: 'mock',
    configSchema: mockConfigSchema,
    async evaluate(ctx) {
      const config = mockConfigSchema.parse(ctx.config);

      // Deterministic per (subscription, day): the same subscription
      // either fires or doesn't on a given day, so demos and tests are
      // reproducible without faking the clock.
      const day = new Date().toISOString().slice(0, 10);
      const hash = crypto.createHash('sha256').update(`${ctx.subscriptionId}:${day}`).digest();
      const score = hash[0]! / 255;

      if (score < config.minScore) {
        return {
          fired: false,
          reason: `score ${score.toFixed(2)} < threshold ${config.minScore}`,
        };
      }

      const sampleZip = config.zips[0] ?? 'your area';

      return {
        fired: true,
        title: `${ctx.mailer.name}: signal triggered`,
        summary: `Today's mock signal scored ${score.toFixed(2)} for ${sampleZip}.`,
        details: {
          score: Number(score.toFixed(3)),
          zips: config.zips,
          threshold: config.minScore,
        },
        occurredAt: new Date(),
      };
    },
  },
};
