import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { authApi } from '../api/auth';
import { ApiError } from '../api/client';
import { AuthCard } from '../components/ui/AuthCard';
import { TextField } from '../components/ui/TextField';

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authApi.forgotPassword(email);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send reset email');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <AuthCard
        title="Check your inbox."
        subtitle={
          <>
            If an account exists for <strong className="text-foreground">{email}</strong>,
            we&apos;ve emailed you a link to reset your password. Links expire in an hour.
          </>
        }
        footer={
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 text-sm text-foreground/85">
          <MailCheck
            size={18}
            strokeWidth={2.25}
            className="shrink-0 text-secondary"
            aria-hidden="true"
          />
          <span>Email sent. Click the link in your inbox to choose a new password.</span>
        </div>
        <Link to="/login" className="btn-secondary w-full justify-center">
          Back to sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your email and we'll send a link to reset it."
      footer={
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          id="forgot-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
          required
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <button type="submit" className="btn w-full" disabled={submitting}>
          {submitting ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthCard>
  );
};
