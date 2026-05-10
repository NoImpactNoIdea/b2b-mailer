import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';

import { TextField } from '../components/ui/TextField';
import { MailerCatalogCard } from '../components/mailers/MailerCatalogCard';
import { CardGridSkeleton } from '../components/ui/Skeleton';
import { useAuthGate } from '../auth/useAuthGate';
import {
  recommendationsApi,
  type RecommendResponse,
  type RecommendedMailer,
} from '../api/recommendations';
import { ApiError } from '../api/client';

/**
 * Trade chips below the "Your trade" input — one tap fills the field
 * with a common trade label so users don't have to think about the
 * exact word for our agent. Order is the same order we ship signals.
 */
const TRADE_SUGGESTIONS = ['Roofer', 'Plumber', 'HVAC', 'Electrician', 'Landscaper'] as const;

/**
 * Public top-of-funnel agent page.
 *
 * Visitor describes their trade and (optionally) ZIPs / free-text
 * context. The backend runs a tool-using LLM agent against the live
 * mailer catalog and returns ranked picks with a "why" per pick.
 *
 * The page is fully usable when AI is unavailable: the backend falls
 * back to a static catalog snapshot and we render it identically with
 * a small "popular mailers" hint instead of the AI badge.
 */

const parseZips = (raw: string): string[] => {
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^\d{5}$/.test(s))
    .slice(0, 50);
};

export const DiscoverPage = () => {
  const gate = useAuthGate();

  const [trade, setTrade] = useState('');
  const [zipsRaw, setZipsRaw] = useState('');
  const [freeText, setFreeText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<RecommendResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const zips = parseZips(zipsRaw);
      const result = await recommendationsApi.recommend({
        ...(trade.trim() ? { trade: trade.trim() } : {}),
        ...(zips.length > 0 ? { zips } : {}),
        ...(freeText.trim() ? { freeText: freeText.trim() } : {}),
      });
      setResponse(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong. Try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCardPrimary = (rec: RecommendedMailer) => {
    gate.run(`/subscribe/${rec.mailer.slug}`);
  };

  const showResults = response !== null;

  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-12 pt-10 sm:px-8">
      <header className="mb-6 max-w-2xl">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground/80">
          <Sparkles size={13} aria-hidden="true" />
          AI mailer picker
        </span>
        <h1 className="mt-3 font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-bold tracking-tight text-foreground">
          Find the right signals for your trade.
        </h1>
        <p className="mt-2 text-foreground/80">
          Tell us what you do and where you work. We&apos;ll match you to the mailers most likely to
          drive demand for your business.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="card mb-8 grid gap-4 sm:grid-cols-2"
        aria-busy={busy}
      >
        <div>
          <TextField
            id="discover-trade"
            label="Your trade"
            value={trade}
            onChange={(e) => setTrade(e.target.value)}
            placeholder="e.g. roofer, plumber, HVAC, electrician, landscaper"
            autoComplete="organization-title"
          />
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Common trades">
            {TRADE_SUGGESTIONS.map((suggestion) => {
              const active = trade.trim().toLowerCase() === suggestion.toLowerCase();
              return (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setTrade(suggestion)}
                  aria-pressed={active}
                  className={
                    'inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background ' +
                    (active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-surface text-foreground hover:bg-muted')
                  }
                >
                  {suggestion}
                </button>
              );
            })}
          </div>
        </div>
        <TextField
          id="discover-zips"
          label="Service-area ZIPs (optional)"
          value={zipsRaw}
          onChange={(e) => setZipsRaw(e.target.value)}
          placeholder="30309, 30308, 30306"
          inputMode="numeric"
          helpText="Comma- or space-separated US ZIPs."
        />
        <div className="sm:col-span-2">
          <label htmlFor="discover-notes" className="label">
            Anything else? (optional)
          </label>
          <textarea
            id="discover-notes"
            value={freeText}
            onChange={(e) => setFreeText(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="e.g. We chase storm-damage roof work and skip residential repairs."
            className="input"
          />
        </div>
        <div className="flex items-center justify-end sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-action px-5 py-2.5 text-sm">
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                Picking…
              </>
            ) : (
              <>
                <Sparkles size={15} aria-hidden="true" />
                Recommend mailers
              </>
            )}
          </button>
        </div>
      </form>

      {error ? (
        <p className="text-sm text-destructive">Couldn&apos;t pick mailers: {error}</p>
      ) : null}

      {busy && !showResults ? (
        <section aria-live="polite">
          <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            <span>Picking mailers for your trade…</span>
          </div>
          <CardGridSkeleton count={3} />
        </section>
      ) : null}

      {showResults && response ? (
        <section aria-live="polite">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-foreground">
              {response.aiPicked ? 'AI-picked for you' : 'Popular mailers'}
            </h2>
            {response.aiPicked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-foreground/80">
                <Sparkles size={12} aria-hidden="true" />
                AI
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                AI not available right now — showing top picks.
              </span>
            )}
          </div>
          {response.recommendations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No matches yet. Try another trade or add ZIPs.
            </p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {response.recommendations.map((rec) => (
                <div key={rec.mailer.id} className="flex flex-col gap-2">
                  <MailerCatalogCard
                    mailer={rec.mailer}
                    isSubscribed={false}
                    onPrimary={() => handleCardPrimary(rec)}
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground px-1">
                    <span className="font-semibold text-foreground/80">Why: </span>
                    {rec.reason}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
};
