import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { httpLogger } from './config/logger';
import { buildHelmet } from './config/helmet';
import { buildSessionMiddleware } from './config/session';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { apiLimiter } from './middleware/rateLimit';
import { healthRouter } from './routes/health.routes';
import { authRouter } from './routes/auth.routes';
import { mailersRouter } from './routes/mailers.routes';
import { subscriptionsRouter } from './routes/subscriptions.routes';
import { adminRouter } from './routes/admin.routes';
import { recommendationsRouter } from './routes/recommendations.routes';

export const buildApp = () => {
  const app = express();

  // Behind a reverse proxy (Heroku) so cookies/IP-based limits work correctly.
  if (env.isProd) {
    app.set('trust proxy', 1);
  }

  app.disable('x-powered-by');
  // Structured request logging + request IDs (x-request-id echoed back).
  app.use(httpLogger);
  app.use(buildHelmet());

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 86400,
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(buildSessionMiddleware());

  // Lightweight global limiter applied to /api only.
  // NOTE: in-memory store. Multi-dyno deployments will rate-limit per dyno; if
  // you need cross-dyno limits, swap for a Mongo or Redis-backed store.
  app.use('/api', apiLimiter);

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/mailers', mailersRouter);
  app.use('/api/subscriptions', subscriptionsRouter);
  app.use('/api/recommendations', recommendationsRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
