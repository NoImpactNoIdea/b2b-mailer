import { useEffect, useState } from 'react';
import { Loader2, Send, Trash2, Upload } from 'lucide-react';

import { adminApi, type AIBudgetSnapshot, type MailerDraft } from '../../api/admin';
import { ApiError } from '../../api/client';

/**
 * Admin chat-style designer for new mailers.
 *
 * Architecture intentionally keeps "AI authored" and "in production"
 * separate. The agent's output goes into the `MailerDraft` collection;
 * an admin reviews each draft and explicitly clicks "Promote" before
 * it becomes a live `Mailer`.
 *
 * The chat panel is a single-shot prompt -> draft transition. We don't
 * expose a multi-turn user chat in v1: the agent already runs its own
 * tool-using loop server-side. If future iterations need multi-turn
 * admin clarification, this file is where the message-list UI lands.
 */

const formatNumber = (n: number) => new Intl.NumberFormat('en-US').format(n);

export const MailerDesignerPage = () => {
  const [prompt, setPrompt] = useState('');
  const [verticalHint, setVerticalHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<MailerDraft[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [budget, setBudget] = useState<AIBudgetSnapshot | null>(null);

  const refreshDrafts = async () => {
    try {
      const res = await adminApi.listDrafts();
      setDrafts(res.drafts);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
    } finally {
      setDraftsLoading(false);
    }
  };

  const refreshBudget = async () => {
    try {
      setBudget(await adminApi.getAiBudget());
    } catch {
      // Non-fatal; budget panel just won't render.
    }
  };

  useEffect(() => {
    void refreshDrafts();
    void refreshBudget();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 10) {
      setError('Describe the mailer in at least one short sentence.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.designDraft({
        prompt: prompt.trim(),
        ...(verticalHint.trim() ? { verticalHint: verticalHint.trim() } : {}),
      });
      setPrompt('');
      setVerticalHint('');
      await Promise.all([refreshDrafts(), refreshBudget()]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Could not design draft. Try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePromote = async (id: string) => {
    setError(null);
    try {
      await adminApi.promoteDraft(id);
      await refreshDrafts();
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
    }
  };

  const handleDiscard = async (id: string) => {
    setError(null);
    try {
      await adminApi.discardDraft(id);
      await refreshDrafts();
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
    }
  };

  const activeDrafts = drafts.filter((d) => d.status === 'draft');
  const finalizedDrafts = drafts.filter((d) => d.status !== 'draft');

  return (
    <div className="mx-auto grid max-w-[1280px] gap-6 px-5 pb-12 pt-10 sm:px-8 lg:grid-cols-[420px,1fr]">
      <div className="flex flex-col gap-4">
        <header>
          <h1 className="font-display text-[clamp(1.5rem,3vw,2rem)] font-bold tracking-tight text-foreground">
            Mailer Designer
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe a new mailer in plain language. The AI agent picks a signal type, drafts the
            catalog copy, and proposes a cadence. Drafts are <strong>not</strong> live until you
            promote them.
          </p>
        </header>

        {budget ? (
          <div className="card flex items-center justify-between text-xs">
            <span className="text-muted-foreground">AI budget today ({budget.day})</span>
            <span className="font-mono font-medium">
              {formatNumber(budget.tokensUsed)} / {formatNumber(budget.capacity)}
            </span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="card flex flex-col gap-3">
          <label htmlFor="designer-prompt" className="label">
            What should the mailer do?
          </label>
          <textarea
            id="designer-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={6}
            maxLength={4000}
            placeholder="When local 5K races are scheduled within 30 days, alert portable-toilet rental companies."
            className="input"
            disabled={busy}
          />
          <label htmlFor="designer-vertical" className="label">
            Vertical hint (optional)
          </label>
          <input
            id="designer-vertical"
            type="text"
            value={verticalHint}
            onChange={(e) => setVerticalHint(e.target.value)}
            maxLength={120}
            placeholder="e.g. portable sanitation"
            className="input"
            disabled={busy}
          />
          <button
            type="submit"
            disabled={busy}
            className="btn-action mt-1 self-start px-4 py-2 text-sm"
          >
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                Designing…
              </>
            ) : (
              <>
                <Send size={15} aria-hidden="true" />
                Design draft
              </>
            )}
          </button>
        </form>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <section className="flex flex-col gap-6">
        <header>
          <h2 className="font-display text-xl font-semibold text-foreground">
            Drafts awaiting review
          </h2>
        </header>
        {draftsLoading ? (
          <p className="text-sm text-muted-foreground">Loading drafts…</p>
        ) : activeDrafts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active drafts.</p>
        ) : (
          <div className="grid gap-4">
            {activeDrafts.map((d) => (
              <DraftCard
                key={d.id}
                draft={d}
                onPromote={() => handlePromote(d.id)}
                onDiscard={() => handleDiscard(d.id)}
              />
            ))}
          </div>
        )}

        {finalizedDrafts.length > 0 ? (
          <details className="card">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
              Finalized drafts ({finalizedDrafts.length})
            </summary>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              {finalizedDrafts.map((d) => (
                <li key={d.id}>
                  <span className="font-mono">{d.slug}</span> — <span>{d.status}</span>
                  {d.promotedMailerId ? <span> (mailer {d.promotedMailerId})</span> : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </div>
  );
};

interface DraftCardProps {
  draft: MailerDraft;
  onPromote: () => void;
  onDiscard: () => void;
}

const DraftCard = ({ draft, onPromote, onDiscard }: DraftCardProps) => (
  <article className="card flex flex-col gap-3">
    <header className="flex items-start justify-between gap-3">
      <div>
        <h3 className="font-display text-lg font-semibold text-foreground">{draft.name}</h3>
        <p className="mt-0.5 text-xs font-mono text-muted-foreground">{draft.slug}</p>
      </div>
      <span className="badge">{draft.signalType}</span>
    </header>
    <p className="text-sm leading-relaxed text-foreground/80">{draft.description}</p>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <dt>Vertical</dt>
      <dd className="font-medium text-foreground">{draft.vertical}</dd>
      <dt>Cadence</dt>
      <dd className="font-medium text-foreground">{draft.cadenceMinutes} min</dd>
      {draft.configSchemaJSON ? (
        <>
          <dt>Config</dt>
          <dd className="font-medium text-foreground">JSON Schema attached</dd>
        </>
      ) : null}
    </dl>
    {draft.transcript.length > 0 ? (
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">
          Agent transcript ({draft.transcript.length} tool calls)
        </summary>
        <ol className="mt-2 space-y-1 font-mono text-[11px] leading-snug text-muted-foreground">
          {draft.transcript.map((t, i) => (
            <li key={i}>
              <span className="text-foreground">{t.name}</span>
              {t.durationMs ? ` (${t.durationMs}ms)` : ''}
            </li>
          ))}
        </ol>
      </details>
    ) : null}
    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
      <button type="button" onClick={onPromote} className="btn-action px-3 py-2 text-sm">
        <Upload size={14} aria-hidden="true" />
        Promote to mailer
      </button>
      <button type="button" onClick={onDiscard} className="btn-secondary px-3 py-2 text-sm">
        <Trash2 size={14} aria-hidden="true" />
        Discard
      </button>
    </div>
  </article>
);
