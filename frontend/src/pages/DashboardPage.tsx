import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, Plus, Radar } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../api/client';
import { mailersApi, type Mailer } from '../api/mailers';
import { subscriptionsApi, type Subscription } from '../api/subscriptions';
import { EmptyState } from '../components/ui/EmptyState';
import { MailerCatalogCard } from '../components/mailers/MailerCatalogCard';
import { SubscriptionCard } from '../components/subscriptions/SubscriptionCard';
import { SubscriptionCardSkeleton } from '../components/ui/Skeleton';
import { relativeTime } from '../lib/subscriptionFormat';
import { ui, dashboard } from '../lib/copy';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const isRecentDelivery = (iso: string | null): boolean => {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < 7 * MS_PER_DAY;
};

/**
 * "Your radar" — the authenticated home page.
 *
 * Three states:
 *   - empty:  no subscriptions yet -> friendly EmptyState + starter cards
 *   - active: at least one active sub -> hero strip if a delivery happened
 *             in the last week, then a grid of subscription cards
 *   - paused: every sub is paused -> gentle nudge to reactivate
 */
export const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [subscriptions, setSubscriptions] = useState<Subscription[] | null>(null);
  const [mailers, setMailers] = useState<Mailer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actingOn, setActingOn] = useState<string | null>(null);

  const reloadSubs = async () => {
    try {
      const res = await subscriptionsApi.list();
      setSubscriptions(res.subscriptions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load subscriptions');
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [subs, mlrs] = await Promise.all([subscriptionsApi.list(), mailersApi.list()]);
        if (!cancelled) {
          setSubscriptions(subs.subscriptions);
          setMailers(mlrs.mailers);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Could not load dashboard');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mailerBySlug = useMemo(() => {
    const map = new Map<string, Mailer>();
    for (const m of mailers ?? []) map.set(m.slug, m);
    return map;
  }, [mailers]);

  const togglePause = async (sub: Subscription) => {
    setActingOn(sub.id);
    try {
      await subscriptionsApi.update(sub.id, sub.status === 'active' ? 'paused' : 'active');
      await reloadSubs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update subscription');
    } finally {
      setActingOn(null);
    }
  };

  const cancel = async (sub: Subscription) => {
    setActingOn(sub.id);
    try {
      await subscriptionsApi.cancel(sub.id);
      await reloadSubs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel subscription');
    } finally {
      setActingOn(null);
    }
  };

  // Loading: render the same chrome with skeleton cards so the page
  // doesn't reflow when data arrives.
  if (subscriptions === null || mailers === null) {
    return (
      <div className="mx-auto max-w-[1120px] px-5 pb-12 pt-10 sm:px-8">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.25rem)] font-bold tracking-tight text-foreground">
              Your radar
            </h1>
            <p
              className="mt-1 text-sm text-muted-foreground"
              role="status"
              aria-label="Loading your radar"
            >
              Loading your alerts…
            </p>
          </div>
        </header>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <SubscriptionCardSkeleton />
          <SubscriptionCardSkeleton />
          <SubscriptionCardSkeleton />
        </div>
      </div>
    );
  }

  const liveSubs = subscriptions.filter((s) => s.status !== 'canceled');
  const activeSubs = liveSubs.filter((s) => s.status === 'active');
  const allPaused = liveSubs.length > 0 && activeSubs.length === 0;
  const empty = liveSubs.length === 0;

  // Most recent delivery within the last 7 days, surfaced as a hero strip.
  const recentDelivery = liveSubs
    .filter((s) => isRecentDelivery(s.lastDeliveredAt))
    .sort((a, b) => {
      const aT = a.lastDeliveredAt ? new Date(a.lastDeliveredAt).getTime() : 0;
      const bT = b.lastDeliveredAt ? new Date(b.lastDeliveredAt).getTime() : 0;
      return bT - aT;
    })[0];

  const greetName = user?.name?.split(' ')[0] || user?.email?.split('@')[0];
  const firedThisWeek = liveSubs.filter((s) => isRecentDelivery(s.lastDeliveredAt)).length;

  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-12 pt-10 sm:px-8">
      {/* HEADER */}
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {greetName ? (
            <p className="mb-1 text-sm font-medium text-muted-foreground">
              Signed in as {greetName}
            </p>
          ) : null}
          <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.25rem)] font-bold tracking-tight text-foreground">
            {empty ? 'Welcome to your radar.' : allPaused ? 'Your radar is paused.' : 'Your radar'}
          </h1>
          {!empty && !allPaused ? (
            <p className="mt-1 text-foreground/80">
              {dashboard.signalsOnRadar(activeSubs.length)}
              {firedThisWeek > 0 ? ` · ${firedThisWeek} fired in the last week` : ''}
            </p>
          ) : null}
        </div>
        {!empty ? (
          <Link to="/mailers" className="btn-secondary self-start sm:self-auto">
            <Plus size={16} />
            {ui.browseCta}
          </Link>
        ) : null}
      </header>

      {error ? <p className="mb-4 text-sm text-destructive">{error}</p> : null}

      {/* RECENT DELIVERY HERO (only when something fired this week) */}
      {recentDelivery && !empty ? (
        <div className="mb-8 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-5 shadow-card">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
          >
            <Bell size={20} strokeWidth={2.25} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-foreground">
              {mailerBySlug.get(recentDelivery.mailerSlug)?.name ?? recentDelivery.mailerSlug} fired{' '}
              {relativeTime(recentDelivery.lastDeliveredAt)}
            </p>
            <p className="text-sm text-muted-foreground">Email delivered to your inbox.</p>
          </div>
        </div>
      ) : null}

      {/* MAIN BODY */}
      {empty ? (
        <>
          <EmptyState
            icon={Radar}
            title={dashboard.emptyTitle}
            body={dashboard.emptyBody}
            actions={
              <>
                <Link to="/mailers" className="btn">
                  {ui.browseCta}
                  <ArrowRight size={18} />
                </Link>
                <Link to="/" className="btn-secondary">
                  How it works
                </Link>
              </>
            }
          />
          {mailers.length > 0 ? (
            <section className="mt-12">
              <h2 className="font-display mb-1 text-xl font-semibold tracking-tight text-foreground">
                Popular signals to start with
              </h2>
              <p className="mb-6 text-sm text-muted-foreground">
                A good starting point depending on your trade.
              </p>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {mailers.slice(0, 3).map((m) => (
                  <MailerCatalogCard
                    key={m.id}
                    mailer={m}
                    isSubscribed={false}
                    onPrimary={() => navigate(`/subscribe/${m.slug}`)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {liveSubs.map((sub) => {
            const mailer = mailerBySlug.get(sub.mailerSlug);
            const fired =
              sub.status === 'active' && isRecentDelivery(sub.lastDeliveredAt)
                ? relativeTime(sub.lastDeliveredAt)
                : undefined;
            return (
              <SubscriptionCard
                key={sub.id}
                subscription={sub}
                mailerName={mailer?.name ?? sub.mailerSlug}
                busy={actingOn === sub.id}
                onTogglePause={() => void togglePause(sub)}
                onEdit={() => navigate(`/subscribe/${sub.mailerSlug}`)}
                onCancel={() => void cancel(sub)}
                {...(fired ? { firedRecentlyLabel: fired } : {})}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
