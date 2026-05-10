import { brand } from '../config/brand';

export const PrivacyPage = () => (
  <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
    <header className="mb-8">
      <p className="badge mb-4">Privacy</p>
      <h1 className="font-display text-[clamp(1.85rem,3.5vw,2.75rem)] font-bold tracking-tight text-foreground">
        Privacy Policy
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: May 10, 2026</p>
    </header>

    <div className="space-y-6 text-sm leading-relaxed text-foreground/85 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_p]:mt-2">
      <p>
        {brand.name} helps trade businesses monitor local buying signals and receive email alerts.
        This policy explains the information we collect, how we use it, and the choices you have.
      </p>

      <h2>Information We Collect</h2>
      <p>
        We collect account information you provide, such as your name, email address, password, and
        business context. We also store alert settings, including service-area ZIP codes,
        thresholds, selected signals, and alert status.
      </p>

      <h2>How We Use Information</h2>
      <p>
        We use your information to authenticate your account, run the signals you turn on, send
        transactional emails, improve the product, protect the service, and respond to support
        requests.
      </p>

      <h2>Email</h2>
      <p>
        We send transactional email for account security and signal alerts. You can pause or stop
        alerts from your dashboard. Security emails may still be sent when needed to operate or
        protect your account.
      </p>

      <h2>Vendors</h2>
      <p>
        We use trusted infrastructure and service providers for hosting, database storage,
        transactional email, analytics/logging, and AI-assisted product features. They process data
        only as needed to provide those services to us.
      </p>

      <h2>Your Choices</h2>
      <p>
        You can update your profile, pause or stop alerts, sign out everywhere, and delete your
        account from the app. Deleting your account removes your alerts, history, and settings.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about privacy can be sent to the support address listed in our emails, or to the
        owner/operator of this deployment.
      </p>
    </div>
  </div>
);
