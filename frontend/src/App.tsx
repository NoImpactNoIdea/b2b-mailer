import { Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { RequireAdmin, RequireAuth, RequireGuest } from './auth/guards';
import { MailerDesignerPage } from './pages/admin/MailerDesignerPage';
import { LandingPage } from './pages/LandingPage';
import { MailersCatalogPage } from './pages/MailersCatalogPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AccountPage } from './pages/AccountPage';
import { SubscribePage } from './pages/SubscribePage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';

/**
 * Route shape:
 *
 *   MainLayout (top bar + footer)
 *     /                     LandingPage              public, valet mode
 *     /discover             DiscoverPage             public, AI agent — pick a mailer
 *     /mailers              MailersCatalogPage       public, valet mode
 *     /dashboard            DashboardPage            requires auth
 *     /account              AccountPage              requires auth
 *     /subscribe/:slug      SubscribePage            requires auth
 *     /admin/mailers/designer  MailerDesignerPage    requires admin
 *     /privacy              PrivacyPage              public
 *     /terms                TermsPage                public
 *     *                     NotFoundPage
 *
 *   AuthLayout (no chrome — page renders its own AuthCard)
 *     /login                LoginPage                guest only
 *     /register             RegisterPage             guest only
 *     /forgot-password      ForgotPasswordPage       public
 *     /reset-password       ResetPasswordPage        public
 */
const App = () => (
  <Routes>
    <Route element={<MainLayout />}>
      <Route path="/" element={<LandingPage />} />
      <Route path="/discover" element={<DiscoverPage />} />
      <Route path="/mailers" element={<MailersCatalogPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <DashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/account"
        element={
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        }
      />
      <Route
        path="/subscribe/:mailerId"
        element={
          <RequireAuth>
            <SubscribePage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/mailers/designer"
        element={
          <RequireAdmin>
            <MailerDesignerPage />
          </RequireAdmin>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Route>

    <Route element={<AuthLayout />}>
      <Route
        path="/login"
        element={
          <RequireGuest>
            <LoginPage />
          </RequireGuest>
        }
      />
      <Route
        path="/register"
        element={
          <RequireGuest>
            <RegisterPage />
          </RequireGuest>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
    </Route>
  </Routes>
);

export default App;
