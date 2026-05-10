import { brand } from '../config/brand';

export const TermsPage = () => (
  <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
    <header className="mb-8">
      <p className="badge mb-4">Terms</p>
      <h1 className="font-display text-[clamp(1.85rem,3.5vw,2.75rem)] font-bold tracking-tight text-foreground">
        Terms of Service
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: May 10, 2026</p>
    </header>

    <div className="space-y-6 text-sm leading-relaxed text-foreground/85 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_p]:mt-2">
      <p>
        These terms govern your use of {brand.name}. By creating an account or using the service,
        you agree to these terms.
      </p>

      <h2>Service</h2>
      <p>
        {brand.name} monitors configured signals and sends email alerts when our systems determine a
        signal has fired in a watched service area. Alerts are informational and may be delayed,
        incomplete, unavailable, or inaccurate because they depend on third-party data sources.
      </p>

      <h2>Your Responsibilities</h2>
      <p>
        You are responsible for keeping your account credentials secure, configuring accurate
        service areas and thresholds, and deciding how to use any alert information in your
        business.
      </p>

      <h2>No Guaranteed Results</h2>
      <p>
        We do not guarantee leads, revenue, weather outcomes, availability of upstream data, or any
        specific business result. You should use professional judgment before acting on an alert.
      </p>

      <h2>Email And Compliance</h2>
      <p>
        You may not use the service to send unlawful, deceptive, or unsolicited marketing. Signal
        alerts are sent to account holders and configured recipients for operational use.
      </p>

      <h2>Account Changes</h2>
      <p>
        You can pause or stop alerts at any time. We may suspend or terminate accounts that abuse
        the service, threaten its security, or violate these terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms can be sent to the support address listed in our emails, or to
        the owner/operator of this deployment.
      </p>
    </div>
  </div>
);
