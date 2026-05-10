// Base URL strategy:
//   - VITE_API_URL set  -> cross-origin call to that base (e.g. https://api.example.com/api)
//   - VITE_API_URL empty -> same-origin /api (Vite dev proxy in dev, or co-hosted API)
const RAW_BASE = import.meta.env.VITE_API_URL ?? '';
const API_BASE = RAW_BASE ? RAW_BASE.replace(/\/+$/, '') : '/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /**
   * Suppress the global toast for this request. Useful when a page renders
   * an inline error near the form instead.
   */
  suppressToast?: boolean;
  /**
   * Optional success toast. Keep this opt-in so routine reads don't spam the
   * user, but mutations can acknowledge the action consistently.
   */
  successMessage?: string;
  /**
   * Skip the global 401 handler for this specific request. Used by the
   * auth bootstrap (`/auth/me` on app mount) and login/register flows
   * where a 401 means "you're a guest" / "wrong password" — not "your
   * session just expired."
   */
  skipUnauthorizedHandler?: boolean;
}

/**
 * Global handler invoked when any non-bootstrap request returns 401.
 * `AuthProvider` registers itself here so a session that expires
 * mid-session immediately propagates to the React tree (clear state +
 * redirect to /login with a "session expired" reason) instead of
 * surfacing as a one-off page error.
 *
 * Stays a module-level mutable callback so the client doesn't need to
 * import React. AuthProvider sets it on mount and unsets on unmount.
 */
let onUnauthorized: ((path: string) => void) | null = null;

export type ApiMessageEvent = {
  variant: 'success' | 'error' | 'info';
  title?: string;
  message: string;
  path: string;
  status?: number;
  code?: string;
};

let onApiMessage: ((event: ApiMessageEvent) => void) | null = null;

export const setUnauthorizedHandler = (handler: ((path: string) => void) | null): void => {
  onUnauthorized = handler;
};

export const setApiMessageHandler = (handler: ((event: ApiMessageEvent) => void) | null): void => {
  onApiMessage = handler;
};

export const apiRequest = async <T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => {
  const {
    method = 'GET',
    body,
    signal,
    headers,
    suppressToast,
    successMessage,
    skipUnauthorizedHandler,
  } = options;

  const init: RequestInit = {
    method,
    credentials: 'include', // session cookie
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers ?? {}),
    },
    signal,
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    if (!suppressToast) {
      onApiMessage?.({
        variant: 'error',
        title: 'Network error',
        message: 'Could not reach the server. Check your connection and try again.',
        path,
        status: 0,
        code: 'network_error',
      });
    }
    throw new ApiError(0, 'Network error', 'network_error', err);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null);
  } else {
    payload = await response.text().catch(() => '');
  }

  if (!response.ok) {
    const obj: Record<string, unknown> =
      payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const errVal = obj.error;
    const codeVal = obj.code;
    const message = typeof errVal === 'string' ? errVal : `Request failed (${response.status})`;
    const code = typeof codeVal === 'string' ? codeVal : undefined;

    // Surface 401s globally so the AuthProvider can clear stale state and
    // bounce the user to /login. Bootstrap calls (initial /auth/me) and
    // login/register opt out — for them, a 401 just means "you're a guest"
    // or "wrong password," not "your session just expired."
    if (response.status === 401 && !skipUnauthorizedHandler) {
      onUnauthorized?.(path);
    }

    if (!suppressToast && !(response.status === 401 && !skipUnauthorizedHandler)) {
      onApiMessage?.({
        variant: 'error',
        title: response.status >= 500 ? 'Server error' : 'Request failed',
        message,
        path,
        status: response.status,
        code,
      });
    }

    throw new ApiError(response.status, message, code, payload);
  }

  if (successMessage && !suppressToast) {
    onApiMessage?.({
      variant: 'success',
      title: 'Done',
      message: successMessage,
      path,
      status: response.status,
    });
  }

  return payload as T;
};

export const api = {
  get: <T>(path: string, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'PATCH', body }),
  delete: <T>(path: string, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'DELETE' }),
};
