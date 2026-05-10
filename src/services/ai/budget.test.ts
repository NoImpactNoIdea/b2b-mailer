import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as EnvModule from '../../config/env';

/**
 * `budget.ts` talks to a real Mongo collection. For unit tests we stand
 * in a tiny in-memory collection that implements just the three calls
 * we use: `updateOne`, `findOneAndUpdate`, `findOne`. This isn't a full
 * Mongo emulator — it's purpose-built so tests stay deterministic and
 * fast.
 */

interface FakeDoc {
  _id: string;
  day: string;
  tokensUsed: number;
  updatedAt: Date;
}

const buildFakeCollection = () => {
  const store = new Map<string, FakeDoc>();
  return {
    store,
    updateOne: vi.fn(
      async (
        filter: { _id: string; day?: { $ne: string } },
        update: { $setOnInsert?: Partial<FakeDoc>; $set?: Partial<FakeDoc> },
        opts?: { upsert?: boolean },
      ) => {
        const existing = store.get(filter._id);
        if (!existing) {
          if (opts?.upsert && update.$setOnInsert) {
            store.set(filter._id, {
              _id: filter._id,
              day: update.$setOnInsert.day ?? '',
              tokensUsed: update.$setOnInsert.tokensUsed ?? 0,
              updatedAt: update.$setOnInsert.updatedAt ?? new Date(),
            });
          }
          return { acknowledged: true };
        }
        // Apply $set when day filter matches (used for day-rollover reset).
        if (filter.day && filter.day.$ne !== undefined) {
          if (existing.day !== filter.day.$ne && update.$set) {
            Object.assign(existing, update.$set);
          }
        } else if (update.$set) {
          Object.assign(existing, update.$set);
        }
        return { acknowledged: true };
      },
    ),
    findOneAndUpdate: vi.fn(
      async (
        filter: { _id: string; day?: string; tokensUsed?: { $lte: number } },
        update: { $inc?: { tokensUsed: number }; $set?: Partial<FakeDoc> },
      ) => {
        const existing = store.get(filter._id);
        if (!existing) return null;
        if (filter.day !== undefined && existing.day !== filter.day) return null;
        if (filter.tokensUsed?.$lte !== undefined && existing.tokensUsed > filter.tokensUsed.$lte) {
          return null;
        }
        if (update.$inc?.tokensUsed) existing.tokensUsed += update.$inc.tokensUsed;
        if (update.$set) Object.assign(existing, update.$set);
        return { ...existing };
      },
    ),
    findOne: vi.fn(async (filter: { _id: string }) => {
      return store.get(filter._id) ?? null;
    }),
  };
};

const installMongooseStub = (collection: ReturnType<typeof buildFakeCollection>) => {
  vi.doMock('mongoose', () => ({
    default: {
      connection: { db: { collection: () => collection } },
    },
  }));
};

const setupEnv = (cap: number) => {
  vi.doMock('../../config/env', async () => {
    const real = await vi.importActual<typeof EnvModule>('../../config/env');
    return {
      ...real,
      env: { ...real.env, AI_DAILY_TOKEN_CAP: cap },
    };
  });
};

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('chargeTokens', () => {
  beforeEach(() => {
    setupEnv(1000);
  });

  it('approves a charge within the cap and increments tokensUsed', async () => {
    const fake = buildFakeCollection();
    installMongooseStub(fake);
    const { chargeTokens } = await import('./budget');

    const result = await chargeTokens('recommender', 200);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tokensUsedToday).toBe(200);
      expect(result.capacity).toBe(1000);
    }
  });

  it('rejects a charge that would exceed the cap', async () => {
    const fake = buildFakeCollection();
    installMongooseStub(fake);
    const { chargeTokens } = await import('./budget');

    const r1 = await chargeTokens('recommender', 800);
    expect(r1.ok).toBe(true);

    const r2 = await chargeTokens('recommender', 300);
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.reason).toBe('budget_exceeded');
      expect(r2.tokensUsedToday).toBe(800);
    }
  });

  it('returns cap_zero when the cap is set to 0', async () => {
    vi.resetModules();
    setupEnv(0);
    const fake = buildFakeCollection();
    installMongooseStub(fake);
    const { chargeTokens } = await import('./budget');

    const result = await chargeTokens('recommender', 1);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('cap_zero');
  });
});

describe('readBudgetSnapshot', () => {
  it('returns zero when no doc exists yet', async () => {
    setupEnv(1000);
    const fake = buildFakeCollection();
    installMongooseStub(fake);
    const { readBudgetSnapshot } = await import('./budget');

    const snap = await readBudgetSnapshot();
    expect(snap.tokensUsed).toBe(0);
    expect(snap.capacity).toBe(1000);
  });
});
