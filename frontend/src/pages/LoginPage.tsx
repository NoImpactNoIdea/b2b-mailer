import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { readNextParam } from '../auth/useAuthGate';
import { ApiError } from '../api/client';
import { AuthCard } from '../components/ui/AuthCard';
import { TextField } from '../components/ui/TextField';
import { PasswordField } from '../components/ui/PasswordField';
import { auth } from '../lib/copy';

const POST_LOGIN_DEFAULT = '/dashboard';

export const LoginPage = () => {
  const { login, sessionExpired, acknowledgeExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = readNextParam(location.search, POST_LOGIN_DEFAULT);

  // Capture the expired flag at mount so the banner shows even after the
  // user starts typing (the input changes don't re-trigger this effect).
  // We acknowledge it on unmount so it doesn't follow them past this page.
  const [showExpiredBanner, setShowExpiredBanner] = useState(false);
  useEffect(() => {
    if (sessionExpired) {
      setShowExpiredBanner(true);
      acknowledgeExpired();
    }
  }, [sessionExpired, acknowledgeExpired]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      authMode="login"
      title="Welcome back."
      subtitle={
        showExpiredBanner ? (
          <span className="text-foreground/85">{auth.sessionExpiredBanner}</span>
        ) : next !== POST_LOGIN_DEFAULT ? (
          <>{auth.loginGatedSubtitle}</>
        ) : undefined
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
          required
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <button type="submit" className="btn w-full" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
        <div className="text-center text-sm">
          <Link
            to="/forgot-password"
            className="font-medium text-muted-foreground hover:text-foreground hover:underline"
          >
            Forgot your password?
          </Link>
        </div>
      </form>
    </AuthCard>
  );
};
