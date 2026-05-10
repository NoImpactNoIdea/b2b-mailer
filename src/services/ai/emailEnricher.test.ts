import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The enricher itself is mostly orchestration — it wraps `runChat` and
 * parses + validates the JSON output. We mock `runChat` so we can drive
 * each branch (skipped, message-but-bad-json, message-but-bad-shape,
 * happy path) deterministically.
 */

const baseInput = {
  user: { email: 'roofer@example.com', name: 'Pat' },
  mailer: {
    name: 'Hail Alerts',
    slug: 'hail-alerts',
    vertical: 'roofing' as const,
    signalType: 'hail',
  },
  evaluation: {
    title: 'Hail in 30309',
    summary: 'Hail of 1.25 inches reported in 30309.',
    details: { sizeIn: 1.25, zip: '30309' },
  },
};

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

const stubRunChat = (
  result:
    | { ok: true; stop: { kind: 'message'; content: string } }
    | { ok: true; stop: { kind: 'proposed'; toolName: string; args: unknown } }
    | {
        ok: false;
        stop: {
          kind: 'disabled' | 'budget_exceeded' | 'error' | 'max_iterations';
          message?: string;
          reason?: string;
        };
      },
) => {
  vi.doMock('./runChat', () => ({
    runChat: vi.fn(async () => ({
      ok: result.ok,
      stop: result.stop,
      toolCalls: [],
      inputTokens: 100,
      outputTokens: 50,
      durationMs: 12,
    })),
  }));
};

describe('enrichSignalEmail', () => {
  it('returns skipped when AI is disabled', async () => {
    stubRunChat({ ok: false, stop: { kind: 'disabled', reason: 'x' } });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(true);
    if (result.skipped) expect(result.reason).toBe('ai:disabled');
  });

  it('returns skipped when budget is exceeded', async () => {
    stubRunChat({ ok: false, stop: { kind: 'budget_exceeded' } });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(true);
    if (result.skipped) expect(result.reason).toBe('ai:budget_exceeded');
  });

  it('returns skipped on non-JSON model output', async () => {
    stubRunChat({ ok: true, stop: { kind: 'message', content: 'hi there I am text' } });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(true);
    if (result.skipped) expect(result.reason).toBe('invalid_json');
  });

  it('returns skipped when summary is too short', async () => {
    stubRunChat({
      ok: true,
      stop: {
        kind: 'message',
        content: JSON.stringify({ summary: 'too short' }),
      },
    });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(true);
    if (result.skipped) expect(result.reason).toBe('invalid_shape');
  });

  it('returns the rewritten summary on a valid response', async () => {
    const summary =
      '1.25 inch hail reported in 30309. Expect inbound roof inspection requests in the next 5 to 7 days.';
    stubRunChat({
      ok: true,
      stop: { kind: 'message', content: JSON.stringify({ summary }) },
    });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(false);
    if (!result.skipped) expect(result.summary).toBe(summary);
  });

  it('strips ```json fences from the model output', async () => {
    const summary =
      '1.25 inch hail reported in 30309. Stage your crews for inbound calls in the next week.';
    stubRunChat({
      ok: true,
      stop: {
        kind: 'message',
        content: '```json\n' + JSON.stringify({ summary }) + '\n```',
      },
    });
    const { enrichSignalEmail } = await import('./emailEnricher');

    const result = await enrichSignalEmail(baseInput);
    expect(result.skipped).toBe(false);
    if (!result.skipped) expect(result.summary).toBe(summary);
  });
});
