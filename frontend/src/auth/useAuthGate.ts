import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';

/**
 * "Valet mode" — the site is fully browseable as a guest. This hook lets a
 * specific action (e.g. "Sign up for this mailer") demand authentication and
 * resume itself after login.
 *
 * Usage:
 *   const gate = useAuthGate();
 *   <button onClick={() => gate.run(`/subscribe/${mailer.id}`)}>Sign up</button>
 *
 * Behavior:
 *   - authenticated -> navigate immediately to `to`
 *   - guest         -> navigate to /login?next=<to>; on success, login/register
 *                      pages read `next` and bounce back here.
 */
export const useAuthGate = () => {
  const { status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const run = useCallback(
    (to: string, options: { mode?: 'login' | 'register' } = {}) => {
      if (status === 'authenticated') {
        navigate(to);
        return;
      }
      const target = options.mode === 'register' ? '/register' : '/login';
      const next = encodeURIComponent(to);
      navigate(`${target}?next=${next}`, {
        state: { from: location },
      });
    },
    [navigate, status, location],
  );

  return { run, isAuthenticated: status === 'authenticated', status };
};

/**
 * Read & sanitize the `?next=` redirect target. We only honor same-site,
 * absolute-path redirects (i.e. starting with "/") to avoid open-redirect bugs.
 */
export const readNextParam = (search: string, fallback = '/'): string => {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('next');
    if (!raw) return fallback;
    const decoded = decodeURIComponent(raw);
    if (!decoded.startsWith('/') || decoded.startsWith('//')) return fallback;
    return decoded;
  } catch {
    return fallback;
  }
};
