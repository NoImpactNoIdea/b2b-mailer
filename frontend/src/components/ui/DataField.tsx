import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface DataFieldProps {
  icon?: LucideIcon;
  label: string;
  children: ReactNode;
  /** When true, the field spans both columns of a 2-column data grid. */
  span?: 1 | 2;
}

/**
 * dt/dd pair used inside subscription cards and email previews. Cuts the
 * repetitive markup for "small uppercase label / regular value".
 */
export const DataField = ({ icon: Icon, label, children, span = 1 }: DataFieldProps) => (
  <div className={span === 2 ? 'col-span-2' : undefined}>
    <dt className="mb-0.5 flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
      {Icon ? <Icon size={11} aria-hidden="true" /> : null}
      {label}
    </dt>
    <dd className="text-foreground">{children}</dd>
  </div>
);
