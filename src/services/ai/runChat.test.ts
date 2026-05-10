import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type * as EnvModule from '../../config/env';

// `runChat` is the centerpiece of the AI subsystem; we exercise the
// disabled / budget / single-shot / tool-call / terminator paths with a
// mocked OpenAI SDK. No DB / network involved.
//
// Each test mocks the modules with `vi.doMock` BEFORE dynamic-importing
// `runChat`, so per-test mocks don't leak across tests.

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

const setupEnv = (overrides: Partial<typeof EnvModule.env>) => {
  vi.doMock('../../config/env', async () => {
    const real = await vi.importActual<typeof EnvModule>('../../config/env');
    return {
      ...real,
      env: { ...real.env, ...overrides },
    };
  });
};

const stubBudget = (ok = true) => {
  vi.doMock('./budget', () => ({
    chargeTokens: vi.fn(async () =>
      ok
        ? { ok: true, tokensUsedToday: 100, capacity: 1000 }
        : { ok: false, reason: 'budget_exceeded', tokensUsedToday: 1000, capacity: 1000 },
    ),
    readBudgetSnapshot: vi.fn(async () => ({ day: 'x', tokensUsed: 0, capacity: 1000 })),
  }));
};

const stubTracing = () => {
  vi.doMock('./tracing', () => ({ recordTrace: vi.fn(async () => undefined) }));
};

interface MockOptions {
  responses: Array<{
    content?: string;
    tool_calls?: Array<{ id: string; name: string; arguments: string }>;
  }>;
}

const stubOpenAI = ({ responses }: MockOptions) => {
  const calls: Array<{ messages: unknown }> = [];
  let i = 0;
  vi.doMock('./openaiClient', () => ({
    getOpenAIClient: () => ({
      chat: {
        completions: {
          create: vi.fn(async (req: { messages: unknown }) => {
            calls.push(req);
            const r = responses[i++] ?? responses[responses.length - 1];
            const message = {
              role: 'assistant',
              content: r?.content ?? '',
              tool_calls: r?.tool_calls?.map((tc) => ({
                id: tc.id,
                type: 'function' as const,
                function: { name: tc.name, arguments: tc.arguments },
              })),
            };
            return {
              choices: [{ message }],
              usage: { prompt_tokens: 10, completion_tokens: 5 },
            };
          }),
        },
      },
    }),
  }));
  return calls;
};

