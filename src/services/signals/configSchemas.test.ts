import { ZodError } from 'zod';
import { describe, expect, it } from 'vitest';

import {
  configSchemas,
  freezeConfigSchema,
  hailConfigSchema,
  mockConfigSchema,
  serviceAreaZipsSchema,
  validateSubscriptionConfig,
} from './configSchemas';
import { SIGNAL_TYPES } from '../../models/Mailer';
import { ErrorCode, HttpError } from '../../middleware/errors';

/**
 * `configSchemas` is the source of truth the API uses to validate every
 * inbound subscription config. It is derived from `SIGNAL_DEFINITIONS`
 * so the tests below pin three guarantees:
 *
 *   1. `configSchemas` covers every entry in `SIGNAL_TYPES` with no
 *      drift between the model union and the validator registry.
 *   2. Each schema accepts a representative happy payload and rejects
 *      the most likely bad payloads (bad ZIPs, out-of-range numbers).
 *   3. `validateSubscriptionConfig` returns the parsed config and throws
 *      a typed `HttpError(500, internal)` on an unknown signal type.
 *
 * Add a new signal definition under `services/signals/definitions/` and
 * the parity assertion below will break until you also add a happy /
 * sad-path test alongside the others in this file.
 */

describe('serviceAreaZipsSchema', () => {
  it('accepts up to 50 valid 5-digit ZIPs and dedupes silently', () => {
    const out = serviceAreaZipsSchema.parse(['78701', '78701', '02141']);
    expect(out).toEqual(['78701', '02141']);
  });

  it('trims whitespace before validating', () => {
    const out = serviceAreaZipsSchema.parse([' 78701 ']);
    expect(out).toEqual(['78701']);
  });

  it('rejects empty service areas', () => {
    expect(() => serviceAreaZipsSchema.parse([])).toThrow(ZodError);
  });

  it('rejects non-5-digit ZIPs', () => {
    expect(() => serviceAreaZipsSchema.parse(['ABCDE'])).toThrow(ZodError);
    expect(() => serviceAreaZipsSchema.parse(['1234'])).toThrow(ZodError);
    expect(() => serviceAreaZipsSchema.parse(['123456'])).toThrow(ZodError);
  });

  it('caps the list at 50 entries', () => {
    const tooMany = Array.from({ length: 51 }, (_, i) => String(10000 + i).padStart(5, '0'));
    expect(() => serviceAreaZipsSchema.parse(tooMany)).toThrow(ZodError);
  });
});

describe('configSchemas registry', () => {
  it('has an entry for every SignalType in SIGNAL_TYPES', () => {
    for (const signal of SIGNAL_TYPES) {
      expect(configSchemas[signal]).toBeDefined();
    }
    // And nothing extra — a stray entry would mean the model union is stale.
    expect(Object.keys(configSchemas).sort()).toEqual([...SIGNAL_TYPES].sort());
  });
});

describe('per-signal config schemas', () => {
  it('mock: applies default minScore=0.5 and validates ZIPs', () => {
    const out = mockConfigSchema.parse({ zips: ['78701'] });
    expect(out.minScore).toBe(0.5);
  });

  it('hail: defaults minHailSizeIn=1 and rejects sizes outside 0.25..4 inches', () => {
    const out = hailConfigSchema.parse({ zips: ['78701'] });
    expect(out.minHailSizeIn).toBe(1);
    expect(() => hailConfigSchema.parse({ zips: ['78701'], minHailSizeIn: 0 })).toThrow(ZodError);
    expect(() => hailConfigSchema.parse({ zips: ['78701'], minHailSizeIn: 99 })).toThrow(ZodError);
  });

  it('freeze: defaults thresholdTempF=28 and durationHours=4', () => {
    const out = freezeConfigSchema.parse({ zips: ['78701'] });
    expect(out.thresholdTempF).toBe(28);
    expect(out.durationHours).toBe(4);
  });

  it('freeze: rejects durations outside 1..72 hours', () => {
    expect(() => freezeConfigSchema.parse({ zips: ['78701'], durationHours: 0 })).toThrow(ZodError);
    expect(() => freezeConfigSchema.parse({ zips: ['78701'], durationHours: 100 })).toThrow(
      ZodError,
    );
  });
});

describe('validateSubscriptionConfig', () => {
  it('returns the parsed config when the signal type is registered', () => {
    const out = validateSubscriptionConfig('hail', {
      zips: ['78701'],
      minHailSizeIn: 1.25,
    });
    expect(out.zips).toEqual(['78701']);
    expect(out.minHailSizeIn).toBe(1.25);
  });

  it('throws HttpError(500, internal) on an unregistered signal type', () => {
    // Cast: this is the exact "drift" case the function guards against.
    const ghost = 'mystery_signal' as never;
    expect(() => validateSubscriptionConfig(ghost, {})).toThrow(HttpError);
    try {
      validateSubscriptionConfig(ghost, {});
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError);
      const e = err as HttpError;
      expect(e.status).toBe(500);
      expect(e.code).toBe(ErrorCode.Internal);
    }
  });

  it('lets ZodError bubble up for the global error handler to flatten', () => {
    expect(() => validateSubscriptionConfig('hail', { zips: [] })).toThrow(ZodError);
  });
});
