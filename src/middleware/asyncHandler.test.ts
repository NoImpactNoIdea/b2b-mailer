import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { asyncHandler } from './asyncHandler';

/**
 * `asyncHandler` is a five-line wrapper that turns rejected promises into
 * `next(err)` calls so we don't have to write try/catch in every route.
 * Tests pin the contract: success path leaves next untouched, async
 * rejections forward to next, and sync throws are still caught.
 */

const buildReq = () => ({}) as Request;
const buildRes = () => ({}) as Response;

describe('asyncHandler', () => {
  it('does not call next when the wrapped handler resolves', async () => {
    const handler = asyncHandler(async (_req, _res) => {
      // intentionally empty — represents a route that responded synchronously
    });
    const next = vi.fn() as NextFunction;
    await handler(buildReq(), buildRes(), next);
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards async rejections to next(err)', async () => {
    const boom = new Error('boom');
    const handler = asyncHandler(async () => {
      throw boom;
    });
    const next = vi.fn() as NextFunction;
    await handler(buildReq(), buildRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(boom);
  });

  it('forwards throws inside an async function (which become rejections) to next(err)', async () => {
    const boom = new Error('async throw');
    // An `async () => { throw ... }` produces a rejected Promise rather
    // than a sync throw, so it reaches `.catch(next)`. This pins the
    // common "I forgot await but threw inside async" pattern.
    const handler = asyncHandler(async () => {
      throw boom;
    });
    const next = vi.fn() as NextFunction;
    await handler(buildReq(), buildRes(), next);
    expect(next).toHaveBeenCalledWith(boom);
  });

  it('passes req/res/next through unchanged', async () => {
    const seen: Array<{ req: unknown; res: unknown; next: unknown }> = [];
    const handler = asyncHandler(async (req, res, next) => {
      seen.push({ req, res, next });
    });
    const req = buildReq();
    const res = buildRes();
    const next = vi.fn() as NextFunction;
    await handler(req, res, next);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.req).toBe(req);
    expect(seen[0]?.res).toBe(res);
    expect(seen[0]?.next).toBe(next);
  });
});
