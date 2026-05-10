import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { authApi } from '../api/auth';
import { ApiError } from '../api/client';
import { AuthCard } from '../components/ui/AuthCard';
import { PasswordField } from '../components/ui/PasswordField';

const validatePolicy = (pw: string): string | null => {
  if (pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Za-z]/.test(pw)) return 'Password must include a letter.';
  if (!/[0-9]/.test(pw)) return 'Password must include a number.';
  return null;
};

export const ResetPasswordPage = () => {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const policyError = password.length > 0 ? validatePolicy(password) : null;
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (policyError) {
      setError(policyError);
      return;
    }
    if (mismatch) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset password');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthCard
        title="Reset link is missing."
        subtitle="The link in your email looks incomplete. Request a new one and try again."
        footer={
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Back to sign in
          </Link>
        }
      >
        <Link to="/forgot-password" className="btn w-full justify-center">
          Request a new link
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title="Password updated." subtitle="You can sign in with your new password now.">
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 text-sm text-foreground/85">
          <CheckCircle2
            size={18}
            strokeWidth={2.25}
            className="shrink-0 text-secondary"
            aria-hidden="true"
          />
          <span>You&apos;re all set. Use your new password to sign in.</span>
        </div>
        <Link to="/login" className="btn w-full justify-center">
          Sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      subtitle="Pick something you'll remember on a job site."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <PasswordField
          id="new-password"
          label="New password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
          {...(policyError
            ? { errorText: policyError }
            : { helpText: 'At least 10 characters, with a letter and a number.' })}
        />
        <PasswordField
          id="confirm-password"
          label="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
          required
          {...(mismatch ? { errorText: "Passwords don't match." } : {})}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <button type="submit" className="btn w-full" disabled={submitting}>
          {submitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </AuthCard>
  );
};
