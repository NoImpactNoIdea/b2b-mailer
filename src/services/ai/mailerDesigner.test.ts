import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The designer is a multi-turn tool-using agent. We mock `runChat`'s
 * final result for each test rather than driving the full loop — the
 * loop itself is covered by `runChat.test.ts`. This test focuses on:
 *   - happy-path: schema validation of submit_mailer_draft args
 *   - signal-type registry guard (rejects unknown signal types)
 *   - graceful failure when the model never called the terminator
 */

// Pin a strict subset of registered signal types so we can drive the
// "registry guard rejects an unregistered type" path without the test
// drifting every time we add a real signal: the AI response below
// proposes a signal that's in `SIGNAL_TYPES` (so Zod accepts it) but
// missing from the mocked registry (so the guard rejects).
vi.mock('../signals/registry', () => ({
  listRegisteredSignalTypes: () => ['mock', 'hail'],
}));

const stubRunChat = (
  result:
    | { ok: true; stop: { kind: 'proposed'; toolName: 'submit_mailer_draft'; args: unknown } }
    | {
        ok: false;
        stop: {
          kind: 'disabled' | 'budget_exceeded' | 'max_iterations' | 'error';
          reason?: string;
          message?: string;
        };
      }
    | { ok: true; stop: { kind: 'message'; content: string } },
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

describe('designMailerDraft', () => {
  it('returns ok with a validated draft on the happy path', async () => {
    stubRunChat({
      ok: true,
      stop: {
        kind: 'proposed',
        toolName: 'submit_mailer_draft',
        args: {
          slug: 'severe-storm-watch',
          name: 'Severe Storm Watch',
          description:
            'Notifies roofers when a severe storm warning is issued for their service-area ZIPs.',
          vertical: 'roofing',
          signalType: 'hail',
          cadenceMinutes: 30,
          configSchemaJSON: null,
        },
      },
    });

    const { designMailerDraft } = await import('./mailerDesigner');
    const result = await designMailerDraft({ prompt: 'Build a storm-watch mailer for roofers' });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.draft.slug).toBe('severe-storm-watch');
      expect(result.draft.signalType).toBe('hail');
      expect(result.draft.vertical).toBe('roofing');
    }
  });

  it('rejects a draft whose signalType is not registered', async () => {
    stubRunChat({
      ok: true,
      stop: {
        kind: 'proposed',
        toolName: 'submit_mailer_draft',
        args: {
          slug: 'bogus-mailer',
          name: 'Bogus',
          description: 'A bogus mailer that references a nonexistent signal type.',
          vertical: 'plumbing',
          // freeze IS in SIGNAL_TYPES (Zod accepts it) but our mocked
          // registry omits it (only 'mock' and 'hail' are registered),
          // so the registry guard should reject the draft.
          signalType: 'freeze',
          cadenceMinutes: 60,
        },
      },
    });

    const { designMailerDraft } = await import('./mailerDesigner');
    const result = await designMailerDraft({ prompt: 'something exotic' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('invalid_signal_type');
  });

  it('returns failed when AI is disabled', async () => {
    stubRunChat({ ok: false, stop: { kind: 'disabled', reason: 'AI_DISABLED=true' } });
    const { designMailerDraft } = await import('./mailerDesigner');
    const result = await designMailerDraft({ prompt: 'anything' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('disabled');
  });

  it('surfaces the model message when the loop never terminated', async () => {
    stubRunChat({ ok: true, stop: { kind: 'message', content: 'I need more info' } });
    const { designMailerDraft } = await import('./mailerDesigner');
    const result = await designMailerDraft({ prompt: 'short prompt' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('message');
      expect(result.message).toBe('I need more info');
    }
  });
});
