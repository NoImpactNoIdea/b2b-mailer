import type { Request } from 'express';

/**
 * Tiny promise wrappers over the callback-style `express-session` API.
 *
 * They exist so route handlers can `await` session lifecycle operations
 * without sprinkling `any` to dodge the `Session` callback signatures.
 * The session object itself is augmented globally in
 * `src/types/session.d.ts`, so `req.session` keeps its full type here.
 */

export const regenerateSession = (req: Request): Promise<void> =>
  new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });

export const saveSession = (req: Request): Promise<void> =>
  new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });

export const destroySession = (req: Request): Promise<void> =>
  new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
