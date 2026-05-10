import { ArrowRight } from 'lucide-react';
import { IconTile } from '../ui/IconTile';
import { presentationFor } from '../../lib/signalPresentation';
import { actions } from '../../lib/copy';
import type { Mailer } from '../../api/mailers';

interface MailerCatalogCardProps {
  mailer: Mailer;
  /** Whether the current user is already getting alerts for this signal. */
  isSubscribed: boolean;
  /**
   * Click handler for the primary action. Distinguished by `isSubscribed`:
   *   - false -> "Get alerts" (green action button)
   *   - true  -> "Edit" (secondary)
   */
  onPrimary: () => void;
}

/**
 * The reusable card shown in the public catalog and on the landing page's
 * "signals we run" strip. Pure presentation: it consumes a real backend
 * `Mailer` and a subscription flag from the page above.
 */
export const MailerCatalogCard = ({ mailer, isSubscribed, onPrimary }: MailerCatalogCardProps) => {
  const presentation = presentationFor(mailer.signalType);
  return (
    <article className="rr-card-lift card flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <IconTile Icon={presentation.icon} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-semibold leading-tight text-foreground">
              {mailer.name}
            </h3>
            {isSubscribed ? (
              <span className="badge-success shrink-0" aria-label="Currently receiving alerts">
                On
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">For {presentation.audience}</p>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-foreground/80">{mailer.description}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
        <span className="badge">{presentation.category}</span>
        {isSubscribed ? (
          <button type="button" onClick={onPrimary} className="btn-secondary px-4 py-2 text-sm">
            {actions.edit}
          </button>
        ) : (
          <button type="button" onClick={onPrimary} className="btn-action px-4 py-2 text-sm">
            {actions.getAlerts}
            <ArrowRight size={15} />
          </button>
        )}
      </div>
    </article>
  );
};
