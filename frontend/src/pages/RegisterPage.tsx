import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { readNextParam } from '../auth/useAuthGate';
import { ApiError } from '../api/client';
import { AuthCard } from '../components/ui/AuthCard';
import { TextField } from '../components/ui/TextField';
import { PasswordField } from '../components/ui/PasswordField';

const POST_REGISTER_DEFAULT = '/dashboard';

const validatePolicy = (pw: string): string | null => {
  if (pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Za-z]/.test(pw)) return 'Password must include a letter.';
  if (!/[0-9]/.test(pw)) return 'Password must include a number.';
  return null;
};

export const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = readNextParam(location.search, POST_REGISTER_DEFAULT);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const policyError = password.length > 0 ? validatePolicy(password) : null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (policyError) {
      setError(policyError);
      return;
    }
    setSubmitting(true);
    try {
      await register({ email, password, ...(name.trim() ? { name: name.trim() } : {}) });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign up failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      authMode="register"
      title="Create your account"
      subtitle="Free while we're in beta. Turn on alerts in under a minute."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          id="reg-name"
          label="Business or display name (optional)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          placeholder="Elevated Roofing"
        />
        <TextField
          id="reg-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
          required
          helpText="Where we'll send your alerts."
        />
        <PasswordField
          id="reg-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
          {...(policyError
            ? { errorText: policyError }
            : {
                helpText: 'At least 10 characters, with a letter and a number.',
              })}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <button type="submit" className="btn w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          By creating an account you agree to our{' '}
          <Link to="/terms" className="font-medium text-foreground hover:underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="font-medium text-foreground hover:underline">
            Privacy Policy
          </Link>
          . We&apos;ll never sell your data or send marketing email.
        </p>
      </form>
    </AuthCard>
  );
};
