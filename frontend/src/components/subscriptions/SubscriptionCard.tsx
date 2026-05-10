import { Mail, MapPin, Pause, Pencil, Play, X } from 'lucide-react';
import { IconTile } from '../ui/IconTile';
import { SignalPill } from '../ui/SignalPill';
import { StatusBadge } from '../ui/StatusBadge';
import { DataField } from '../ui/DataField';
import { presentationFor } from '../../lib/signalPresentation';
import {
  relativeTime,
  summarizeServiceArea,
  summarizeThreshold,
} from '../../lib/subscriptionFormat';
import { actions } from '../../lib/copy';
import type { Subscription } from '../../api/subscriptions';

interface SubscriptionCardProps {
  subscription: Subscription;
  /** Pretty mailer name (we'd normally have it joined; pass it from the page). */
  mailerName: string;
  busy?: boolean;
  onTogglePause: () => void;
  onEdit: () => void;
  onCancel: () => void;
  /** Show the amber "Signal fired" pill if a delivery happened recently. */
  firedRecentlyLabel?: string;
}

/**
 * One subscription, rendered as a card. All copy is derived from the actual
 * Subscription object (status, config, lastEvaluatedAt, lastDeliveredAt) so
 * the page above just hands us the row and the action callbacks.
 */
export const SubscriptionCard = ({
  subscription,
  mailerName,
  busy,
  onTogglePause,
  onEdit,
  onCancel,
  firedRecentlyLabel,
}: SubscriptionCardProps) => {
  const presentation = presentationFor(subscription.signalType);
  const config = subscription.config ?? {};
  const paused = subscription.status === 'paused';

  return (
    <article className="card flex flex-col gap-4">
      <header className="flex items-start gap-3">
        <IconTile Icon={presentation.icon} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold leading-tight text-foreground">
                {mailerName}
              </h3>
              <p className="text-sm capitalize text-muted-foreground">
                For {presentation.audience}
              </p>
            </div>
            <StatusBadge status={subscription.status} />
          </div>
        </div>
      </header>

      {firedRecentlyLabel ? (
        <div>
          <SignalPill when={firedRecentlyLabel} />
        </div>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 text-sm">
        <DataField icon={MapPin} label="Service area" span={2}>
          {summarizeServiceArea(config)}
        </DataField>
        <DataField label="Threshold">
          {summarizeThreshold(subscription.signalType, config)}
        </DataField>
        <DataField label="Last evaluated">
          {relativeTime(subscription.lastEvaluatedAt, paused)}
        </DataField>
        <DataField icon={Mail} label="Last delivered" span={2}>
          {relativeTime(subscription.lastDeliveredAt)}
        </DataField>
      </dl>

      <div className="-mx-1 flex gap-1 border-t border-border pt-3">
        <button
          type="button"
          onClick={onTogglePause}
          disabled={busy || subscription.status === 'canceled'}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          {paused ? (
            <>
              <Play size={14} /> Resume
            </>
          ) : (
            <>
              <Pause size={14} /> Pause
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={busy}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Pencil size={14} /> {actions.edit}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label={actions.stopAriaTemplate(mailerName)}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <X size={14} /> {actions.stop}
        </button>
      </div>
    </article>
  );
};
