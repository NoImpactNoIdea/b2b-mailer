import { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { ErrorCode } from './errors';
import { requireAuth, requireGuest, requireRole } from './auth';
import { buildTestApp, fakeSessionMiddleware } from '../__tests__/helpers/buildTestApp';

/**
 * The auth middlewares are tiny but they're the second line of defense on
 * every protected endpoint. Each guard is exercised against a synthetic
 * session injected via `fakeSessionMiddleware`, hitting both the allow
 * branch (200) and the deny branch (envelope check).
 */

const protectedRouter = () => {
  const router = Router();
  router.get('/auth-only', requireAuth, (_req, res) => res.json({ ok: true }));
  router.get('/guest-only', requireGuest, (_req, res) => res.json({ ok: true }));
  router.get('/admin-only', requireRole('admin'), (_req, res) => res.json({ ok: true }));
  router.get('/user-only', requireRole('user'), (_req, res) => res.json({ ok: true }));
  return router;
};

const buildApp = (session: Parameters<typeof fakeSessionMiddleware>[0]) =>
  buildTestApp({
    preMiddleware: [fakeSessionMiddleware(session)],
    mounts: [{ path: '/', router: protectedRouter() }],
  });

describe('requireAuth', () => {
  it('passes through when session.userId is present', async () => {
    const res = await request(buildApp({ userId: 'u1' })).get('/auth-only');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects guests with 401 + code=unauthorized', async () => {
    const res = await request(buildApp(null)).get('/auth-only');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(ErrorCode.Unauthorized);
  });
});

describe('requireGuest', () => {
  it('passes through when no session.userId', async () => {
    const res = await request(buildApp(null)).get('/guest-only');
    expect(res.status).toBe(200);
  });

  it('rejects authenticated users with 400 + code=already_authenticated', async () => {
    const res = await request(buildApp({ userId: 'u1' })).get('/guest-only');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(ErrorCode.AlreadyAuthenticated);
  });
});

describe('requireRole', () => {
  it('rejects unauthenticated calls with 401', async () => {
    const res = await request(buildApp(null)).get('/admin-only');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(ErrorCode.Unauthorized);
  });

  it('allows users with the matching role', async () => {
    const res = await request(buildApp({ userId: 'u1', role: 'user' })).get('/user-only');
    expect(res.status).toBe(200);
  });

  it('rejects users without the required role', async () => {
    const res = await request(buildApp({ userId: 'u1', role: 'user' })).get('/admin-only');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ErrorCode.Forbidden);
  });

  it('admins implicitly satisfy any role check (admin override)', async () => {
    // The middleware short-circuits when `session.role === 'admin'` so an
    // admin can hit user-scoped routes too. This is intentional — pinning
    // it here so a refactor that flips it triggers the test.
    const res = await request(buildApp({ userId: 'u1', role: 'admin' })).get('/user-only');
    expect(res.status).toBe(200);
  });
});
