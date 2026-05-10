import { z } from 'zod';

import { logger } from '../../config/logger';
import {
  Mailer,
  VERTICALS,
  type PublicMailer,
  type Vertical,
  toPublicMailer,
} from '../../models/Mailer';
import { runChat } from './runChat';
import type { AIToolDefinition } from './types';

/**
 * Public, top-of-funnel recommender. A visitor describes their trade
 * (and optionally ZIPs / free-text) and the agent returns a ranked
 * list of mailers from the live catalog with a one-line "why" for each.
 *
 * This is a real tool-using agent loop, not a single prompt:
 *
 *   tools:
 *     - list_active_mailers    (read the catalog, optionally filtered)
 *     - lookup_mailer_by_slug  (fetch full description for a slug)
 *     - propose_recommendation (TERMINATOR — surfaces the final answer)
 *
 * The model is forced to commit through `propose_recommendation`, and
 * its picks are validated against the live catalog before we return —
 * so it cannot hallucinate a slug.
 *
 * Graceful fallback: when the run fails (AI disabled, budget exceeded,
 * timeouts, validation), `recommendMailers` returns a deterministic
 * top-N from the catalog so the page always renders something useful.
 */

const MAX_RECOMMENDATIONS = 6;

export interface RecommendInput {
  /** Free-form trade description, e.g. "plumber". Optional — the agent
   * will work from `freeText` alone if needed. */
  trade?: string;
  zips?: string[];
  /** Open-ended additional context. */
  freeText?: string;
}

export interface RecommendedMailer {
  mailer: PublicMailer;
  reason: string;
}

export interface RecommendResult {
  recommendations: RecommendedMailer[];
  /** True when the AI agent produced the ranking; false when we fell
   * back to a static "popular mailers" pass. UI can show a small badge
   * differentiating "AI-picked" vs "popular". */
  aiPicked: boolean;
  /** Why we fell back, when `aiPicked === false`. */
  fallbackReason?: string;
}

const SYSTEM_PROMPT = `You are the Revenue Radar recommender.

A visitor describes their trade and (optionally) service-area ZIPs
and free-text context. Your job is to pick which Revenue Radar mailers
they should turn on first.

Rules:
- Use the list_active_mailers tool to see what's available. Do NOT
  invent slugs — every recommendation MUST come from the catalog.
- Use lookup_mailer_by_slug only when you need the full description
  for a borderline pick. Don't call it for every mailer.
- Recommend at most 6 mailers, ranked by likely fit. Three is usually
  better than six. Be selective.
- Each "reason" must be ONE sentence, plain operator language. No
  marketing fluff. Mention the trade tie when obvious (e.g. "freeze
  warnings line up with pipe-burst calls for plumbers").
- Call propose_recommendation exactly once when you have your picks.

If the visitor's trade doesn't fit the catalog, return at most 2
generic-utility picks rather than forcing bad fits.`;

const fetchCatalog = async (vertical?: Vertical): Promise<PublicMailer[]> => {
  const filter: Record<string, unknown> = { active: true };
  if (vertical) filter.vertical = vertical;
  const docs = await Mailer.find(filter).limit(50).exec();
  return docs.map(toPublicMailer);
};

