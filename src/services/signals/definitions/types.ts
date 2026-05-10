import type { z } from 'zod';
import type { Vertical } from '../../../models/vertical';
import type { SignalProvider } from '../types';

/**
 * The single source of truth for a signal type.
 *
 * Every signal that ships in the catalog corresponds to exactly one
 * `SignalDefinition`. The definition owns:
 *
 *   - the stable enum value (`type`) the rest of the system keys off of
 *   - the per-subscription Zod schema (validates user-supplied config)
 *   - the provider implementation (evaluates the signal at dispatch time)
 *   - the default catalog metadata used by the seed script
 *
 * Adding a new signal = drop one new file under `definitions/`, add it to
 * the array in `definitions/index.ts`. From there `SIGNAL_TYPES`, the
 * `configSchemas` validator lookup, the provider registry, and the seed
 * catalog all derive from this single source — there is no parallel
 * registry to keep in sync.
 */
export interface SignalDefinition<
  TType extends string = string,
  TConfig extends Record<string, unknown> = Record<string, unknown>,
> {
  /** Stable enum value, snake_case. Persisted on Mailer documents. */
  type: TType;

  /** Primary vertical this signal targets. Surfaced on the catalog page. */
  vertical: Vertical;

  /** Default catalog metadata used by the seed script. */
  catalog: {
    /** URL-safe slug; the canonical mailer slug for this signal type. */
    slug: string;
    /** Display name used in the catalog and on cards. */
    name: string;
    /** Catalog description (1–2 sentences, plain text). */
    description: string;
    /** Default cadence between dispatcher evaluations, in minutes. */
    defaultCadenceMinutes: number;
    /**
     * Whether the seeded mailer shows up in the public catalog. Defaults
     * to `true`. Set `false` for internal/demo signals so the marketing
     * surface only shows trade-targeted mailers; direct-slug subscribes
     * still work for testing because the single-mailer endpoint does not
     * apply the public filter.
     */
    isPublic?: boolean;
  };

  /**
   * Per-subscription Zod schema. We use `z.ZodType<Out, Def, In = unknown>`
   * (rather than `z.ZodSchema<T>`) so schemas with `.default()` and
   * `.transform(...)` are assignable: their input type is `unknown` (raw
   * JSON from the API boundary), and only the output type — what every
   * `Subscription.config` ends up looking like — is pinned to `TConfig`.
   */
  configSchema: z.ZodType<TConfig, z.ZodTypeDef, unknown>;

  /**
   * Provider implementation. Generic on the literal type so each
   * definition can pin its `signalType` precisely (`'hail'`, `'freeze'`)
   * without losing type safety.
   */
  provider: SignalProvider<TType>;
}
