import { useState, type FormEvent } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../api/client';
import { authApi } from '../api/auth';
import { TextField } from '../components/ui/TextField';
import { PasswordField } from '../components/ui/PasswordField';
import { SavedFlag } from '../components/ui/SavedFlag';
import { account } from '../lib/copy';

const SectionHeading = ({ title, subtitle }: { title: string; subtitle?: string }) => (
  <div>
    <h2 className="font-display text-[1.05rem] font-semibold tracking-tight text-foreground">
      {title}
    </h2>
    {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
  </div>
);

export const AccountPage = () => {
  const { user, setUser, clearAuth, logoutEverywhere } = useAuth();
  const navigate = useNavigate();

  // ─── Sign out everywhere ────────────────────────────────────────────────
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [signOutAllError, setSignOutAllError] = useState<string | null>(null);

  // ─── Profile ────────────────────────────────────────────────────────────
  const [name, setName] = useState(user?.name ?? '');
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileSubmitting, setProfileSubmitting] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // ─── Password change ────────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Mirror the backend policy in `src/services/passwordPolicy.ts`. Server is
  // authoritative; this is just first-line UX feedback.
  const tooShort = newPassword.length > 0 && newPassword.length < 10;
  const missingLetter = newPassword.length >= 10 && !/[A-Za-z]/.test(newPassword);
  const missingNumber = newPassword.length >= 10 && !/[0-9]/.test(newPassword);
  const policyError = tooShort
    ? 'Password must be at least 10 characters.'
    : missingLetter
      ? 'Password must include a letter.'
      : missingNumber
        ? 'Password must include a number.'
        : null;
  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const passwordInvalid = !currentPassword || !newPassword || policyError !== null || mismatch;

  // ─── Delete account ─────────────────────────────────────────────────────
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const submitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSubmitting(true);
    try {
      const trimmed = name.trim();
      const res = await authApi.updateProfile({ name: trimmed || null });
      setUser(res.user);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Could not save profile');
    } finally {
      setProfileSubmitting(false);
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (passwordInvalid) return;
    setPasswordError(null);
    setPasswordSubmitting(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setPasswordSaved(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSaved(false), 2500);
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Could not change password');
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const submitDelete = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      await authApi.deleteAccount();
      clearAuth();
      navigate('/');
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete account');
      setDeleting(false);
    }
  };

  const submitSignOutAll = async () => {
    setSignOutAllError(null);
    setSigningOutAll(true);
    try {
      await logoutEverywhere();
      navigate('/login');
    } catch (err) {
      setSignOutAllError(err instanceof ApiError ? err.message : 'Could not sign out everywhere');
      setSigningOutAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] px-5 pb-12 pt-10 sm:px-8">
      <header className="mb-8">
        <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.25rem)] font-bold tracking-tight text-foreground">
          Account
        </h1>
        <p className="mt-1 text-foreground/80">Manage your profile, password, and billing.</p>
      </header>

      <div className="flex flex-col gap-6">
        {/* Profile */}
        <section className="card flex flex-col gap-5" aria-labelledby="account-profile">
          <SectionHeading title="Profile" subtitle="Visible only to you." />
          <form onSubmit={submitProfile} className="flex flex-col gap-4">
            <TextField
              id="acct-name"
              label="Display name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              placeholder="Elevated Roofing"
            />
            <TextField
              id="acct-email"
              label="Email"
              type="email"
              value={user?.email ?? ''}
              onChange={() => {}}
              autoComplete="email"
              inputMode="email"
              helpText="Where we send your alerts. Email change isn't supported yet."
              disabled
            />
            {profileError ? <p className="text-sm text-destructive">{profileError}</p> : null}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              {profileSaved ? <SavedFlag>Saved.</SavedFlag> : <span />}
              <button type="submit" className="btn" disabled={profileSubmitting}>
                {profileSubmitting ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Password */}
        <section className="card flex flex-col gap-5" aria-labelledby="account-password">
          <SectionHeading
            title="Password"
            subtitle="At least 10 characters, with a letter and a number."
          />
          <form onSubmit={submitPassword} className="flex flex-col gap-4">
            <PasswordField
              id="acct-current-pw"
              label="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
            <PasswordField
              id="acct-new-pw"
              label="New password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              {...(policyError
                ? { errorText: policyError }
                : { helpText: 'At least 10 characters, with a letter and a number.' })}
            />
            <PasswordField
              id="acct-confirm-pw"
              label="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              {...(mismatch ? { errorText: "Passwords don't match." } : {})}
            />
            {passwordError ? <p className="text-sm text-destructive">{passwordError}</p> : null}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              {passwordSaved ? <SavedFlag>Password updated.</SavedFlag> : <span />}
              <button
                type="submit"
                className="btn"
                disabled={passwordInvalid || passwordSubmitting}
              >
                {passwordSubmitting ? 'Saving…' : 'Update password'}
              </button>
            </div>
          </form>
        </section>

        {/* Billing */}
        {/* Beta plan is free and there's nothing to manage yet. We omit
            the "Manage billing" button entirely until paid plans land —
            a disabled control with no destination is just dead weight.
            The notice below tells the user where they stand. */}
        <section className="card flex flex-col gap-4" aria-labelledby="account-billing">
          <SectionHeading title="Billing" subtitle="Free while we're in beta." />
          <div className="notice-success">
            You&apos;re on the beta plan — no charge. We&apos;ll email you well before that changes.
          </div>
        </section>

        {/* Sessions */}
        <section className="card flex flex-col gap-4" aria-labelledby="account-sessions">
          <SectionHeading
            title="Active sessions"
            subtitle="Sign out of every browser and device where this account is signed in."
          />
          <p className="text-sm text-foreground/85">
            Use this if you ever sign in on a public computer, suspect your account is compromised,
            or just want a clean slate. We&apos;ll sign you out here too — you&apos;ll need to sign
            in again.
          </p>
          {signOutAllError ? <p className="text-sm text-destructive">{signOutAllError}</p> : null}
          <div>
            <button
              type="button"
              onClick={() => void submitSignOutAll()}
              disabled={signingOutAll}
              className="btn-secondary"
            >
              <LogOut size={15} aria-hidden="true" />
              {signingOutAll ? 'Signing out…' : 'Sign out everywhere'}
            </button>
          </div>
        </section>

        {/* Danger zone */}
        <section
          className="card flex flex-col gap-4 border-destructive/35"
          aria-labelledby="account-danger"
        >
          <SectionHeading title="Danger zone" subtitle="Permanent and unrecoverable." />
          {!confirmingDelete ? (
            <div>
              <p className="mb-4 text-foreground/85">{account.deleteWarning}</p>
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="btn-destructive"
              >
                <Trash2 size={15} aria-hidden="true" />
                Delete my account
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-foreground/90">
                {account.deleteConfirmPrefix} <strong>{user?.email}</strong>{' '}
                {account.deleteConfirmSuffix}
              </p>
              {deleteError ? <p className="text-sm text-destructive">{deleteError}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    setDeleteError(null);
                  }}
                  className="btn-secondary"
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void submitDelete()}
                  disabled={deleting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-md border border-destructive bg-destructive px-5 py-3 text-sm font-semibold text-destructive-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  {deleting ? 'Deleting…' : 'Yes, delete forever'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
