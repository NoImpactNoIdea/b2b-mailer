import { Radar } from 'lucide-react';
import { brand } from '../../config/brand';

interface BrandmarkProps {
  /** Hide the wordmark (icon only). Used inside very tight UI. */
  iconOnly?: boolean;
}

/**
 * The Revenue Radar logo lockup: navy radar tile + brand short name.
 *
 * It's a presentational pure component — wrap it in a `<Link>` or `<button>`
 * if you need it to navigate. That keeps the lockup reusable in the top bar,
 * the auth screens, the footer, and the 404.
 */
export const Brandmark = ({ iconOnly = false }: BrandmarkProps) => (
  <span className="inline-flex items-center gap-2.5">
    <span
      className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"
      aria-hidden="true"
    >
      <Radar size={18} strokeWidth={2.25} />
    </span>
    {iconOnly ? null : (
      <span className="font-display text-[1.05rem] font-bold text-foreground">
        {brand.shortName}
      </span>
    )}
  </span>
);
