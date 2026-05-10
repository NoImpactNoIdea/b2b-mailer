/**
 * Verticals — the trade buckets a mailer targets.
 *
 * Lives outside `Mailer.ts` so signal definitions can reference it
 * without forming an import cycle (Mailer.ts re-exports `SIGNAL_TYPES`
 * and `SignalType` from `services/signals/definitions`, which in turn
 * import this file).
 *
 * Adding a vertical = add a string here AND add a display label to
 * `VERTICAL_PRESENTATION` in `frontend/src/lib/signalPresentation.ts`.
 * Keep the list short — verticals only earn a slot once we ship a
 * signal that targets them. `other` is the generic bucket for the
 * dev/demo signal and any future signals that aren't trade-specific.
 */
export const VERTICALS = ['roofing', 'plumbing', 'landscaping', 'other'] as const;
export type Vertical = (typeof VERTICALS)[number];
