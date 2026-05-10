import { z } from 'zod';

import {
  Mailer,
  SIGNAL_TYPES,
  VERTICALS,
  toPublicMailer,
  type SignalType,
} from '../../models/Mailer';
import { listRegisteredSignalTypes } from '../signals/registry';
import { runChat } from './runChat';
import type { AIRunResult, AIToolCallTrace, AIToolDefinition } from './types';

/**
 * Admin agent that designs new Mailer rows from a natural-language
 * prompt. Multi-turn tool-using loop:
 *
 *   listSignalTypes()          → registered signal types from the registry
 *   lookupSimilarMailers({q})  → catalog search for prior art
 *   proposeConfigSchema({fields}) → emits a draft JSON Schema
 *   draftCatalogCopy({intent, vertical}) → name/description copy
 *   submitMailerDraft({...})   → TERMINATOR — surfaces the final draft
 *
 * The route layer never auto-creates a Mailer. The agent's output is
 * persisted as a `MailerDraft` row that an admin reviews and explicitly
 * promotes. See `src/models/MailerDraft.ts`.
 */

const submitDraftSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9-]+$/, 'slug must be lowercase alphanumerics + hyphens'),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().min(20).max(2000),
    vertical: z.enum(VERTICALS),
    signalType: z.enum(SIGNAL_TYPES),
    cadenceMinutes: z
      .number()
      .int()
      .min(5)
      .max(60 * 24 * 30),
    configSchemaJSON: z.record(z.unknown()).nullable().optional(),
  })
  .strict();

export type MailerDesignerDraft = z.infer<typeof submitDraftSchema>;

export interface DesignerInput {
  prompt: string;
  /** Optional vertical hint to bias prior-art search. */
  verticalHint?: string;
}

export interface DesignerOk {
  ok: true;
  draft: MailerDesignerDraft;
  transcript: AIToolCallTrace[];
}

export interface DesignerFailed {
  ok: false;
  reason: string;
  transcript: AIToolCallTrace[];
  /** Echo back the model's last text so admins can see what it tried to say. */
  message?: string;
}

export type DesignerResult = DesignerOk | DesignerFailed;

const SYSTEM_PROMPT = `You are the Revenue Radar mailer designer.

An admin describes a new mailer in natural language. Your job is to
produce a structured draft for human review.

Process (use the tools — do not ask follow-up questions):
1. Call list_signal_types FIRST to see which signal types the platform
   actually supports today. Pick exactly one for the draft. Do NOT
   invent new signal types — if nothing fits well, choose 'mock' and
   note it in the description.
2. (Optional) Call lookup_similar_mailers when prior art might help
   pick the slug, vertical, or cadence.
3. (Optional) Call propose_config_schema if the admin has been
   specific about the per-subscription config shape. Otherwise leave
   configSchemaJSON null.
4. Call draft_catalog_copy at most once if you'd like a polished
   name + description pair.
5. ALWAYS finish with submit_mailer_draft. The slug must be
   kebab-case unique-ish (e.g. 'severe-storm-watch').

Hard rules:
- Final output goes through submit_mailer_draft. No prose.
- Pick a sensible cadenceMinutes: weather signals 15–60, daily
  cycles 360–720, slow signals up to 1440. Never below 5.
- The vertical must match the registered enum: ${VERTICALS.join(', ')}.`;

