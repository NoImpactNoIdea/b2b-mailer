import express, { type Express, type RequestHandler, type Router } from 'express';
import { errorHandler, notFoundHandler } from '../../middleware/errors';

/**
 * Test-only Express app builder.
 *
 * The production app (`buildApp` in `src/app.ts`) layers in helmet, cors,
 * the global rate limiter, and a Mongo-backed session store. Those are
 * great in production but they'd require a live Mongo (and slow every
 * test) here. This helper mounts only what the route under test needs:
 *
 *   - `express.json()`           — body parsing
 *   - optional pre-middleware    — e.g. fake-session injectors
 *   - the router(s) you mount
 *   - the same `notFoundHandler` + `errorHandler` as production so the
 *     JSON error envelope is identical to what the SPA sees
 *
 * Use it from supertest tests like:
 *
 *   const app = buildTestApp({ mounts: [{ path: '/api/mailers', router: mailersRouter }] });
 *   const res = await request(app).get('/api/mailers');
 *
 * For routes that read `req.session`, pass `preMiddleware` to inject a
 * fake session object so `requireAuth` / `requireRole` can be exercised
 * without `express-session` + connect-mongo.
 */
export interface TestAppMount {
  path: string;
  router: Router;
}

export interface BuildTestAppOptions {
  mounts: TestAppMount[];
  /** Middleware applied BEFORE the mounted routers (e.g. fake session). */
  preMiddleware?: RequestHandler[];
}

export const buildTestApp = (opts: BuildTestAppOptions): Express => {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  for (const mw of opts.preMiddleware ?? []) {
    app.use(mw);
  }

  for (const { path, router } of opts.mounts) {
    app.use(path, router);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

/**
 * Inject a synthetic session onto every request. Lets route tests exercise
 * `requireAuth` / `requireRole` without a real session store.
 *
 * Pass `null` to simulate a guest. Pass `{ userId, role }` to simulate an
 * authenticated user. The middleware stamps both `req.session` AND
 * `req.session.id` so any code path that reads either keeps working.
 */
export const fakeSessionMiddleware = (
  session: { userId: string; role?: 'user' | 'admin' } | null,
): RequestHandler => {
  return (req, _res, next) => {
    if (!session) {
      // Set session to an empty object so `req.session?.userId` is falsy
      // — the same shape express-session presents for an unauthenticated
      // request that hasn't yet been issued a cookie.
      (req as unknown as { session: Record<string, unknown> }).session = {};
      return next();
    }
    (req as unknown as { session: Record<string, unknown> }).session = {
      id: 'test-session',
      userId: session.userId,
      role: session.role ?? 'user',
    };
    return next();
  };
};
