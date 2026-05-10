import argon2 from 'argon2';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Subscription } from '../models/Subscription';
import { User, toPublicUser, type PublicUser } from '../models/User';
import { ErrorCode, HttpError } from '../middleware/errors';
import { logger } from '../config/logger';

/** Mongo's well-known "duplicate key" error code. */
const MONGO_DUP_KEY = 11000;

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  (err as { code?: number }).code === MONGO_DUP_KEY;

/**
 * Shape of a session row written by connect-mongo. The driver's default
 * `_id` type is `ObjectId`, but connect-mongo uses the session ID — which
 * is a base64 string — so we have to model that explicitly.
 */
interface SessionRow {
  _id: string;
  expires: Date;
  session: { userId?: string; role?: 'user' | 'admin' } & Record<string, unknown>;
}

/**
 * Direct handle on the connect-mongo `sessions` collection.
 *
 * `connect-mongo` is configured with `stringify: false`, so each session's
 * payload (including `session.userId`) is queryable as a BSON sub-document.
 * Callers should treat the return value as nullable: in tests, the
 * Mongoose connection may not have a live `db` yet.
 */
const sessionsCollection = () => mongoose.connection.db?.collection<SessionRow>('sessions');

/**
 * Delete every session for `userId` *except* the one identified by
 * `keepSessionId`. Used during password change so the tab the user is
 * actively typing in stays authed, but every other tab / device for that
 * account is forced to re-auth with the new password.
 *
 * Failures are logged, not raised: a partial invalidation is far better
 * than failing the password-change flow itself.
 */
export const invalidateOtherSessions = async (
  userId: string,
  keepSessionId: string,
): Promise<void> => {
  const coll = sessionsCollection();
  if (!coll) return;
  try {
    await coll.deleteMany({
      'session.userId': userId,
      _id: { $ne: keepSessionId },
    });
  } catch (err) {
    logger.warn({ err, userId }, '[auth] failed to invalidate other sessions');
  }
};

/**
 * Delete every session for `userId`, including the current one. Used by
 * account deletion and the "Sign out everywhere" affordance.
 */
export const invalidateAllSessions = async (userId: string): Promise<void> => {
  const coll = sessionsCollection();
  if (!coll) return;
  try {
    await coll.deleteMany({ 'session.userId': userId });
  } catch (err) {
    logger.warn({ err, userId }, '[auth] failed to invalidate all sessions');
  }
};

const RESET_TOKEN_TTL_MS = 1000 * 60 * 60; // 1 hour

const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id });

const verifyPassword = (hash: string, plain: string) => argon2.verify(hash, plain);

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export const registerUser = async (input: {
  email: string;
  password: string;
  name?: string;
}): Promise<PublicUser> => {
  const email = input.email.trim().toLowerCase();

  // Cheap pre-check so the common "this email is already used" path returns
  // a clear 409 without paying for an argon2 hash.
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists', ErrorCode.Conflict);
  }

  const passwordHash = await hashPassword(input.password);
  try {
    const doc = await User.create({
      email,
      passwordHash,
      name: input.name?.trim() || undefined,
      role: 'user',
    });
    return toPublicUser(doc);
  } catch (err) {
    // The pre-check above can lose to a concurrent register on the same
    // email. The unique index on `email` will reject the dup, which Mongo
    // surfaces as a 11000 duplicate-key error — translate to a 409 so the
    // client sees the same response either way.
    if (isDuplicateKey(err)) {
      throw new HttpError(409, 'An account with this email already exists', ErrorCode.Conflict);
    }
    throw err;
  }
};

export const verifyUserCredentials = async (
  email: string,
  password: string,
): Promise<PublicUser> => {
  const user = await User.findOne({ email: email.trim().toLowerCase() });
  // Always perform a verify-shaped op to avoid trivial email enumeration via timing.
  const dummyHash =
    '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRzb21lc2FsdA$' +
    'Yh6Gph+xqXc0lT2C1lz3WfDQbXk3wD6gA8DnK+UoJg4';

  const ok = await verifyPassword(user?.passwordHash ?? dummyHash, password).catch(() => false);
  if (!user || !ok) {
    throw new HttpError(401, 'Invalid email or password', ErrorCode.InvalidCredentials);
  }
  return toPublicUser(user);
};

