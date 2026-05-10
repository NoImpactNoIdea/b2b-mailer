import type { LucideIcon } from 'lucide-react';

interface IconTileProps {
  Icon: LucideIcon;
  size?: 'md' | 'lg';
}

/**
 * Square icon tile used in mailer cards, subscription cards, and configure
 * page headers. Pass any lucide icon as `Icon`.
 */
export const IconTile = ({ Icon, size = 'md' }: IconTileProps) => {
  const isLg = size === 'lg';
  return (
    <span
      className={
        'flex shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-primary ' +
        (isLg ? 'h-12 w-12' : 'h-10 w-10')
      }
      aria-hidden="true"
    >
      <Icon size={isLg ? 24 : 20} strokeWidth={2} />
    </span>
  );
};
