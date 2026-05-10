import { CloudHail, Radar, Snowflake, type LucideIcon } from 'lucide-react';
import type { SignalType, Vertical } from '../api/mailers';

/**
 * Frontend-only mapping from a backend `SignalType` to its visual identity.
 *
 * The backend deliberately stores no presentation data: a mailer is just
 * `slug + name + description + vertical + signalType + cadenceMinutes`.
 * This file is the one place the UI says "here is the icon, the audience
 * copy, and the human-readable category for each signal."
 *
 * Adding a new signal:
 *   1. Add it to `SIGNAL_DEFINITIONS` on the backend
 *      (`src/services/signals/definitions/index.ts`).
 *   2. Add the literal to the `SignalType` union in `api/mailers.ts`.
 *   3. Add an entry below.
 *   4. Add a threshold formatter in `subscriptionFormat.ts`.
 *   5. Add form fields in `SubscriptionConfigForm.tsx`.
 *   6. Add a preview branch in `EmailPreview.tsx`.
 */

export interface SignalPresentation {
  icon: LucideIcon;
  /** Human-readable category, shown as a pill on cards. */
  category: string;
  /** Short audience phrase, e.g. "roofers", "plumbers and pipe-fitters". */
  audience: string;
}

const map: Record<SignalType, SignalPresentation> = {
  mock: {
    icon: Radar,
    category: 'Demo signal',
    audience: 'developers and demos',
  },
  hail: {
    icon: CloudHail,
    category: 'Weather signal',
    audience: 'roofers',
  },
  freeze: {
    icon: Snowflake,
    category: 'Weather signal',
    audience: 'plumbers',
  },
};

export const presentationFor = (signalType: SignalType): SignalPresentation =>
  map[signalType] ?? map.mock;

/** Pretty label for a vertical (used by the catalog tabs and card subheads). */
export const VERTICAL_PRESENTATION: Record<Vertical, string> = {
  roofing: 'Roofing',
  plumbing: 'Plumbing',
  landscaping: 'Landscaping',
  other: 'Other',
};
