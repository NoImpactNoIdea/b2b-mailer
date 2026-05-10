import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mailersApi, type Mailer } from '../api/mailers';
import { useAuthGate } from '../auth/useAuthGate';
import { brand } from '../config/brand';
import { ui, trust } from '../lib/copy';
import { MailerCatalogCard } from '../components/mailers/MailerCatalogCard';
import { RadarVisual } from '../components/ui/RadarVisual';
import { Step } from '../components/ui/Step';
import { CardGridSkeleton } from '../components/ui/Skeleton';

export const LandingPage = () => {
  const gate = useAuthGate();
  const [mailers, setMailers] = useState<Mailer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  // Show three "starter" mailers on the landing page. Picks the first three
  // returned from the API so the strip stays alive even if the catalog
  // changes shape later.
  const featured = (mailers ?? []).slice(0, 3);

  return (
    <>
      {/* HERO */}
      <section className="mx-auto max-w-[1120px] px-5 pb-20 pt-14 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <span className="badge mb-5">Built for the trades</span>
            <h1 className="font-display mt-4 text-[clamp(2.25rem,5vw,3.75rem)] font-bold leading-[1.05] tracking-tight text-foreground">
              {brand.tagline}.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-foreground/80">
              {brand.name} watches the conditions that drive demand for trade work — hail strikes,
              freeze warnings, and more — and emails you the moment one fires in your service area.
              Before your competitors notice.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className="btn">
                Get started
                <ArrowRight size={18} />
              </Link>
              <Link to="/mailers" className="btn-secondary">
                {ui.browseCta}
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Free while we&apos;re in beta. Pause or stop alerts anytime.
            </p>
          </div>
          <div className="hidden items-center justify-center md:flex">
            <RadarVisual />
          </div>
        </div>
      </section>

      {/* SIGNALS STRIP */}
      <section id="mailers" className="mx-auto max-w-[1120px] px-5 pb-20 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[clamp(1.65rem,3vw,2.25rem)] font-bold tracking-tight text-foreground">
              Signals we run today
            </h2>
            <p className="mt-2 max-w-2xl text-foreground/80">
              Pick the ones that match your trade. Configure your service area. We&apos;ll email you
              the moment something fires.
            </p>
          </div>
          <Link
            to="/mailers"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            See the full catalog
            <ArrowRight size={14} />
          </Link>
        </div>

        {error ? (
          <p className="text-sm text-destructive">Couldn&apos;t load the catalog: {error}</p>
        ) : mailers === null ? (
          <CardGridSkeleton count={3} />
        ) : featured.length === 0 ? (
          <p className="text-sm text-muted-foreground">No mailers yet — check back soon.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((m) => (
              <MailerCatalogCard
                key={m.id}
                mailer={m}
                isSubscribed={false}
                onPrimary={() => gate.run(`/subscribe/${m.slug}`)}
              />
            ))}
          </div>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-[1120px] px-5 py-20 sm:px-8">
          <h2 className="font-display mb-12 text-[clamp(1.65rem,3vw,2.25rem)] font-bold tracking-tight text-foreground">
            How it works
          </h2>
          <div className="grid gap-10 md:grid-cols-3">
            <Step
              n={1}
              title="Pick a signal."
              body="Browse the catalog and choose the alerts that match the work you do."
            />
            <Step
              n={2}
              title="Set your area."
              body="Drop in your ZIPs and your thresholds. Takes about a minute."
            />
            <Step
              n={3}
              title="We watch. You get the call."
              body="When something fires nearby, we email you. You start dialing."
            />
          </div>
        </div>
      </section>

      {/* TRUST STRIP */}
      <section className="mx-auto max-w-[1120px] px-5 py-16 sm:px-8">
        <div className="grid gap-6 sm:grid-cols-3">
          <div>
            <h3 className="font-display mb-1 font-semibold text-foreground">
              Built for the truck.
            </h3>
            <p className="text-sm leading-relaxed text-foreground/80">
              Every screen works on a phone. Tap targets sized for a thumb between jobs.
            </p>
          </div>
          <div>
            <h3 className="font-display mb-1 font-semibold text-foreground">
              {trust.cancellationHeading}
            </h3>
            <p className="text-sm leading-relaxed text-foreground/80">{trust.cancellationBody}</p>
          </div>
          <div>
            <h3 className="font-display mb-1 font-semibold text-foreground">
              No setup fee. No contract.
            </h3>
            <p className="text-sm leading-relaxed text-foreground/80">
              Free while we&apos;re in beta. We&apos;ll tell you well before that changes.
            </p>
          </div>
        </div>
      </section>
    </>
  );
};
