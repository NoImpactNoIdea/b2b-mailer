import type { SignalDefinition } from './types';
import { mockDefinition } from './mock';
import { hailDefinition } from './hail';
import { freezeDefinition } from './freeze';

/**
 * The single source of truth for every signal that ships in the catalog.
 *
 * Adding a new signal:
 *
 *   1. Create `src/services/signals/definitions/<type>.ts` exporting a
 *      `SignalDefinition<'<type>', YourConfig>`.
 *   2. Add it to the `SIGNAL_DEFINITIONS` tuple below.
 *   3. (Frontend) Add a presentation entry in
 *      `frontend/src/lib/signalPresentation.ts`, threshold formatter in
 *      `frontend/src/lib/subscriptionFormat.ts`, form fields in
 *      `frontend/src/components/subscriptions/SubscriptionConfigForm.tsx`,
 *      and a preview in
 *      `frontend/src/components/subscriptions/EmailPreview.tsx`.
 *
 * Backend-side that's it. `Mailer.SIGNAL_TYPES`, the `configSchemas`
 * lookup the validator uses, the provider registry the dispatcher uses,
 * and the seed catalog all derive from `SIGNAL_DEFINITIONS`.
 *
 * The `as const` cast here is what lets TypeScript narrow
 * `SignalType` to a literal union of the registered `type` strings.
 */
export const SIGNAL_DEFINITIONS = [mockDefinition, hailDefinition, freezeDefinition] as const;

export type SignalType = (typeof SIGNAL_DEFINITIONS)[number]['type'];

/**
 * Non-empty tuple of every registered signal type. Typed as
 * `[SignalType, ...SignalType[]]` (rather than just `SignalType[]`) so
 * `z.enum(SIGNAL_TYPES)` and Mongoose enum validators accept it
 * without a cast at every call site.
 *
 * The runtime value is mutable on purpose so callers like
 * `Mongoose.Schema({ enum: SIGNAL_TYPES })` can take ownership; the
 * authoritative immutable list lives on `SIGNAL_DEFINITIONS as const`.
 */
export const SIGNAL_TYPES: [SignalType, ...SignalType[]] = SIGNAL_DEFINITIONS.map(
  (d) => d.type,
) as [SignalType, ...SignalType[]];

/** Lookup helper used by the validator and the dispatcher. */
export const findSignalDefinition = (type: SignalType): SignalDefinition | undefined =>
  SIGNAL_DEFINITIONS.find((d) => d.type === type);

export type { SignalDefinition };
