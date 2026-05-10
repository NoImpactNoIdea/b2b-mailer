import { Link, NavLink } from 'react-router-dom';
import { Brandmark } from '../ui/Brandmark';
import { ThemeToggle } from '../../theme/ThemeToggle';
import { useAuth } from '../../auth/AuthProvider';
import { ui } from '../../lib/copy';

const linkBase =
  'inline-flex min-h-[40px] items-center rounded-md px-3 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background';

const navInactive = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const navActive = 'bg-muted text-foreground';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `${linkBase} ${isActive ? navActive : navInactive}`;

/**
 * App chrome: brand mark on the left, mode-aware navigation on the right.
 *
 * Two modes:
 *   - guest      -> Discover, Signals, Sign in, Get started CTA
 *   - signed-in  -> Dashboard, Signals, Discover, Account, Sign out
 *
 * "Signals" still routes to /mailers — the URL is durable, the label uses
 * brand-aligned vocabulary (see `frontend/src/lib/copy.ts`). Discover is
 * the AI mailer picker; it stays available to authed users so they can add
 * a second/third signal without thinking through the catalog manually.
 *
 * The auth screens render their own centered shell, so they're rendered
 * inside `AuthLayout` (no top bar) — not here.
 *
 * Mobile note: secondary destinations (Account, Discover, Designer) hide
 * below `sm` to keep the bar from wrapping. The primary tasks — Dashboard,
 * Signals, Sign out — stay visible on a phone.
 */
export const TopBar = () => {
  const { status, logout, user } = useAuth();
  const authed = status === 'authenticated';
  const isAdmin = authed && user?.role === 'admin';

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-5 sm:px-8">
        <Link
          to="/"
          aria-label="Revenue Radar home"
          className="rounded-md focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
        >
          <Brandmark />
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {authed ? (
            <>
              <NavLink to="/dashboard" className={navClass}>
                Dashboard
              </NavLink>
              <NavLink to="/mailers" className={navClass}>
                {ui.navSignals}
              </NavLink>
              <NavLink to="/discover" className={`${navClass} hidden sm:inline-flex`}>
                Discover
              </NavLink>
              <NavLink to="/account" className={`${navClass} hidden sm:inline-flex`}>
                Account
              </NavLink>
              {isAdmin ? (
                <NavLink
                  to="/admin/mailers/designer"
                  className={`${navClass} hidden sm:inline-flex`}
                >
                  Designer
                </NavLink>
              ) : null}
              <ThemeToggle />
              <button
                type="button"
                onClick={() => void logout()}
                className={`${linkBase} ${navInactive}`}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/discover" className={navClass}>
                Discover
              </NavLink>
              <NavLink to="/mailers" className={navClass}>
                {ui.navSignals}
              </NavLink>
              <ThemeToggle />
              <Link
                to="/login"
                className="px-2 py-2 text-sm font-semibold text-foreground hover:underline"
              >
                Sign in
              </Link>
              <Link to="/register" className="btn px-4 py-2 text-sm">
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};
