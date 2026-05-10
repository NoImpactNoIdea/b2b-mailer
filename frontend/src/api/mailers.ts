import { api } from './client';

export type Vertical = 'roofing' | 'plumbing' | 'landscaping' | 'other';

/**
 * Each value here corresponds to one signal source the backend can evaluate.
 * Mirror the union exported from `src/services/signals/definitions/` on
 * the backend — adding a signal there should add an entry here, in
 * `lib/signalPresentation.ts` (icon + audience), in
 * `lib/subscriptionFormat.ts` (threshold copy), and in the corresponding
 * branches of `SubscriptionConfigForm` + `EmailPreview`.
 *
 * The backend stays presentation-free — all icon/copy choices live on
 * the frontend.
 */
export type SignalType = 'mock' | 'hail' | 'freeze';

export interface Mailer {
  id: string;
  slug: string;
  name: string;
  description: string;
  vertical: Vertical;
  signalType: SignalType;
  cadenceMinutes: number;
  active: boolean;
  /**
   * Whether this mailer shows up in the public catalog. The list
   * endpoint already filters on this (so any mailer here is `true`),
   * but the field is exposed because the single-mailer endpoint does
   * not filter — admin tooling can read it.
   */
  isPublic: boolean;
  /**
   * Whether the dispatcher passes alerts for this mailer through the
   * AI email enricher. Surfaced for admin tooling; regular UI ignores it.
   */
  aiEnrichmentEnabled: boolean;
}

/**
 * Standard list response. `nextCursor` is opaque — pass it back as
 * `?cursor=` to fetch the next page; `null` means the list is done.
 */
export interface MailersList {
  mailers: Mailer[];
  count: number;
  nextCursor: string | null;
}

export interface ListMailersOptions {
  vertical?: Vertical;
  limit?: number;
  cursor?: string;
}

const buildListQuery = (opts: ListMailersOptions): string => {
  const params = new URLSearchParams();
  if (opts.vertical) params.set('vertical', opts.vertical);
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.cursor) params.set('cursor', opts.cursor);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
};

export const mailersApi = {
  list: (opts: ListMailersOptions = {}) => api.get<MailersList>(`/mailers${buildListQuery(opts)}`),
  get: (slug: string) => api.get<{ mailer: Mailer }>(`/mailers/${encodeURIComponent(slug)}`),
};

/**
 * Pretty cadence string. Used by debug screens / admin tools that want to
 * show how often a mailer is evaluated. Not currently surfaced in the
 * production catalog UI but kept as a reusable utility because the data is
 * already shipped on every Mailer.
 */
export const formatCadence = (minutes: number): string => {
  if (minutes < 60) return `Every ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Every ${hours} hr`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Daily' : `Every ${days} days`;
};
