import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../api/client';
import { mailersApi, type Mailer } from '../api/mailers';
import { subscriptionsApi, type Subscription } from '../api/subscriptions';
import { IconTile } from '../components/ui/IconTile';
import { Skeleton } from '../components/ui/Skeleton';
import { presentationFor } from '../lib/signalPresentation';
import {
  SubscriptionConfigForm,
  type ConfigShape,
  type SubscriptionConfigFormState,
} from '../components/subscriptions/SubscriptionConfigForm';
import { EmailPreview } from '../components/subscriptions/EmailPreview';
import { actions, done as doneCopy, ui } from '../lib/copy';

/**
 * Configure / Subscribe page.
 *
 * Hits the same endpoint for create and update — `subscribeUser` on the
 * backend is idempotent on (userId, mailerId), so submitting an existing
 * subscription updates its config and reactivates it.
 *
 * Layout:
 *   - left column: configuration form
 *   - right column (lg+): live email preview
 *   - mobile: form on top, preview right beneath
 */
export const SubscribePage = () => {
  const { mailerId } = useParams<{ mailerId: string }>();
  const slug = mailerId ?? '';
  const { user } = useAuth();
  const navigate = useNavigate();

  const [mailer, setMailer] = useState<Mailer | null>(null);
  const [existing, setExisting] = useState<Subscription | null>(null);
  const [previewState, setPreviewState] = useState<SubscriptionConfigFormState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void (async () => {
      try {
        const [mRes, sRes] = await Promise.all([
          mailersApi.get(slug),
          subscriptionsApi
            .list()
            .catch(() => ({ subscriptions: [] as Subscription[], count: 0, nextCursor: null })),
        ]);
        if (cancelled) return;
        setMailer(mRes.mailer);
        const match = sRes.subscriptions.find(
          (s) => s.mailerSlug === slug && s.status !== 'canceled',
        );
        setExisting(match ?? null);
      } catch (err) {
        if (cancelled) return;
        setLoadError(
          err instanceof ApiError && err.status === 404
            ? 'Mailer not found.'
            : err instanceof Error
              ? err.message
              : 'Could not load',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const onConfirm = async (config: ConfigShape) => {
    if (!mailer) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await subscriptionsApi.create(mailer.slug, config);
      setDone(true);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Could not save subscription');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg px-5 py-12 text-center sm:px-8">
        <h1 className="font-display mb-2 text-2xl font-bold text-foreground">{loadError}</h1>
        <Link to="/mailers" className="btn">
          Back to {ui.navSignals.toLowerCase()}
        </Link>
      </div>
    );
  }

  if (!mailer) {
    return (
      <div
        className="mx-auto max-w-[1120px] px-5 pb-12 pt-10 sm:px-8"
        role="status"
        aria-label="Loading signal configuration"
      >
        <Skeleton className="mb-6 h-4 w-24 rounded-md" />
        <header className="mb-8 flex flex-wrap items-start gap-4">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-7 w-2/3 rounded-md" />
            <Skeleton className="h-4 w-3/4 rounded-md" />
          </div>
        </header>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="card flex flex-col gap-4">
            <Skeleton className="h-4 w-1/4 rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-4 w-1/3 rounded-md" />
            <Skeleton className="h-10 w-1/2 rounded-md" />
            <Skeleton className="h-10 w-32 rounded-md" />
          </div>
          <div className="card hidden flex-col gap-3 bg-muted/40 lg:flex">
            <Skeleton className="h-5 w-1/2 rounded-md" />
            <Skeleton className="h-3 w-full rounded-md" />
            <Skeleton className="h-3 w-5/6 rounded-md" />
            <Skeleton className="h-3 w-2/3 rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  const presentation = presentationFor(mailer.signalType);
  const isEdit = existing !== null;

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-5 pb-12 pt-10 sm:px-8">
        <div className="card flex flex-col items-start gap-4">
          <span
            aria-hidden="true"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-secondary/15 text-secondary"
          >
            <CheckCircle2 size={26} strokeWidth={2.25} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {isEdit ? doneCopy.updatedTitle : doneCopy.createdTitle}
            </h1>
            <p className="mt-2 text-foreground/85">
              {isEdit ? doneCopy.updatedBody(mailer.name) : doneCopy.createdBody(mailer.name)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link to="/dashboard" className="btn">
              Go to your radar
              <ArrowRight size={16} />
            </Link>
            <Link to="/mailers" className="btn-secondary">
              {ui.browseMoreCta}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-16 pt-10 sm:px-8">
      <Link
        to="/mailers"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} /> {ui.backToCatalog}
      </Link>

      <header className="mb-8 flex flex-wrap items-start gap-4">
        <IconTile Icon={presentation.icon} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[clamp(1.65rem,3vw,2.25rem)] font-bold tracking-tight text-foreground">
            {isEdit ? `Edit · ${mailer.name}` : mailer.name}
          </h1>
          <p className="mt-1 max-w-2xl text-foreground/80">{mailer.description}</p>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-6">
          <SubscriptionConfigForm
            signalType={mailer.signalType}
            initialConfig={existing?.config ?? null}
            submitting={submitting}
            submitLabel={isEdit ? actions.saveChanges : actions.turnOn}
            onSubmit={(c) => void onConfirm(c)}
            onCancel={() => navigate(isEdit ? '/dashboard' : '/mailers')}
            onStateChange={setPreviewState}
          />
          {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
        </section>

        <aside className="lg:sticky lg:top-8 lg:self-start">
          {previewState ? (
            <EmailPreview
              mailer={mailer}
              state={previewState}
              toEmail={user?.email ?? 'you@example.com'}
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
};