const buildTools = (): AIToolDefinition[] => [
  {
    name: 'list_active_mailers',
    description:
      'List active mailers in the catalog. Filter by vertical for tighter results. Returns slug, name, vertical, signalType, cadenceMinutes, description.',
    parameters: z
      .object({
        vertical: z.enum(VERTICALS).optional(),
      })
      .strict(),
    handler: async (args: { vertical?: Vertical }) => {
      const items = await fetchCatalog(args.vertical);
      return {
        mailers: items.map((m) => ({
          slug: m.slug,
          name: m.name,
          vertical: m.vertical,
          signalType: m.signalType,
          cadenceMinutes: m.cadenceMinutes,
          description: m.description,
        })),
      };
    },
  },
  {
    name: 'lookup_mailer_by_slug',
    description: 'Fetch a single mailer by slug. Use only when you need the full description.',
    parameters: z.object({ slug: z.string().min(1).max(120) }).strict(),
    handler: async (args: { slug: string }) => {
      const doc = await Mailer.findOne({
        slug: args.slug.toLowerCase().trim(),
        active: true,
      });
      if (!doc) return { error: 'mailer not found' };
      return { mailer: toPublicMailer(doc) };
    },
  },
  {
    name: 'propose_recommendation',
    description:
      'TERMINATOR. Submit final ranked picks (at most 6). Each item has a slug from the catalog and a one-sentence reason.',
    parameters: z
      .object({
        picks: z
          .array(
            z.object({
              slug: z.string().min(1).max(120),
              reason: z.string().min(8).max(280),
            }),
          )
          .min(0)
          .max(MAX_RECOMMENDATIONS),
      })
      .strict(),
    // Terminator handlers are never invoked — runChat returns the
    // validated args as the final output.
    handler: async () => ({}),
  },
];

const buildUserMessage = (input: RecommendInput): string => {
  const lines: string[] = ['A visitor wants to pick mailers. Their input:'];
  if (input.trade) lines.push(`- Trade: ${input.trade}`);
  if (input.zips && input.zips.length > 0) {
    lines.push(`- Service-area ZIPs: ${input.zips.slice(0, 50).join(', ')}`);
  }
  if (input.freeText) lines.push(`- Notes: ${input.freeText}`);
  lines.push('Pick the right mailers and call propose_recommendation.');
  return lines.join('\n');
};

const buildFallback = async (reason: string): Promise<RecommendResult> => {
  // Static fallback: a small selection of catalog mailers. Order by
  // _id so the answer is stable across requests.
  const docs = await Mailer.find({ active: true }).sort({ _id: 1 }).limit(4).exec();
  const recommendations = docs.map<RecommendedMailer>((doc) => {
    const m = toPublicMailer(doc);
    return {
      mailer: m,
      reason: 'Popular mailer in the Revenue Radar catalog.',
    };
  });
  return { recommendations, aiPicked: false, fallbackReason: reason };
};

export const recommendMailers = async (input: RecommendInput): Promise<RecommendResult> => {
  // Defensive: fetch the catalog once up front so we can validate
  // whatever the model returns. We rebuild this Map even when the
  // agent calls list_active_mailers via the tool — cheap, and we need
  // it for slug validation anyway.
  const catalog = await fetchCatalog();
  if (catalog.length === 0) {
    return { recommendations: [], aiPicked: false, fallbackReason: 'empty_catalog' };
  }
  const bySlug = new Map(catalog.map((m) => [m.slug, m]));

  const run = await runChat({
    feature: 'recommender',
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage(input) }],
    tools: buildTools(),
    terminatorTools: ['propose_recommendation'],
    maxIterations: 5,
    timeoutMs: 25_000,
  });

  if (!run.ok || run.stop.kind !== 'proposed') {
    const reason = run.stop.kind === 'proposed' ? 'unknown' : run.stop.kind;
    return buildFallback(reason);
  }

  const args = run.stop.args as { picks: Array<{ slug: string; reason: string }> };
  // Validate against the live catalog: drop unknown slugs (model
  // hallucination guard) and dedupe.
  const seen = new Set<string>();
  const recommendations: RecommendedMailer[] = [];
  for (const pick of args.picks) {
    const slug = pick.slug.toLowerCase().trim();
    if (seen.has(slug)) continue;
    const mailer = bySlug.get(slug);
    if (!mailer) {
      logger.warn(
        { slug, mailerCatalogSize: bySlug.size },
        '[ai/recommender] dropped unknown slug from agent output',
      );
      continue;
    }
    seen.add(slug);
    recommendations.push({ mailer, reason: pick.reason });
    if (recommendations.length >= MAX_RECOMMENDATIONS) break;
  }

  if (recommendations.length === 0) {
    return buildFallback('all_slugs_invalid');
  }

  return { recommendations, aiPicked: true };
};
