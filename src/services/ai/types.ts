/**
 * Shared shapes used across the AI subsystem. Kept tiny on purpose —
 * the public API of `src/services/ai/` is `runChat` + the per-feature
 * helpers (`emailEnricher`, `mailerRecommender`, `mailerDesigner`).
 */
import type { ZodTypeAny } from 'zod';

/**
 * Tag every AI call so logs / tracing / budget attribution can split
 * costs by feature. Add a tag here when shipping a new AI surface
 * (e.g. an LLM-backed signal provider).
 */
export type AIFeature = 'email_enrichment' | 'recommender' | 'mailer_designer';

/**
 * A function the model can call during a tool-using run. We use the
 * Zod schema as the single source of truth: the schema validates the
 * model's arguments at runtime AND we serialize it to JSON Schema for
 * the OpenAI tools payload (handled inside `runChat`).
 */
export interface AIToolDefinition<TResult = unknown> {
  /** Snake-case identifier the model uses to address the tool. */
  name: string;
  /** Plain-language description shown to the model. Be specific. */
  description: string;
  /** Zod schema of the tool's argument object. */
  parameters: ZodTypeAny;
  /**
   * Server-side execution. `runChat` always Zod-parses the model's
   * arguments before invoking, so the handler can safely cast to the
   * inferred shape of `parameters`. We accept `any` here so a tool
   * declared with a specific argument shape is assignable to the
   * `AIToolDefinition[]` collection passed to `runChat`.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (args: any) => Promise<TResult>;
}

/**
 * Chat message shape used internally. Slimmer than OpenAI's full
 * Responses API shape — we only need text content for the cases we
 * support today.
 */
export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Why a run finished. `proposed` is the happy path: a tool call we
 * declared as the loop terminator (e.g. `proposeRecommendation`,
 * `submitMailerDraft`) was invoked, and we return its arguments as the
 * structured output.
 */
export type AIRunStop =
  | { kind: 'proposed'; toolName: string; args: unknown }
  | { kind: 'message'; content: string }
  | { kind: 'max_iterations' }
  | { kind: 'budget_exceeded' }
  | { kind: 'disabled'; reason: string }
  | { kind: 'error'; message: string };

export interface AIToolCallTrace {
  name: string;
  args: unknown;
  result: unknown;
  durationMs: number;
}

export interface AIRunResult {
  ok: boolean;
  stop: AIRunStop;
  toolCalls: AIToolCallTrace[];
  /** Approximate token usage summed across all turns. */
  inputTokens: number;
  outputTokens: number;
  /** Wall-clock duration of the full agent loop. */
  durationMs: number;
}
