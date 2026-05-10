import type { CSSProperties } from 'react';

interface SkeletonProps {
  /** Tailwind classes for sizing/shape (e.g. 'h-4 w-32 rounded-md'). */
  className?: string;
  /** Aria label when this skeleton is the only loading indicator. */
  ariaLabel?: string;
  style?: CSSProperties;
}

/**
 * Subtle pulsing placeholder. Used on first paint while live data loads.
 *
 * Color: `--muted` so it sits quietly under headings and inside cards
 * across every theme. Animation is `animate-pulse` from Tailwind, which
 * automatically defers under `prefers-reduced-motion`.
 */
export const Skeleton = ({ className = '', ariaLabel, style }: SkeletonProps) => (
  <span
    role={ariaLabel ? 'status' : 'presentation'}
    aria-label={ariaLabel}
    aria-hidden={ariaLabel ? undefined : true}
    className={`block animate-pulse bg-muted ${className}`}
    style={style}
  />
);

/**
 * Catalog/dashboard mailer-card skeleton. Mirrors the silhouette of a
 * real `MailerCatalogCard` (icon tile, title, subhead, paragraph, CTA
 * row) so the layout doesn't reflow when data arrives.
 */
export const MailerCardSkeleton = () => (
  <article className="card flex flex-col gap-4" aria-hidden="true">
    <div className="flex items-start gap-3">
      <Skeleton className="h-12 w-12 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3 rounded-md" />
        <Skeleton className="h-3 w-1/3 rounded-md" />
      </div>
    </div>
    <div className="space-y-2">
      <Skeleton className="h-3 w-full rounded-md" />
      <Skeleton className="h-3 w-5/6 rounded-md" />
      <Skeleton className="h-3 w-3/4 rounded-md" />
    </div>
    <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
      <Skeleton className="h-5 w-24 rounded-full" />
      <Skeleton className="h-9 w-28 rounded-md" />
    </div>
  </article>
);

/**
 * Dashboard subscription-card skeleton. Mirrors the live SubscriptionCard
 * layout (header, data grid, button row).
 */
export const SubscriptionCardSkeleton = () => (
  <article className="card flex flex-col gap-4" aria-hidden="true">
    <div className="flex items-start gap-3">
      <Skeleton className="h-12 w-12 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3 rounded-md" />
        <Skeleton className="h-3 w-1/3 rounded-md" />
      </div>
      <Skeleton className="h-5 w-16 rounded-full" />
    </div>
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3">
      <Skeleton className="col-span-2 h-3 w-full rounded-md" />
      <Skeleton className="h-3 w-3/4 rounded-md" />
      <Skeleton className="h-3 w-3/4 rounded-md" />
    </div>
    <div className="flex gap-1 border-t border-border pt-3">
      <Skeleton className="h-10 flex-1 rounded-md" />
      <Skeleton className="h-10 flex-1 rounded-md" />
      <Skeleton className="h-10 flex-1 rounded-md" />
    </div>
  </article>
);

/**
 * Grid of N catalog-card skeletons; convenient for full-page loading.
 */
export const CardGridSkeleton = ({ count = 3 }: { count?: number }) => (
  <div
    className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
    role="status"
    aria-label="Loading content"
  >
    {Array.from({ length: count }).map((_, i) => (
      <MailerCardSkeleton key={i} />
    ))}
  </div>
);