const buildTools = (): AIToolDefinition[] => [
  {
    name: 'list_signal_types',
    description:
      'Return the signal types the platform currently supports. Use to pick exactly one for the draft.',
    parameters: z.object({}).strict(),
    handler: async () => {
      return { signalTypes: listRegisteredSignalTypes() };
    },
  },
  {
    name: 'lookup_similar_mailers',
    description:
      'Find existing mailers whose slug, name, or description match a query. Useful for picking slug, vertical, and cadence by analogy.',
    parameters: z
      .object({
        query: z.string().min(2).max(120),
        limit: z.number().int().min(1).max(10).optional(),
      })
      .strict(),
    handler: async (args: { query: string; limit?: number }) => {
      const limit = args.limit ?? 5;
      const re = new RegExp(args.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const docs = await Mailer.find({
        $or: [{ slug: re }, { name: re }, { description: re }],
      })
        .limit(limit)
        .exec();
      return {
        mailers: docs.map((d) => {
          const m = toPublicMailer(d);
          return {
            slug: m.slug,
            name: m.name,
            description: m.description,
            vertical: m.vertical,
            signalType: m.signalType,
            cadenceMinutes: m.cadenceMinutes,
          };
        }),
      };
    },
  },
  {
    name: 'propose_config_schema',
    description:
      'Echo a JSON Schema (draft 7) describing the per-subscription config. Use only when the admin specified config fields. The platform validates it structurally on promote, not now.',
    parameters: z
      .object({
        fields: z
          .array(
            z.object({
              name: z.string().min(1).max(60),
              type: z.enum(['string', 'number', 'boolean', 'enum', 'array']),
              description: z.string().max(200).optional(),
              required: z.boolean().optional(),
              enumValues: z.array(z.string()).optional(),
            }),
          )
          .min(1)
          .max(20),
      })
      .strict(),
    handler: async (args: {
      fields: Array<{
        name: string;
        type: 'string' | 'number' | 'boolean' | 'enum' | 'array';
        description?: string;
        required?: boolean;
        enumValues?: string[];
      }>;
    }) => {
      const properties: Record<string, Record<string, unknown>> = {};
      const required: string[] = [];
      for (const field of args.fields) {
        let prop: Record<string, unknown>;
        switch (field.type) {
          case 'enum':
            prop = { type: 'string', enum: field.enumValues ?? [] };
            break;
          case 'array':
            prop = { type: 'array', items: { type: 'string' } };
            break;
          default:
            prop = { type: field.type };
        }
        if (field.description) prop.description = field.description;
        properties[field.name] = prop;
        if (field.required) required.push(field.name);
      }
      const schema: Record<string, unknown> = {
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties,
      };
      if (required.length > 0) schema.required = required;
      return { schema };
    },
  },
  {
    name: 'draft_catalog_copy',
    description:
      'Suggest a polished {name, description} pair. Use sparingly — once per run is enough.',
    parameters: z
      .object({
        intent: z.string().min(5).max(400),
        vertical: z.enum(VERTICALS),
      })
      .strict(),
    handler: async (args: { intent: string; vertical: string }) => {
      // We deliberately don't call OpenAI here — the agent already has
      // the model. Returning a structured prompt back to the agent
      // keeps the tool useful without adding a nested LLM call.
      return {
        prompt:
          'Author a short product name (≤6 words) and a 1-2 sentence description in operator language. ' +
          `Vertical: ${args.vertical}. Intent: ${args.intent}. ` +
          'Return them in the next submit_mailer_draft call.',
      };
    },
  },
  {
    name: 'submit_mailer_draft',
    description:
      'TERMINATOR. Submit the final draft. The platform persists this as a MailerDraft for human review — it does NOT create a real Mailer.',
    parameters: submitDraftSchema,
    // Terminator handlers are never invoked by runChat.
    handler: async () => ({}),
  },
];

const buildUserMessage = (input: DesignerInput): string => {
  const lines: string[] = ['Design a new mailer based on this admin description:'];
  lines.push(input.prompt);
  if (input.verticalHint) lines.push(`Vertical hint: ${input.verticalHint}`);
  return lines.join('\n');
};

export const designMailerDraft = async (input: DesignerInput): Promise<DesignerResult> => {
  const run: AIRunResult = await runChat({
    feature: 'mailer_designer',
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage(input) }],
    tools: buildTools(),
    terminatorTools: ['submit_mailer_draft'],
    maxIterations: 8,
    timeoutMs: 60_000,
  });

  if (!run.ok || run.stop.kind !== 'proposed') {
    const message = run.stop.kind === 'message' ? run.stop.content : undefined;
    return {
      ok: false,
      reason: run.stop.kind === 'proposed' ? 'unknown' : run.stop.kind,
      transcript: run.toolCalls,
      ...(message ? { message } : {}),
    };
  }

  // Validate the draft against the registered signal types as well —
  // SIGNAL_TYPES is already enforced by the Zod enum, but a defensive
  // check keeps changes to the registry safe.
  const draft = run.stop.args as MailerDesignerDraft;
  const registered = new Set<SignalType>(listRegisteredSignalTypes());
  if (!registered.has(draft.signalType)) {
    return {
      ok: false,
      reason: 'invalid_signal_type',
      transcript: run.toolCalls,
    };
  }

  return { ok: true, draft, transcript: run.toolCalls };
};
