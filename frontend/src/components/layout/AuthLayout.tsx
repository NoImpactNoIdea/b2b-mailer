import { Outlet } from 'react-router-dom';

/**
 * Layout for auth screens (login, register, forgot, reset).
 *
 * Auth pages render an `<AuthCard />` themselves which provides the brand
 * mark and centered card shell, so this layout intentionally has no chrome
 * of its own. It exists mostly to make routes uniform.
 */
export const AuthLayout = () => (
  <div className="min-h-screen bg-background text-foreground">
    <Outlet />
  </div>
);
