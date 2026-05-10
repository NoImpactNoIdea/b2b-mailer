import session, { type SessionOptions } from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import { env } from './env';

/**
 * Session middleware. Built AFTER `connectDatabase()` resolves so we can
 * reuse the Mongoose MongoClient — one connection pool feeds both data
 * access and the session store.
 */
export const buildSessionMiddleware = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new Error(
      'buildSessionMiddleware called before MongoDB was connected. ' +
        'Ensure connectDatabase() resolves before buildApp().',
    );
  }

  const cookie: SessionOptions['cookie'] = {
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    // SameSite=None + Secure required for cross-site cookies (Cloudflare Pages -> Heroku).
    // In dev (http://localhost) we use 'lax' so cookies still set without TLS.
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
  };
  if (env.COOKIE_DOMAIN) cookie.domain = env.COOKIE_DOMAIN;

  const options: SessionOptions = {
    name: env.SESSION_NAME,
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie,
    store: MongoStore.create({
      client: mongoose.connection.getClient() as unknown as Parameters<
        typeof MongoStore.create
      >[0]['client'],
      collectionName: 'sessions',
      ttl: 60 * 60 * 24 * 7,
      touchAfter: 60 * 10,
      // Store session payloads as BSON sub-documents instead of stringified
      // JSON. Required so we can query `session.userId` directly when we
      // need to mass-invalidate sessions (password change, account
      // deletion, "log out everywhere"). See `auth.service.ts`.
      stringify: false,
    }),
  };

  return session(options);
};
