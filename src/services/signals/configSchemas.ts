import type { z } from 'zod';
import type { SignalType } from '../../models/Mailer';
import { ErrorCode, HttpError } from '../../middleware/errors';
import { SIGNAL_DEFINITIONS } from './definitions';

/**
 * Per-signal config schema lookup.
 *
 * Derived from `SIGNAL_DEFINITIONS` so adding a new signal does NOT
 * require touching this file. Each definition's `configSchema` is
 * indexed by its `type` and re-exported here as the public lookup
 * surface every route uses to validate a `Subscription.config`.
 */
export const configSchemas: Record<SignalType, z.ZodTypeAny> = Object.fromEntries(
  SIGNAL_DEFINITIONS.map((d) => [d.type, d.configSchema]),
) as Record<SignalType, z.ZodTypeAny>;

/**
 * Validate `raw` against the schema registered for `signalType`.
 *
 * Throws an `HttpError` (not a generic `Error`) on the unhappy paths so
 * the global error handler can render a structured 400/500 instead of
 * an opaque "Internal Server Error". Zod parse failures bubble as
 * `ZodError`, which the error handler already converts to a 400.
 */
export const validateSubscriptionConfig = (
  signalType: SignalType,
  raw: unknown,
): Record<string, unknown> => {
  const schema = configSchemas[signalType];
  if (!schema) {
    // Internal drift: a mailer references a signal that we never registered
    // a definition for. Surface it as a typed 500 so logs can pick up the
    // code.
    throw new HttpError(
      500,
      `No config schema registered for signal: ${signalType}`,
      ErrorCode.Internal,
    );
  }
  return schema.parse(raw) as Record<string, unknown>;
};

// Convenience re-exports so call sites that need a specific schema
// (rare; usually they go through `configSchemas` or the definition)
// can still find it. Keep this list small — most callers should not
// know about individual schemas at all.
export { mockConfigSchema } from './definitions/mock';
export { hailConfigSchema } from './definitions/hail';
export { freezeConfigSchema } from './definitions/freeze';
export { serviceAreaZipsSchema } from './definitions/_shared';
