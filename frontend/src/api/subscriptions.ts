import { api } from './client';
import type { SignalType } from './mailers';

export type SubscriptionStatus = 'active' | 'paused' | 'canceled';

export interface Subscription {
  id: string;
  userId: string;
  mailerId: string;
  mailerSlug: string;
  signalType: SignalType;
  config: Record<string, unknown>;
  status: SubscriptionStatus;
  lastEvaluatedAt: string | null;
  lastDeliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Standard list response. `nextCursor` is opaque — pass it back as
 * `?cursor=` to fetch the next page; `null` means the list is done.
 */
export interface SubscriptionsList {
  subscriptions: Subscription[];
  count: number;
  nextCursor: string | null;
}

export interface ListSubscriptionsOptions {
  limit?: number;
  cursor?: string;
  /** Include rows with `status === 'canceled'`. Default: omit them. */
  includeCanceled?: boolean;
}

const buildListQuery = (opts: ListSubscriptionsOptions): string => {
  const params = new URLSearchParams();
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.cursor) params.set('cursor', opts.cursor);
  if (opts.includeCanceled) params.set('includeCanceled', 'true');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
};

export const subscriptionsApi = {
  list: (opts: ListSubscriptionsOptions = {}) =>
    api.get<SubscriptionsList>(`/subscriptions${buildListQuery(opts)}`),

  create: (mailerSlug: string, config: Record<string, unknown>) =>
    api.post<{ subscription: Subscription }>(
      '/subscriptions',
      { mailerSlug, config },
      {
        successMessage: 'Alerts turned on.',
      },
    ),

  update: (id: string, status: 'active' | 'paused') =>
    api.patch<{ subscription: Subscription }>(
      `/subscriptions/${id}`,
      { status },
      {
        successMessage: status === 'active' ? 'Alerts resumed.' : 'Alerts paused.',
      },
    ),

  cancel: (id: string) =>
    api.delete<void>(`/subscriptions/${id}`, { successMessage: 'Alerts stopped.' }),
};
