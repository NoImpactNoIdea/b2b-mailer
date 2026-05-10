import { Outlet, useLocation } from 'react-router-dom';
import { TopBar } from './TopBar';
import { Footer } from '../ui/Footer';

/**
 * Default page chrome: top bar with brand + nav, page content, footer.
 * Used for landing, mailers catalog, dashboard, account, configure, 404.
 *
 * Pages own their own internal padding/sections — this layout deliberately
 * does NOT impose a max-width or padding so hero sections can paint
 * edge-to-edge.
 *
 * Each route mount triggers a quick fade/lift on the main region by
 * keying it on `location.pathname`. Honors prefers-reduced-motion via
 * the `.rr-page-fade` rule in index.css. Also exposes a skip-to-content
 * link for keyboard users so the top-bar doesn't have to be tabbed
 * through every navigation.
 */
export const MainLayout = () => {
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
      >
        Skip to content
      </a>
      <TopBar />
      <main id="main-content" key={location.pathname} className="rr-page-fade flex-1" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