describe('runChat', () => {
  beforeEach(() => {
    stubTracing();
  });

  it('short-circuits with stop=disabled when AI_DISABLED is true', async () => {
    setupEnv({ aiDisabled: true });
    stubBudget(true);
    stubOpenAI({ responses: [{ content: 'should not be called' }] });
    const { runChat } = await import('./runChat');

    const result = await runChat({
      feature: 'recommender',
      system: 'be helpful',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(result.ok).toBe(false);
    expect(result.stop.kind).toBe('disabled');
  });

  it('short-circuits with stop=disabled when OPENAI_API_KEY is missing', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: '' });
    stubBudget(true);
    vi.doMock('./openaiClient', () => ({ getOpenAIClient: () => null }));
    const { runChat } = await import('./runChat');

    const result = await runChat({
      feature: 'recommender',
      system: 'be helpful',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(result.ok).toBe(false);
    expect(result.stop.kind).toBe('disabled');
  });

  it('short-circuits with stop=budget_exceeded when daily cap is hit', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: 'sk-test' });
    stubBudget(false);
    stubOpenAI({ responses: [{ content: 'noop' }] });
    const { runChat } = await import('./runChat');

    const result = await runChat({
      feature: 'recommender',
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(result.ok).toBe(false);
    expect(result.stop.kind).toBe('budget_exceeded');
  });

  it('returns stop=message for a plain completion (no tools)', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: 'sk-test' });
    stubBudget(true);
    stubOpenAI({ responses: [{ content: 'hello there' }] });
    const { runChat } = await import('./runChat');

    const result = await runChat({
      feature: 'email_enrichment',
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(result.ok).toBe(true);
    expect(result.stop).toEqual({ kind: 'message', content: 'hello there' });
    expect(result.inputTokens).toBe(10);
    expect(result.outputTokens).toBe(5);
  });

  it('returns stop=proposed when a terminator tool is invoked, with parsed args', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: 'sk-test' });
    stubBudget(true);
    stubOpenAI({
      responses: [
        {
          tool_calls: [
            {
              id: 'call_1',
              name: 'submit',
              arguments: JSON.stringify({ choice: 'a', score: 0.9 }),
            },
          ],
        },
      ],
    });
    const { runChat } = await import('./runChat');

    const result = await runChat({
      feature: 'recommender',
      system: 'sys',
      messages: [{ role: 'user', content: 'go' }],
      tools: [
        {
          name: 'submit',
          description: 'pick',
          parameters: z.object({ choice: z.string(), score: z.number() }),
          handler: async () => ({}),
        },
      ],
      terminatorTools: ['submit'],
    });

    expect(result.ok).toBe(true);
    expect(result.stop.kind).toBe('proposed');
    if (result.stop.kind === 'proposed') {
      expect(result.stop.toolName).toBe('submit');
      expect(result.stop.args).toEqual({ choice: 'a', score: 0.9 });
    }
  });

  it('runs a regular tool then a terminator on the next iteration', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: 'sk-test' });
    stubBudget(true);
    stubOpenAI({
      responses: [
        {
          tool_calls: [
            {
              id: 'call_lookup',
              name: 'lookup',
              arguments: JSON.stringify({ q: 'hail' }),
            },
          ],
        },
        {
          tool_calls: [
            {
              id: 'call_submit',
              name: 'submit',
              arguments: JSON.stringify({ pick: 'hail-alerts' }),
            },
          ],
        },
      ],
    });
    const handlerSpy = vi.fn(async () => ({ found: ['hail-alerts'] }));

    const { runChat } = await import('./runChat');
    const result = await runChat({
      feature: 'recommender',
      system: 'sys',
      messages: [{ role: 'user', content: 'go' }],
      tools: [
        {
          name: 'lookup',
          description: 'find',
          parameters: z.object({ q: z.string() }),
          handler: handlerSpy,
        },
        {
          name: 'submit',
          description: 'pick',
          parameters: z.object({ pick: z.string() }),
          handler: async () => ({}),
        },
      ],
      terminatorTools: ['submit'],
    });

    expect(handlerSpy).toHaveBeenCalledOnce();
    expect(result.ok).toBe(true);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0]?.name).toBe('lookup');
    if (result.stop.kind === 'proposed') {
      expect(result.stop.args).toEqual({ pick: 'hail-alerts' });
    }
  });

  it('returns stop=max_iterations when the loop never resolves', async () => {
    setupEnv({ aiDisabled: false, OPENAI_API_KEY: 'sk-test' });
    stubBudget(true);
    stubOpenAI({
      responses: Array.from({ length: 8 }, (_, i) => ({
        tool_calls: [
          {
            id: `call_${i}`,
            name: 'lookup',
            arguments: JSON.stringify({ q: 'x' }),
          },
        ],
      })),
    });
    const { runChat } = await import('./runChat');
    const result = await runChat({
      feature: 'recommender',
      system: 'sys',
      messages: [{ role: 'user', content: 'go' }],
      tools: [
        {
          name: 'lookup',
          description: 'find',
          parameters: z.object({ q: z.string() }),
          handler: async () => ({ ok: true }),
        },
      ],
      terminatorTools: ['submit'],
      maxIterations: 3,
    });

    expect(result.ok).toBe(false);
    expect(result.stop.kind).toBe('max_iterations');
    expect(result.toolCalls).toHaveLength(3);
  });
});
