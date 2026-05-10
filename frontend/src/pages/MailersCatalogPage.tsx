import { useEffect, useMemo, useState } from 'react';
import { Inbox } from 'lucide-react';
import { mailersApi, type Mailer, type Vertical } from '../api/mailers';
import { subscriptionsApi, type Subscription } from '../api/subscriptions';
import { useAuth } from '../auth/AuthProvider';
import { useAuthGate } from '../auth/useAuthGate';
import { ApiError } from '../api/client';
import { MailerCatalogCard } from '../components/mailers/MailerCatalogCard';
import { TabFilter } from '../components/ui/TabFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { CardGridSkeleton } from '../components/ui/Skeleton';
import { VERTICAL_PRESENTATION } from '../lib/signalPresentation';
import { ui } from '../lib/copy';

type TabValue = 'all' | Vertical;

// Stable display order of the vertical tabs. We pull labels from the
// presentation registry so adding a new vertical is a one-line change there.
const VERTICAL_ORDER: ReadonlyArray<Vertical> = ['roofing', 'plumbing', 'landscaping', 'other'];

/**
 * Public catalog of every mailer the backend exposes. Browseable while
 * logged out (the cards still show); the Subscribe action gates auth via
 * `useAuthGate`. Authenticated users also get a "subscribed" indicator that
 * swaps the action to "Manage."
 */
export const MailersCatalogPage = () => {
  const { status } = useAuth();
  const gate = useAuthGate();

  const [mailers, setMailers] = useState<Mailer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subscribedSlugs, setSubscribedSlugs] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<TabValue>('all');

  useEffect(() => {
    let cancelled = false;
    mailersApi
      .list()
      .then((res) => {
        if (!cancelled) setMailers(res.mailers);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Authenticated viewers also get their existing subscription map so we can
  // show "Manage" instead of "Subscribe" on cards they're already on.
  useEffect(() => {
    if (status !== 'authenticated') return;
    let cancelled = false;
    subscriptionsApi
      .list()
      .then((res: { subscriptions: Subscription[] }) => {
        if (!cancelled) {
          setSubscribedSlugs(
            new Set(
              res.subscriptions.filter((s) => s.status !== 'canceled').map((s) => s.mailerSlug),
            ),
          );
        }
      })
      .catch((err) => {
        // Non-fatal: the catalog still works, we just can't show "Manage"
        // pills for already-subscribed mailers. 401 means the session
        // expired between the auth check and this fetch — silently ignore
        // and let `RequireAuth` redirect on the next protected nav.
        if (cancelled || (err instanceof ApiError && err.status === 401)) return;
        // Anything else is worth logging so it doesn't disappear silently.
        console.warn('[catalog] failed to load user subscriptions', err);
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  const tabs = useMemo(() => {
    const counts = new Map<Vertical, number>();
    for (const m of mailers ?? []) {
      counts.set(m.vertical, (counts.get(m.vertical) ?? 0) + 1);
    }
    return [
      { value: 'all' as const, label: 'All', count: mailers?.length ?? 0 },
      ...VERTICAL_ORDER.filter((v) => (counts.get(v) ?? 0) > 0).map((v) => ({
        value: v,
        label: VERTICAL_PRESENTATION[v],
        count: counts.get(v)!,
      })),
    ];
  }, [mailers]);

  const filtered =
    tab === 'all' ? (mailers ?? []) : (mailers ?? []).filter((m) => m.vertical === tab);

  const handleCardClick = (m: Mailer) => {
    // "Get alerts" and "Edit" both deep-link to the same configure page —
    // /subscribe/:slug renders create OR edit depending on whether the user
    // already has a row for this mailer.
    gate.run(`/subscribe/${m.slug}`);
  };

  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-12 pt-10 sm:px-8">
      <header className="mb-8">
        <h1 className="font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-bold tracking-tight text-foreground">
          {ui.catalogPageTitle}
        </h1>
        <p className="mt-2 max-w-2xl text-foreground/80">
          Pick the signals that match your work. Configure your service area. We&apos;ll email you
          the moment one fires.
        </p>
      </header>

      {error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load the catalog: {error}</p>
      ) : mailers === null ? (
        <CardGridSkeleton count={6} />
      ) : (
        <>
          <div className="mb-6">
            <TabFilter
              tabs={tabs}
              value={tab}
              onChange={setTab}
              ariaLabel="Filter mailers by vertical"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No signals here yet."
              body="We're still expanding the catalog. Check the other tabs, or let us know what you'd like us to watch."
              actions={
                <button type="button" onClick={() => setTab('all')} className="btn-secondary">
                  See all signals
                </button>
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((m) => (
                <MailerCatalogCard
                  key={m.id}
                  mailer={m}
                  isSubscribed={subscribedSlugs.has(m.slug)}
                  onPrimary={() => handleCardClick(m)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