export const getUserById = async (id: string): Promise<PublicUser | null> => {
  const user = await User.findById(id);
  return user ? toPublicUser(user) : null;
};

/**
 * Returns a one-time plaintext token to embed in the email link.
 * Only the SHA-256 hash is stored, so a leak of the DB doesn't expose live tokens.
 *
 * Always succeeds (even if email is unknown) to avoid leaking which addresses exist.
 */
export const issuePasswordResetToken = async (
  email: string,
): Promise<{ token: string; userEmail: string; userName?: string } | null> => {
  const normalized = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalized });
  if (!user) return null;

  const token = crypto.randomBytes(32).toString('hex');
  user.passwordResetTokenHash = sha256(token);
  user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await user.save();

  return {
    token,
    userEmail: user.email,
    ...(user.name ? { userName: user.name } : {}),
  };
};

export const resetPasswordWithToken = async (token: string, newPassword: string): Promise<void> => {
  const tokenHash = sha256(token);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  });
  if (!user) {
    throw new HttpError(400, 'Reset link is invalid or has expired', ErrorCode.InvalidResetToken);
  }
  user.passwordHash = await hashPassword(newPassword);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  await user.save();
};

export const updateUserName = async (userId: string, name: string | null): Promise<PublicUser> => {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(404, 'User not found', ErrorCode.NotFound);
  // Empty string clears the name (so the UI can render the email instead).
  user.name = name?.trim() || undefined;
  await user.save();
  return toPublicUser(user);
};

/**
 * Verifies the current password, updates to the new one, and invalidates
 * every OTHER session belonging to this user — the tab calling this stays
 * authed (no surprise sign-out) but other browsers / devices / tabs that
 * still hold the old credential are forced to re-auth.
 *
 * `currentSessionId` should be `req.sessionID` from the route handler.
 */
export const changeUserPassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentSessionId: string,
): Promise<void> => {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'Session no longer valid', ErrorCode.Unauthorized);
  const ok = await verifyPassword(user.passwordHash, currentPassword).catch(() => false);
  if (!ok) {
    throw new HttpError(400, 'Current password is incorrect', ErrorCode.InvalidCredentials);
  }
  user.passwordHash = await hashPassword(newPassword);
  // Invalidate any outstanding password-reset link as well so a stolen email
  // can't be used after the legitimate user changes their password.
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  // Best-effort: drop every other session for this user. Failures here are
  // logged inside the helper, not propagated, because the password change
  // itself succeeded.
  await invalidateOtherSessions(userId, currentSessionId);
};

/**
 * Permanently deletes the user record, their subscriptions, and every
 * session belonging to them.
 *
 * Order matters: we delete the User first. If the subsequent Subscription
 * or session sweeps fail (network blip, lost connection), the dispatcher's
 * orphan check (`runOnce`) will clean up subscriptions whose `userId` no
 * longer points to a real user, and session middleware will reject the
 * stale cookie on the next request. That makes this operation
 * effectively self-healing without needing a Mongo transaction (which
 * requires a replica set / Atlas and wouldn't work in dev with a
 * standalone Mongo).
 *
 * The caller is responsible for destroying the *current* session and
 * clearing the cookie afterwards.
 */
export const deleteUserAccount = async (userId: string): Promise<void> => {
  const result = await User.deleteOne({ _id: userId });
  if (result.deletedCount === 0) {
    throw new HttpError(404, 'User not found', ErrorCode.NotFound);
  }
  try {
    await Subscription.deleteMany({ userId });
  } catch (err) {
    // The user is gone; their subscriptions are orphans now and the
    // dispatcher will GC them on the next pass. Don't fail the request.
    logger.warn({ err, userId }, '[auth] orphan-sub cleanup failed; dispatcher will GC');
  }
  // Wipe every stored session for this user (other tabs, other devices)
  // so the cookies they hold cannot be used to land on a "ghost" account.
  await invalidateAllSessions(userId);
};
