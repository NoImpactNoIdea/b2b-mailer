import type { ZodTypeAny } from 'zod';

export interface SignalEvaluationContext {
  subscriptionId: string;
  config: unknown;
  // null on the first run; otherwise the last time we evaluated this sub.
  since: Date | null;
  user: { id: string; email: string; name?: string };
  mailer: { id: string; slug: string; name: string };
}

export type SignalEvaluation =
  | { fired: false; reason?: string }
  | {
      fired: true;
      title: string;
      summary: string;
      details?: Record<string, unknown>;
      occurredAt?: Date;
    };

/**
 * One per `signalType`. Most callers can ignore the type parameter and
 * use the default `SignalProvider` (string-typed `signalType`); signal
 * definitions pin a literal (`SignalProvider<'hail'>`) so each
 * definition's identity stays precise.
 *
 * Adding a new mailer family = create a `SignalDefinition` in
 * `services/signals/definitions/` and register it in
 * `definitions/index.ts`. The dispatcher, validator, registry, and
 * seed script all derive from there — no other code changes.
 */
export interface SignalProvider<TType extends string = string> {
  signalType: TType;
  configSchema: ZodTypeAny;
  evaluate(ctx: SignalEvaluationContext): Promise<SignalEvaluation>;
}
