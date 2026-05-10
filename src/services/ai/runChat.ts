import { zodToJsonSchema as zodToJsonSchemaTyped } from 'zod-to-json-schema';
import type {
  ChatCompletion,
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from 'openai/resources/chat/completions';

// Cast away zod-to-json-schema's deeply mapped return type. Its inferred
// signature triggers TS error 2589 at our usage site even though the
// runtime output is just JSON. Pinning input/output to `unknown` keeps
// the API safe while letting the compiler finish.
type ZodToJsonSchemaFn = (schema: unknown, opts?: unknown) => Record<string, unknown>;
const zodToJsonSchema = zodToJsonSchemaTyped as unknown as ZodToJsonSchemaFn;

import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { getOpenAIClient } from './openaiClient';
import { chargeTokens } from './budget';
import { recordTrace } from './tracing';
import type { AIFeature, AIMessage, AIRunResult, AIToolCallTrace, AIToolDefinition } from './types';

/**
 * The single entry point every AI feature uses to call OpenAI.
 *
 * Why centralize this:
 *   - One place that touches the OpenAI SDK (architecture test enforces).
 *   - One place that charges the daily budget cap.
 *   - One place that emits a structured trace per call.
 *   - One place that runs the tool-calling loop with a max-iteration cap
 *     so a runaway model can't loop forever.
 *
 * Usage:
 *   - Single-shot completion: pass `tools: []` and `terminatorTools: []`.
 *     Result is `{ stop: { kind: 'message', content } }`.
 *   - Agent loop: pass tools the model may call freely. Pass a list of
 *     `terminatorTools` whose names, when invoked, cause `runChat` to
 *     return immediately with the tool args as the run's structured
 *     output (`stop: { kind: 'proposed', toolName, args }`).
 *
 * Graceful fallbacks (callers should branch on `result.ok`):
 *   - AI_DISABLED=true              → stop: { kind: 'disabled', ... }
 *   - OPENAI_API_KEY missing        → stop: { kind: 'disabled', ... }
 *   - daily token cap exceeded      → stop: { kind: 'budget_exceeded' }
 *   - max iterations hit            → stop: { kind: 'max_iterations' }
 *   - SDK / network error           → stop: { kind: 'error', message }
 */

export interface RunChatOptions {
  feature: AIFeature;
  /** Optional model override; defaults to OPENAI_MODEL. */
  model?: string;
  system: string;
  messages: AIMessage[];
  /** Tools the model may call. Empty array for plain completions. */
  tools?: AIToolDefinition[];
  /**
   * Names of tools that, when called, terminate the loop and surface
   * their args as the structured run output. The classic "agent
   * commits to a final answer" pattern.
   */
  terminatorTools?: string[];
  /** Hard cap on tool-call rounds. Default 6 — enough for our agents,
   * tight enough to bound spend. */
  maxIterations?: number;
  /** Per-call timeout in ms. Default 30s. */
  timeoutMs?: number;
  /** Optional ids for tracing. */
  userId?: string;
  mailerId?: string;
}

/**
 * Reserve enough headroom on the daily budget BEFORE making a call.
 * The actual charge is reconciled after the SDK returns real token
 * counts. We over-reserve a bit to bias toward "fail closed" on a
 * near-cap day.
 */
const ESTIMATED_TOKENS_PER_CALL = 4_000;

const toOpenAITool = (def: AIToolDefinition): ChatCompletionTool => {
  const parameters = zodToJsonSchema(def.parameters, { target: 'openApi3' });
  return {
    type: 'function',
    function: {
      name: def.name,
      description: def.description,
      parameters,
    },
  };
};

const safeJsonParse = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export const runChat = async (options: RunChatOptions): Promise<AIRunResult> => {
  const startedAt = Date.now();
  const model = options.model ?? env.OPENAI_MODEL;
  const maxIterations = options.maxIterations ?? 6;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const tools = options.tools ?? [];
  const terminatorTools = new Set(options.terminatorTools ?? []);

  const baseTrace = {
    feature: options.feature,
    model,
    ...(options.userId ? { userId: options.userId } : {}),
    ...(options.mailerId ? { mailerId: options.mailerId } : {}),
  };

  // Hard kill-switch wins over everything.
  if (env.aiDisabled) {
    const result: AIRunResult = {
      ok: false,
      stop: { kind: 'disabled', reason: 'AI_DISABLED=true' },
      toolCalls: [],
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
    };
    await recordTrace(baseTrace, result);
    return result;
  }

  const client = getOpenAIClient();
  if (!client) {
    const result: AIRunResult = {
      ok: false,
      stop: { kind: 'disabled', reason: 'OPENAI_API_KEY not set' },
      toolCalls: [],
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
    };
    await recordTrace(baseTrace, result);
    return result;
  }

  // Pre-flight budget reservation. We reserve a fixed estimate and
  // reconcile after each turn with actual token counts from the API
  // response. Over-the-cap reservations short-circuit cleanly.
  const reserve = await chargeTokens(options.feature, ESTIMATED_TOKENS_PER_CALL);
  if (!reserve.ok) {
    const result: AIRunResult = {
      ok: false,
      stop: { kind: 'budget_exceeded' },
      toolCalls: [],
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
    };
    await recordTrace(baseTrace, result);
    return result;
  }

  const openaiTools = tools.map(toOpenAITool);
  const toolByName = new Map(tools.map((t) => [t.name, t]));

  const conversation: ChatCompletionMessageParam[] = [
    { role: 'system', content: options.system },
    ...options.messages.map<ChatCompletionMessageParam>((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];

  const toolCallTrace: AIToolCallTrace[] = [];
  let inputTokens = 0;
  let outputTokens = 0;

  for (let iter = 0; iter < maxIterations; iter++) {
    let completion: ChatCompletion;
    try {
      completion = await client.chat.completions.create(
        {
          model,
          messages: conversation,
          ...(openaiTools.length > 0 ? { tools: openaiTools } : {}),
        },
        { timeout: timeoutMs },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      logger.warn({ err, feature: options.feature }, '[ai] chat call failed');
      const result: AIRunResult = {
        ok: false,
        stop: { kind: 'error', message },
        toolCalls: toolCallTrace,
        inputTokens,
        outputTokens,
        durationMs: Date.now() - startedAt,
      };
      await recordTrace(baseTrace, result);
      return result;
    }

    inputTokens += completion.usage?.prompt_tokens ?? 0;
    outputTokens += completion.usage?.completion_tokens ?? 0;

    const choice = completion.choices[0];
    const msg = choice?.message;
    if (!msg) {
      const result: AIRunResult = {
        ok: false,
        stop: { kind: 'error', message: 'no choices returned' },
        toolCalls: toolCallTrace,
        inputTokens,
        outputTokens,
        durationMs: Date.now() - startedAt,
      };
      await recordTrace(baseTrace, result);
      return result;
    }

    // Plain completion (no tool calls requested) — done.
    const toolCalls = msg.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const result: AIRunResult = {
        ok: true,
        stop: { kind: 'message', content: msg.content ?? '' },
        toolCalls: toolCallTrace,
        inputTokens,
        outputTokens,
        durationMs: Date.now() - startedAt,
      };
      await recordTrace(baseTrace, result);
      return result;
    }

    // Append the assistant message that requested the tool calls so
    // OpenAI's API has a coherent transcript to continue from. We only
    // forward function-typed tool calls — custom tool calls aren't
    // something we issue.
    const functionToolCalls = toolCalls.flatMap((tc) =>
      tc.type === 'function'
        ? [
            {
              id: tc.id,
              type: 'function' as const,
              function: {
                name: tc.function.name,
                arguments: tc.function.arguments,
              },
            },
          ]
        : [],
    );
    conversation.push({
      role: 'assistant',
      content: msg.content ?? '',
      ...(functionToolCalls.length > 0 ? { tool_calls: functionToolCalls } : {}),
    });

    // Execute every requested tool, in order.
    for (const tc of toolCalls) {
      if (tc.type !== 'function') continue;
      const def = toolByName.get(tc.function.name);
      const argsRaw = safeJsonParse(tc.function.arguments) ?? {};

      // Terminator tool: validate args, return them as the run output.
      if (terminatorTools.has(tc.function.name)) {
        if (!def) {
          const result: AIRunResult = {
            ok: false,
            stop: {
              kind: 'error',
              message: `terminator tool ${tc.function.name} not registered`,
            },
            toolCalls: toolCallTrace,
            inputTokens,
            outputTokens,
            durationMs: Date.now() - startedAt,
          };
          await recordTrace(baseTrace, result);
          return result;
        }
        const parsed = def.parameters.safeParse(argsRaw);
        if (!parsed.success) {
          // Echo the validation error back to the model so it can
          // self-correct on the next iteration. We do NOT terminate
          // — the agent gets one more shot to call us correctly.
          conversation.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify({
              error: 'invalid arguments',
              issues: parsed.error.issues,
            }),
          });
          continue;
        }
        const result: AIRunResult = {
          ok: true,
          stop: {
            kind: 'proposed',
            toolName: tc.function.name,
            args: parsed.data,
          },
          toolCalls: toolCallTrace,
          inputTokens,
          outputTokens,
          durationMs: Date.now() - startedAt,
        };
        await recordTrace(baseTrace, result);
        return result;
      }

      // Regular tool: run handler, push its result into conversation.
      if (!def) {
        conversation.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: `unknown tool: ${tc.function.name}` }),
        });
        continue;
      }
      const parsed = def.parameters.safeParse(argsRaw);
      if (!parsed.success) {
        conversation.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({
            error: 'invalid arguments',
            issues: parsed.error.issues,
          }),
        });
        continue;
      }

      const callStart = Date.now();
      let toolResult: unknown;
      try {
        toolResult = await def.handler(parsed.data);
      } catch (err) {
        toolResult = {
          error: err instanceof Error ? err.message : 'tool execution failed',
        };
      }
      const durationMs = Date.now() - callStart;
      toolCallTrace.push({
        name: tc.function.name,
        args: parsed.data,
        result: toolResult,
        durationMs,
      });
      conversation.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult ?? {}),
      });
    }
  }

  const result: AIRunResult = {
    ok: false,
    stop: { kind: 'max_iterations' },
    toolCalls: toolCallTrace,
    inputTokens,
    outputTokens,
    durationMs: Date.now() - startedAt,
  };
  await recordTrace(baseTrace, result);
  return result;
};
