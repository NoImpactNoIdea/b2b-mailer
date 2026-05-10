/**
 * User-facing lexicon for the SPA.
 *
 * Why this file exists: "Subscribe" reads as "give me your credit card or
 * your inbox" to most users. The product is actually about turning on
 * alerts for signals near you — so we use action-oriented language that
 * matches that mental model, and we keep the wording in one place so a
 * future rebrand or A/B test only touches this module.
 *
 * BACKEND VS FRONTEND: the backend keeps its durable internal vocabulary
 * (`Subscription` model, `subscribeUser` service, `active|paused|canceled`
 * status). This file only governs what users read on screen.
 *
 * Conventions:
 *   - Verbs first ("Get alerts"), nouns second ("Signals", "your radar").
 *   - Tone: terse, confident, never apologetic.
 *   - No emoji, no exclamation marks (we save those for fired signals).
 */

export const ui = {
  /** Top-bar nav and catalog page heading. The brand voice talks about "signals"; the URL stays /mailers for compatibility. */
  navSignals: 'Signals',
  catalogPageTitle: 'Signals',
  /** "Browse signals" / "Browse more signals" CTAs (landing, dashboard, post-confirm). */
  browseCta: 'Browse signals',
  browseMoreCta: 'Browse more signals',
  /** Back-link label on the configure page. */
  backToCatalog: 'All signals',
} as const;

/**
 * Action verbs around the watch/alert lifecycle.
 *
 * "Get alerts" is the load-bearing verb because it describes exactly what
 * the user is signing up for — an email arrives when something fires.
 * "Edit" is the affordance once they're already on, because they're now
 * tuning their config, not deciding to opt in.
 */
export const actions = {
  /** Catalog card primary CTA when the user is NOT yet receiving this signal. */
  getAlerts: 'Get alerts',
  /** Catalog card primary CTA when the user IS already receiving this signal. */
  edit: 'Edit',
  /** Configure form submit label for a brand-new subscription. */
  turnOn: 'Turn on alerts',
  /** Configure form submit label when editing an existing config. */
  saveChanges: 'Save changes',
  /** SubscriptionCard third button (the destructive-leaning action). */
  stop: 'Stop alerts',
  /** Aria label for the Stop button — interpolate the mailer name in. */
  stopAriaTemplate: (mailerName: string) => `Stop alerts for ${mailerName}`,
} as const;

/**
 * Done-state copy shown after a successful create/update on /subscribe/:slug.
 * Brand-aligned ("on your radar") and neutral about ongoing commitment.
 */
export const done = {
  /** First-time confirmation. Interpolate the mailer name in. */
  createdTitle: 'On your radar.',
  createdBody: (mailerName: string) => `We'll email you the moment ${mailerName} fires near you.`,
  /** Edit confirmation. */
  updatedTitle: 'Settings saved.',
  updatedBody: (mailerName: string) => `Your new settings for ${mailerName} are saved.`,
} as const;

/**
 * Subtitle on /login when the user was bounced here from an auth-gated
 * action (e.g. clicking "Get alerts" on a card while signed out). Reading
 * this should make it obvious why they're being asked to sign in.
 */
export const auth = {
  loginGatedSubtitle: 'Sign in to turn on alerts.',
  /** Banner shown on /login when the user landed there via a session-expired 401. */
  sessionExpiredBanner: 'Your session expired. Sign in again to continue.',
} as const;

/**
 * Trust-strip copy on the public landing page. Small commitments, mostly
 * about reassuring guests that this is a low-risk thing to try.
 */
export const trust = {
  cancellationHeading: 'Stop or pause in one click.',
  cancellationBody: 'Pause or stop alerts for any signal whenever you want. No phone trees.',
} as const;

/**
 * Empty-state and dashboard read-out copy. The dashboard is the user's
 * "tool surface" so it leans terse.
 */
export const dashboard = {
  emptyTitle: 'Pick your first signal.',
  emptyBody:
    "Your radar is empty. Pick a signal, set your service area, and we'll email you the moment something fires.",
  /** Live count line. Pure-function so the page can format the right plural. */
  signalsOnRadar: (count: number) => `${count} signal${count === 1 ? '' : 's'} on your radar`,
} as const;

/** Copy that appears in the danger zone of /account when deleting an account. */
export const account = {
  deleteWarning:
    'Deleting your account permanently removes your alerts, history, and settings. This cannot be undone.',
  deleteConfirmPrefix: 'This will permanently delete',
  deleteConfirmSuffix: 'and all of your alerts. Are you sure?',
} as const;
