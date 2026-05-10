import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  body: ReactNode;
  actions?: ReactNode;
}

/**
 * Card-shaped empty state. Used for the empty dashboard, empty catalog
 * filters, and "you have no subscriptions yet" copy on the account page.
 */
export const EmptyState = ({ icon: Icon, title, body, actions }: EmptyStateProps) => (
  <div className="card flex flex-col items-center px-6 py-12 text-center">
    {Icon ? (
      <span
        aria-hidden="true"
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-border bg-muted text-primary"
      >
        <Icon size={28} strokeWidth={1.75} />
      </span>
    ) : null}
    <h2 className="font-display mb-2 text-2xl font-bold tracking-tight text-foreground">{title}</h2>
    <p className="max-w-xl text-foreground/80">{body}</p>
    {actions ? <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div> : null}
  </div>
);
