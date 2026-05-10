import { api } from './client';

export interface User {
  id: string;
  email: string;
  name?: string;
  role: 'user' | 'admin';
}

/**
 * Auth API surface.
 *
 * Endpoints that opt out of the global 401 handler (`skipUnauthorizedHandler: true`):
 *
 *   - `me`     401 means "you're a guest" — normal hydration outcome, not a "session expired" event.
 *   - `login`  401 means "wrong password" — the LoginPage already renders that error.
 *   - `register` 4xx is an error to surface to the form, not a global redirect.
 *
 * Everything else falls through to the global handler so a session that
 * expires mid-session bubbles up to the AuthProvider for redirect.
 */
export const authApi = {
  register: (input: { email: string; password: string; name?: string }) =>
    api.post<{ user: User }>('/auth/register', input, {
      skipUnauthorizedHandler: true,
      suppressToast: true,
    }),

  login: (input: { email: string; password: string }) =>
    api.post<{ user: User }>('/auth/login', input, {
      skipUnauthorizedHandler: true,
      suppressToast: true,
    }),

  logout: () => api.post<void>('/auth/logout', undefined, { suppressToast: true }),

  /** Sign out of every session for this user (other tabs, other devices, this one). */
  logoutAll: () =>
    api.post<void>('/auth/logout-all', undefined, {
      successMessage: 'You have been signed out everywhere.',
    }),

  me: (signal?: AbortSignal) =>
    api.get<{ user: User }>('/auth/me', {
      signal,
      skipUnauthorizedHandler: true,
      suppressToast: true,
    }),

  forgotPassword: (email: string) =>
    api.post<void>('/auth/forgot-password', { email }, { suppressToast: true }),

  resetPassword: (token: string, password: string) =>
    api.post<void>('/auth/reset-password', { token, password }, { suppressToast: true }),

  updateProfile: (input: { name: string | null }) =>
    api.patch<{ user: User }>('/auth/me', input, { successMessage: 'Profile updated.' }),

  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    api.post<void>('/auth/change-password', input, {
      successMessage: 'Password changed. Other sessions were signed out.',
    }),

  deleteAccount: () => api.delete<void>('/auth/me', { suppressToast: true }),
};
