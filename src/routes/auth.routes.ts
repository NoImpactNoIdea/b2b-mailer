import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { authLimiter } from '../middleware/rateLimit';
import { requireAuth, requireGuest } from '../middleware/auth';
import { ErrorCode, HttpError } from '../middleware/errors';
import { destroySession, regenerateSession, saveSession } from '../middleware/sessionHelpers';
import { passwordSchema } from '../services/passwordPolicy';
import {
  changeUserPassword,
  deleteUserAccount,
  getUserById,
  invalidateAllSessions,
  issuePasswordResetToken,
  registerUser,
  resetPasswordWithToken,
  updateUserName,
  verifyUserCredentials,
} from '../services/auth.service';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../config/emails';
import { env } from '../config/env';
import { logger } from '../config/logger';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: passwordSchema,
  name: z.string().trim().min(1).max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
});

const forgotSchema = z.object({
  email: z.string().email().max(254),
});

const resetSchema = z.object({
  token: z.string().min(16).max(256),
  password: passwordSchema,
});

const updateProfileSchema = z.object({
  name: z.string().trim().max(120).optional().nullable(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

authRouter.post(
  '/register',
  authLimiter,
  requireGuest,
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const user = await registerUser(input);

    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.role = user.role;
    await saveSession(req);

    // Welcome email is best-effort. It must never block a successful signup,
    // so we await it but only log on failure (the wrapper itself is non-throwing).
    const welcomeResult = await sendWelcomeEmail({
      to: user.email,
      ...(user.name ? { recipientName: user.name } : {}),
    });
    if (!welcomeResult.ok) {
      logger.warn(
        { reason: welcomeResult.reason, email: user.email },
        '[auth] welcome email not sent',
      );
    }

    res.status(201).json({ user });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  requireGuest,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await verifyUserCredentials(email, password);

    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.role = user.role;
    await saveSession(req);

    res.json({ user });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    if (!req.session?.userId) {
      return res.status(204).end();
    }
    await destroySession(req);
    res.clearCookie(env.SESSION_NAME, {
      httpOnly: true,
      sameSite: env.isProd ? 'none' : 'lax',
      secure: env.isProd,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    return res.status(204).end();
  }),
);

/**
 * "Sign out everywhere" — invalidates every session belonging to the
 * current user, including this one. The cookie is cleared so the browser
 * forgets it; any other tab / device for this account will get a 401 on
 * its next request and bounce to /login.
 *
 * Use case: user suspects their credentials are compromised, or wants a
 * clean slate after sharing a device.
 */
authRouter.post(
  '/logout-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.session.userId!;
    await invalidateAllSessions(userId);
    // The current session row was just deleted out from under us, so
    // `destroySession` may resolve cleanly or surface a "session not
    // found" — either way the cookie needs clearing.
    await destroySession(req).catch(() => undefined);
    res.clearCookie(env.SESSION_NAME, {
      httpOnly: true,
      sameSite: env.isProd ? 'none' : 'lax',
      secure: env.isProd,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    res.status(204).end();
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getUserById(req.session.userId!);
    if (!user) {
      await destroySession(req);
      throw new HttpError(401, 'Session no longer valid', ErrorCode.Unauthorized);
    }
    res.json({ user });
  }),
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = forgotSchema.parse(req.body);
    const issued = await issuePasswordResetToken(email);

    if (issued) {
      const resetUrl = `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(issued.token)}`;
      const result = await sendPasswordResetEmail({
        to: issued.userEmail,
        ...(issued.userName ? { recipientName: issued.userName } : {}),
        resetUrl,
        expiresInMinutes: 60,
      });
      if (!result.ok) {
        logger.warn({ reason: result.reason }, '[auth] password reset email not sent');
        if (!env.isProd) {
          logger.info({ email: issued.userEmail, resetUrl }, '[auth] dev reset URL (no SendGrid)');
        }
      }
    }

    // Always 204 — do not leak whether the email exists.
    res.status(204).end();
  }),
);

authRouter.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token, password } = resetSchema.parse(req.body);
    await resetPasswordWithToken(token, password);
    res.status(204).end();
  }),
);

authRouter.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { name } = updateProfileSchema.parse(req.body);
    const user = await updateUserName(req.session.userId!, name ?? null);
    res.json({ user });
  }),
);

authRouter.post(
  '/change-password',
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    await changeUserPassword(
      req.session.userId!,
      currentPassword,
      newPassword,
      // Pass the current session id so it survives the mass-invalidation
      // sweep — the user shouldn't be signed out of the very tab they
      // just used to change their password.
      req.sessionID,
    );
    res.status(204).end();
  }),
);

/**
 * Permanently deletes the current user's account.
 *
 * After deleting the user record (and cancelling their subscriptions in
 * `deleteUserAccount`), the session is destroyed and the cookie cleared so
 * the client immediately drops to guest state.
 */
authRouter.delete(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.session.userId!;
    await deleteUserAccount(userId);
    await destroySession(req);
    res.clearCookie(env.SESSION_NAME, {
      httpOnly: true,
      sameSite: env.isProd ? 'none' : 'lax',
      secure: env.isProd,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    res.status(204).end();
  }),
);
