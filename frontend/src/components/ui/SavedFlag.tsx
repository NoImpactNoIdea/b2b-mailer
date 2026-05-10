import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Small inline confirmation for "saved" / "updated" states next to form
 * submit buttons. Uses the secondary (revenue green) so confirmations
 * read as positive without competing with primary CTAs.
 */
export const SavedFlag = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-secondary">
    <Check size={14} strokeWidth={3} aria-hidden="true" />
    {children}
  </span>
);
