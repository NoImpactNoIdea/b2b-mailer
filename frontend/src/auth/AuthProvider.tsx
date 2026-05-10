import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, setUnauthorizedHandler } from '../api/client';
import { authApi, type User } from '../api/auth';

type AuthStatus = 'loading' | 'authenticated' | 'guest';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  /**
   * Set when the user's session was just invalidated mid-session (a 401
   * landed on a non-bootstrap request). The LoginPage reads it to render
   * a "Your session expired" banner. Cleared after one successful login
   * or once the user navigates back to a public surface.
   */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; name?: string }) => Promise<void>;
  logout: () => Promise<void>;
  /** Sign out of every session for this user, across all tabs/devices. */
  logoutEverywhere: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Optimistically replaces the cached user (e.g. after a profile update). */
  setUser: (user: User) => void;
  /** Local logout — clears state without calling the API. Used after delete-account. */
  clearAuth: () => void;
  /** Manually clear the `sessionExpired` flag, e.g. after rendering the banner. */
  acknowledgeExpired: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Name of the cross-tab BroadcastChannel. Module-level so we don't reopen it on every render. */
const AUTH_CHANNEL_NAME = 'revenue-radar-auth';

/**
 * Cross-tab event payload. Tabs broadcast on every state transition so
 * sibling tabs in the same browser stay in sync without polling.
 *
 * - `login`         this tab just transitioned guest -> authed
 * - `logout`        this tab just transitioned authed -> guest
 * - `userChanged`   the cached user object was replaced (profile edit,
 *                   role change, etc.). Lets siblings refetch /me.
 */
type AuthBroadcast =
  | { type: 'login'; userId: string; at: number }
  | { type: 'logout'; at: number }
  | { type: 'userChanged'; userId: string; at: number };

/**
 * Open a BroadcastChannel if the runtime supports it. Returns `null` in
 * jsdom (Vitest) and on older browsers — callers must no-op on null.
 */
const openAuthChannel = (): BroadcastChannel | null => {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(AUTH_CHANNEL_NAME);
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [sessionExpired, setSessionExpired] = useState(false);

  // Stable refs so the global 401 handler / BroadcastChannel listeners /
  // visibilitychange listener can read latest state without re-binding
  // every render.
  const inflight = useRef<AbortController | null>(null);
  const userRef = useRef<User | null>(null);
  const statusRef = useRef<AuthStatus>('loading');
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const refresh = useCallback(async () => {
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    try {
      const { user: fresh } = await authApi.me(ctrl.signal);
      setUser(fresh);
      setStatus('authenticated');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setStatus('guest');
        return;
      }
      // Network or unexpected error — keep prior state if we have one,
      // otherwise drop to guest so the app stays usable.
      if (statusRef.current !== 'authenticated') {
        setUser(null);
        setStatus('guest');
      }
    }
  }, []);

  // ── Bootstrap: hydrate auth state on mount ────────────────────────────────
  useEffect(() => {
    void refresh();
    return () => inflight.current?.abort();
  }, [refresh]);

  // ── Global 401 handler ────────────────────────────────────────────────────
  // Any non-bootstrap request that comes back 401 means "the session that
  // was good a moment ago is now gone" — clear local state and flag the
  // expiry so the LoginPage can render a friendly banner. The route guard
  // then handles the actual redirect.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      // Only react if we actually thought we were authed — otherwise this
      // is a normal "you're a guest" outcome, no UX change needed.
      if (statusRef.current !== 'authenticated') return;
      setUser(null);
      setStatus('guest');
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // ── Cross-tab sync via BroadcastChannel ──────────────────────────────────
  // Every state transition publishes an event so other tabs in the same
  // browser don't keep stale UI ("Tab A signs in as Bob while Tab B still
  // shows Alice"). BroadcastChannel doesn't echo to the sender, so no
  // self-loops.
  useEffect(() => {
    const ch = openAuthChannel();
    channelRef.current = ch;
    if (!ch) return;

    const handler = (event: MessageEvent<AuthBroadcast>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'logout') {
        // Some sibling tab signed out. If we still think we're authed,
        // re-hydrate; the `/me` call will become a 401 and drop us to
        // guest cleanly.
        if (statusRef.current === 'authenticated') void refresh();
        return;
      }
      if (msg.type === 'login') {
        // Sibling signed in. Two interesting sub-cases:
        //   - we were guest → become authed
        //   - we were authed as a different user → swap to the new identity
        if (statusRef.current !== 'authenticated' || userRef.current?.id !== msg.userId) {
          void refresh();
        }
        return;
      }
      if (msg.type === 'userChanged') {
        // Profile / role edit happened in another tab. Re-fetch so we
        // don't show a stale name in the top bar.
        if (statusRef.current === 'authenticated' && userRef.current?.id === msg.userId) {
          void refresh();
        }
      }
    };

    ch.addEventListener('message', handler);
    return () => {
      ch.removeEventListener('message', handler);
      ch.close();
      channelRef.current = null;
    };
  }, [refresh]);

  // ── Visibility / focus refresh ────────────────────────────────────────────
  // When the tab returns to the foreground, re-validate the session. If
  // the user signed out elsewhere, deleted their account, or had their
  // session invalidated by a password change in another browser, this
  // call surfaces it before they touch any UI.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (statusRef.current === 'loading') return;
      void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refresh]);

  // ── Mutators ──────────────────────────────────────────────────────────────

  const broadcast = useCallback((msg: AuthBroadcast) => {
    channelRef.current?.postMessage(msg);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { user: fresh } = await authApi.login({ email, password });
      setUser(fresh);
      setStatus('authenticated');
      setSessionExpired(false);
      broadcast({ type: 'login', userId: fresh.id, at: Date.now() });
    },
    [broadcast],
  );

  const register = useCallback(
    async (input: { email: string; password: string; name?: string }) => {
      const { user: fresh } = await authApi.register(input);
      setUser(fresh);
      setStatus('authenticated');
      setSessionExpired(false);
      broadcast({ type: 'login', userId: fresh.id, at: Date.now() });
    },
    [broadcast],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      setStatus('guest');
      broadcast({ type: 'logout', at: Date.now() });
    }
  }, [broadcast]);

  const logoutEverywhere = useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      setUser(null);
      setStatus('guest');
      broadcast({ type: 'logout', at: Date.now() });
    }
  }, [broadcast]);

  const setUserState = useCallback(
    (next: User) => {
      setUser(next);
      setStatus('authenticated');
      broadcast({ type: 'userChanged', userId: next.id, at: Date.now() });
    },
    [broadcast],
  );

  const clearAuth = useCallback(() => {
    setUser(null);
    setStatus('guest');
    broadcast({ type: 'logout', at: Date.now() });
  }, [broadcast]);

  const acknowledgeExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionExpired,
      login,
      register,
      logout,
      logoutEverywhere,
      refresh,
      setUser: setUserState,
      clearAuth,
      acknowledgeExpired,
    }),
    [
      status,
      user,
      sessionExpired,
      login,
      register,
      logout,
      logoutEverywhere,
      refresh,
      setUserState,
      clearAuth,
      acknowledgeExpired,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};
