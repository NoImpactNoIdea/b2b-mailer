import { z } from 'zod';

import { logger } from '../../config/logger';
import type { Vertical } from '../../models/Mailer';
import { runChat } from './runChat';

/**
 * Single-shot LLM call that polishes a fired signal evaluation into
 * trade-aware alert copy. Sits between `provider.evaluate` and
 * `sendSignalAlertEmail` in the dispatcher.
 *
 * Design choices:
 *
 *   - No tools. The model writes a tighter `summary` (and optionally
 *     `details`) given raw evaluation data + the recipient's vertical.
 *     Plain completion is fast (< 1s typical) and cheap.
 *   - The provider's original `summary` is the ground truth for facts.
 *     The enricher MAY rephrase, but it MUST NOT invent new numbers,
 *     locations, or causal claims. This is reinforced in the system
 *     prompt and validated structurally (see schema below).
 *   - Output is JSON-only. We parse with Zod and on any failure fall
 *     back to the original provider summary so emails always go out.
 *   - Result type is `{ skipped: false, summary, details? }` on the
 *     happy path or `{ skipped: true, reason }` so the dispatcher can
 *     log the cause without a try/catch ladder.
 */

export interface EnrichInput {
  user: { email: string; name?: string };
  mailer: {
    name: string;
    slug: string;
    vertical: Vertical;
    signalType: string;
  };
  evaluation: {
    title: string;
    summary: string;
    details?: Record<string, unknown>;
  };
}

export interface EnrichOk {
  skipped: false;
  summary: string;
  details?: Record<string, unknown>;
}

export interface EnrichSkipped {
  skipped: true;
  reason: string;
}

export type EnrichResult = EnrichOk | EnrichSkipped;

const enrichmentOutputSchema = z.object({
  summary: z
    .string()
    .min(40, 'summary must be at least 40 chars')
    .max(600, 'summary must be at most 600 chars'),
  details: z.record(z.unknown()).optional(),
});

const SYSTEM_PROMPT = `You are an alert-email writer for Revenue Radar, a service that
notifies trade businesses when buying signals fire near them.

You are given a fired signal evaluation and the recipient's trade
(roofer, plumber, HVAC, electrician, landscaper, etc.). Rewrite the
SUMMARY in the recipient's voice — concise, operational, and
actionable. The signal has already fired, so do not hedge.

HARD RULES:
- Output JSON ONLY. Do not wrap in markdown.
- Do NOT invent numbers, locations, addresses, names, or events
  not present in the input. The provider's summary is the source of
  truth for facts.
- Stay between 40 and 600 characters in the summary field.
- Do not change the title.
- Use US units the recipient already understands (inches,
  Fahrenheit, mph). No conversions.
- No emojis. No marketing fluff. No "we are excited to..." openings.

OUTPUT SHAPE:
{
  "summary": "<rewritten 1-3 sentence operator-ready blurb>",
  "details": { /* optional pass-through structured fields */ }
}`;

/**
 * Strip markdown / code fences if the model added them despite being
 * told not to. JSON.parse is unforgiving and the model occasionally
 * decorates output even when explicitly asked for plain JSON.
 */
const stripJsonFences = (s: string): string => {
  const trimmed = s.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
};

export const enrichSignalEmail = async (input: EnrichInput): Promise<EnrichResult> => {
  const userPayload = {
    recipient: {
      vertical: input.mailer.vertical,
      ...(input.user.name ? { name: input.user.name } : {}),
    },
    mailer: {
      name: input.mailer.name,
      signalType: input.mailer.signalType,
    },
    evaluation: input.evaluation,
  };

  const run = await runChat({
    feature: 'email_enrichment',
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `Rewrite this alert as JSON per the schema.\n\n${JSON.stringify(
          userPayload,
          null,
          2,
        )}`,
      },
    ],
    // Single-shot. No tools, no terminator.
    maxIterations: 1,
    timeoutMs: 15_000,
  });

  if (!run.ok) {
    return { skipped: true, reason: `ai:${run.stop.kind}` };
  }
  if (run.stop.kind !== 'message') {
    return { skipped: true, reason: `ai:${run.stop.kind}` };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonFences(run.stop.content));
  } catch (err) {
    logger.warn({ err, mailerSlug: input.mailer.slug }, '[ai/emailEnricher] non-JSON model output');
    return { skipped: true, reason: 'invalid_json' };
  }

  const validated = enrichmentOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    logger.warn(
      { issues: validated.error.issues, mailerSlug: input.mailer.slug },
      '[ai/emailEnricher] enrichment failed schema validation',
    );
    return { skipped: true, reason: 'invalid_shape' };
  }

  const { summary, details } = validated.data;
  return {
    skipped: false,
    summary,
    ...(details ? { details } : {}),
  };
};
