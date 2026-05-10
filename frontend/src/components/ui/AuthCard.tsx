import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Brandmark } from './Brandmark';
import { RadarVisual } from './RadarVisual';
import { brand } from '../../config/brand';

interface AuthCardProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * Renders the segmented "Log in / Sign up" toggle above the form. Pass
   * `'login'` or `'register'` to mark which side is active. Forgot/reset
   * pages omit this so the toggle doesn't appear in unrelated flows.
   */
  authMode?: 'login' | 'register';
}

/**
 * Auth shell shared by login / register / forgot / reset.
 *
 * Layout: form panel on the left, brand-led poster on the right (radar
 * illustration + tagline + the signals we watch). Both columns use the
 * exact same vertical rhythm — `h-8` brand row at top (Brandmark on the
 * left, an empty spacer on the right), `flex-1` centered content below —
 * so the title on the left and the radar on the right share a center
 * line. Without that shared top row the right panel sat noticeably lower.
 *
 * Pages just hand us a title, optional subtitle, the actual form fields,
 * and (for login/register) an `authMode` so we render the segmented
 * toggle. No card wrapper around the form — fields sit directly on the
 * surface so the page feels lighter.
 */
export const AuthCard = ({ title, subtitle, children, footer, authMode }: AuthCardProps) => {
  const location = useLocation();
  // Forward `?next=` (and friends) when the user toggles between
  // log-in and sign-up so they keep their destination after auth.
  const suffix = location.search || '';

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid min-h-screen max-w-[1200px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── FORM PANEL ─────────────────────────────────────────────────── */}
        <section className="flex min-h-screen flex-col px-5 py-7 sm:px-12">
          {/* Brand row — fixed h-8 so it matches the empty spacer on the
              right column and both centered regions align vertically. */}
          <div className="flex h-8 items-center">
            <Link
              to="/"
              aria-label={`${brand.name} home`}
              className="inline-flex rounded-md focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              <Brandmark />
            </Link>
          </div>

          <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-12">
            <div className="rr-auth-fade">
              <div className="mb-7">
                <h1 className="font-display text-[clamp(1.75rem,2.6vw,2.1rem)] font-bold tracking-tight text-foreground">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
                ) : null}
              </div>

              {authMode ? <AuthModeToggle active={authMode} suffix={suffix} /> : null}

              {children}

              {footer ? (
                <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
              ) : null}
            </div>
          </div>
        </section>

        {/* ── BRAND POSTER ────────────────────────────────────────────────── */}
        {/* Deliberately minimal: just the radar illustration and the brand
            tagline. The Brandmark on the left column establishes identity,
            so we don't repeat the wordmark or restate the value prop here.
            Keeping this side quiet lets the form on the left be the focus. */}
        <aside className="hidden min-h-screen flex-col bg-muted/30 px-10 py-7 lg:flex">
          {/* Empty h-8 spacer mirrors the Brandmark row on the left so the
              flex-1 centered region below shares a vertical mid-line. */}
          <div aria-hidden="true" className="h-8" />

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-12 text-center">
            <div className="rr-auth-fade flex flex-col items-center">
              <RadarVisual />
              <h2 className="font-display mt-8 text-[clamp(1.5rem,2.4vw,2rem)] font-bold leading-tight tracking-tight text-foreground">
                {brand.tagline}.
              </h2>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};

/**
 * Segmented pill that swaps between /login and /register without losing
 * the `?next=` destination. Rendered as a `tablist` for AT, but it's
 * really two router links so right-click / open-in-new-tab works.
 */
interface AuthModeToggleProps {
  active: 'login' | 'register';
  suffix: string;
}

const AuthModeToggle = ({ active, suffix }: AuthModeToggleProps) => {
  const baseLink =
    'flex-1 rounded-md py-2 text-center text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background';
  const activeLink = 'bg-surface text-foreground shadow-sm';
  const idleLink = 'text-muted-foreground hover:text-foreground';
  return (
    <div
      role="tablist"
      aria-label="Authentication"
      className="mb-6 flex gap-1 rounded-lg border border-border bg-muted/60 p-1"
    >
      <Link
        to={`/login${suffix}`}
        role="tab"
        aria-selected={active === 'login'}
        className={`${baseLink} ${active === 'login' ? activeLink : idleLink}`}
      >
        Log in
      </Link>
      <Link
        to={`/register${suffix}`}
        role="tab"
        aria-selected={active === 'register'}
        className={`${baseLink} ${active === 'register' ? activeLink : idleLink}`}
      >
        Sign up
      </Link>
    </div>
  );
};
