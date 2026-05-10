import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as MailerModule from '../../models/Mailer';

/**
 * The recommender is mostly a tool-using agent loop. We mock both the
 * Mailer model (catalog source of truth) and `runChat` (the AI call)
 * so each test drives a specific path: happy ranking, slug
 * hallucination guard, and graceful fallback.
 */

const fakeCatalog = [
  {
    _id: 'a1',
    slug: 'hail-alerts',
    name: 'Hail Alerts',
    description: 'Hail signal',
    vertical: 'roofing',
    signalType: 'hail',
    cadenceMinutes: 15,
    active: true,
    isPublic: true,
    aiEnrichmentEnabled: true,
  },
  {
    _id: 'a2',
    slug: 'freeze-warnings',
    name: 'Freeze Warnings',
    description: 'Freeze signal',
    vertical: 'plumbing',
    signalType: 'freeze',
    cadenceMinutes: 60,
    active: true,
    isPublic: true,
    aiEnrichmentEnabled: true,
  },
  {
    _id: 'a3',
    slug: 'demo-signal',
    name: 'Demo Signal',
    description: 'Mock signal for development',
    vertical: 'other',
    signalType: 'mock',
    cadenceMinutes: 5,
    active: true,
    isPublic: false,
    aiEnrichmentEnabled: true,
  },
];

const stubMailerModel = (catalog = fakeCatalog) => {
  vi.doMock('../../models/Mailer', async () => {
    const real = await vi.importActual<typeof MailerModule>('../../models/Mailer');

    interface Query {
      sort: () => Query;
      limit: () => Query;
      exec: () => Promise<typeof catalog>;
    }
    const buildQuery = (): Query => ({
      sort: () => buildQuery(),
      limit: () => buildQuery(),
      exec: async () => catalog,
    });

    return {
      ...real,
      Mailer: {
        find: vi.fn(() => buildQuery()),
        findOne: vi.fn(
          async (q: { slug: string }) =>
            catalog.find((c) => c.slug === q.slug.toLowerCase()) ?? null,
        ),
      },
      toPublicMailer: (doc: (typeof catalog)[number]) => ({
        id: doc._id,
        slug: doc.slug,
        name: doc.name,
        description: doc.description,
        vertical: doc.vertical,
        signalType: doc.signalType,
        cadenceMinutes: doc.cadenceMinutes,
        active: doc.active,
        isPublic: doc.isPublic,
        aiEnrichmentEnabled: doc.aiEnrichmentEnabled,
      }),
    };
  });
};

const stubRunChat = (
  result:
    | {
        ok: true;
        stop: {
          kind: 'proposed';
          toolName: 'propose_recommendation';
          args: { picks: Array<{ slug: string; reason: string }> };
        };
      }
    | {
        ok: false;
        stop: {
          kind: 'disabled' | 'budget_exceeded' | 'max_iterations' | 'error';
          reason?: string;
          message?: string;
        };
      },
) => {
  vi.doMock('./runChat', () => ({
    runChat: vi.fn(async () => ({
      ...result,
      toolCalls: [],
      inputTokens: 100,
      outputTokens: 50,
      durationMs: 12,
    })),
  }));
};

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('recommendMailers', () => {
  it('returns AI-picked rankings on the happy path', async () => {
    stubMailerModel();
    stubRunChat({
      ok: true,
      stop: {
        kind: 'proposed',
        toolName: 'propose_recommendation',
        args: {
          picks: [
            {
              slug: 'freeze-warnings',
              reason: 'Pipe-burst calls spike when freeze warnings hit your service area.',
            },
            {
              slug: 'hail-alerts',
              reason: 'Hail roughly correlates with inbound roof-inspection requests.',
            },
          ],
        },
      },
    });

    const { recommendMailers } = await import('./mailerRecommender');
    const result = await recommendMailers({ trade: 'plumber', zips: ['30309'] });

    expect(result.aiPicked).toBe(true);
    expect(result.recommendations).toHaveLength(2);
    expect(result.recommendations[0]?.mailer.slug).toBe('freeze-warnings');
    expect(result.recommendations[0]?.reason).toMatch(/freeze/i);
  });

  it('drops hallucinated slugs and keeps the rest', async () => {
    stubMailerModel();
    stubRunChat({
      ok: true,
      stop: {
        kind: 'proposed',
        toolName: 'propose_recommendation',
        args: {
          picks: [
            { slug: 'totally-fake', reason: 'this should be dropped' },
            { slug: 'hail-alerts', reason: 'real one — keep it' },
          ],
        },
      },
    });

    const { recommendMailers } = await import('./mailerRecommender');
    const result = await recommendMailers({ trade: 'roofer' });

    expect(result.aiPicked).toBe(true);
    expect(result.recommendations).toHaveLength(1);
    expect(result.recommendations[0]?.mailer.slug).toBe('hail-alerts');
  });

  it('falls back to the static catalog when AI is disabled', async () => {
    stubMailerModel();
    stubRunChat({ ok: false, stop: { kind: 'disabled', reason: 'AI_DISABLED=true' } });

    const { recommendMailers } = await import('./mailerRecommender');
    const result = await recommendMailers({ trade: 'plumber' });

    expect(result.aiPicked).toBe(false);
    expect(result.fallbackReason).toBe('disabled');
    expect(result.recommendations.length).toBeGreaterThan(0);
  });

  it('falls back when every model-proposed slug is invalid', async () => {
    stubMailerModel();
    stubRunChat({
      ok: true,
      stop: {
        kind: 'proposed',
        toolName: 'propose_recommendation',
        args: {
          picks: [
            { slug: 'fake-1', reason: 'no' },
            { slug: 'fake-2', reason: 'no' },
          ],
        },
      },
    });

    const { recommendMailers } = await import('./mailerRecommender');
    const result = await recommendMailers({ trade: 'plumber' });

    expect(result.aiPicked).toBe(false);
    expect(result.fallbackReason).toBe('all_slugs_invalid');
  });

  it('handles an empty catalog gracefully', async () => {
    stubMailerModel([]);
    stubRunChat({ ok: false, stop: { kind: 'disabled' } });

    const { recommendMailers } = await import('./mailerRecommender');
    const result = await recommendMailers({ trade: 'plumber' });

    expect(result.recommendations).toEqual([]);
    expect(result.fallbackReason).toBe('empty_catalog');
  });
});
