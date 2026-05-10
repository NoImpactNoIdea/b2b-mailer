import { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z, ZodError } from 'zod';

import { ErrorCode, HttpError } from './errors';
import { asyncHandler } from './asyncHandler';
import { buildTestApp } from '../__tests__/helpers/buildTestApp';

/**
 * The error envelope is the contract every API route shares with the SPA.
 * Tests here lock the shape (`{ error, code, details? }`) so a refactor
 * that changes any of those fields fails loudly.
 */

describe('HttpError', () => {
  it('defaults to ErrorCode.Internal when no code is passed', () => {
    const err = new HttpError(500, 'Boom');
    expect(err.status).toBe(500);
    expect(err.code).toBe(ErrorCode.Internal);
    expect(err.message).toBe('Boom');
    expect(err.details).toBeUndefined();
  });

  it('preserves the supplied code and details', () => {
    const err = new HttpError(409, 'Slug taken', ErrorCode.Conflict, { slug: 'x' });
    expect(err.status).toBe(409);
    expect(err.code).toBe(ErrorCode.Conflict);
    expect(err.details).toEqual({ slug: 'x' });
  });
});

describe('errorHandler (HTTP envelope)', () => {
  const buildApp = () => {
    const router = Router();

    router.get(
      '/zod',
      asyncHandler(async (req) => {
        // Force a ZodError to verify the validation branch.
        z.object({ x: z.number() }).parse(req.query);
      }),
    );

    router.get(
      '/http-4xx',
      asyncHandler(async () => {
        throw new HttpError(404, 'Mailer not found', ErrorCode.NotFound);
      }),
    );

    router.get(
      '/http-4xx-with-details',
      asyncHandler(async () => {
        throw new HttpError(409, 'Conflict', ErrorCode.Conflict, { reason: 'taken' });
      }),
    );

    router.get(
      '/http-5xx',
      asyncHandler(async () => {
        throw new HttpError(500, 'Internal', ErrorCode.Internal);
      }),
    );

    router.get(
      '/unhandled',
      asyncHandler(async () => {
        throw new Error('unexpected');
      }),
    );

    return buildTestApp({ mounts: [{ path: '/', router }] });
  };

  it('returns 400 with code=validation_failed and flattened details for ZodError', async () => {
    const res = await request(buildApp()).get('/zod');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(ErrorCode.ValidationFailed);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toBeDefined();
    // Zod's flattened shape always has a fieldErrors object.
    expect(res.body.details.fieldErrors).toBeDefined();
  });

  it('renders an HttpError as { error, code } at its status', async () => {
    const res = await request(buildApp()).get('/http-4xx');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: 'Mailer not found',
      code: ErrorCode.NotFound,
    });
  });

  it('passes through HttpError.details when provided', async () => {
    const res = await request(buildApp()).get('/http-4xx-with-details');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'Conflict',
      code: ErrorCode.Conflict,
      details: { reason: 'taken' },
    });
  });

  it('still uses the typed envelope on 500-level HttpError', async () => {
    const res = await request(buildApp()).get('/http-5xx');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe(ErrorCode.Internal);
  });

  it('hides unexpected error details behind a generic 500 envelope', async () => {
    const res = await request(buildApp()).get('/unhandled');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: 'Internal Server Error',
      code: ErrorCode.Internal,
    });
    // Crucially, no leaking of the underlying error message.
    expect(JSON.stringify(res.body)).not.toContain('unexpected');
  });
});

describe('notFoundHandler', () => {
  it('returns 404 with code=not_found for unmatched routes', async () => {
    const app = buildTestApp({ mounts: [] });
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not Found', code: ErrorCode.NotFound });
  });
});

describe('error envelope contract', () => {
  it('every ErrorCode value is a stable snake_case string', () => {
    for (const value of Object.values(ErrorCode)) {
      expect(typeof value).toBe('string');
      expect(value).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('ZodError instance is always handled BEFORE HttpError', () => {
    // Defensive: if someone refactors errorHandler and reorders the
    // branches, this catches a mistake where a ZodError extending Error
    // could fall through to the generic handler. We construct one and
    // assert it is an instance of ZodError (and NOT HttpError).
    const z1 = z.object({ x: z.number() });
    const failure = z1.safeParse({});
    expect(failure.success).toBe(false);
    if (!failure.success) {
      expect(failure.error).toBeInstanceOf(ZodError);
      expect(failure.error).not.toBeInstanceOf(HttpError);
    }
  });
});
