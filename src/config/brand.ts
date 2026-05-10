/**
 * Project identity.
 *
 * This file is the single source of truth for what this product is called
 * and what it is. It is deliberately a pure module: no imports, no env
 * lookup, no I/O. It can be imported from anywhere in the backend without
 * bootstrapping concerns.
 *
 * To rebrand, change the values below. Anywhere in the code that asks
 * "what's our name?" or "how do we describe ourselves?" reads from here:
 *
 *   - email design tokens (`src/config/emails/base.ts`)
 *   - structured logger service tag (`src/config/logger.ts`)
 *   - the frontend mirror at `frontend/src/config/brand.ts`
 *     (kept in sync manually — see the comment at the top of that file)
 *
 * Things that intentionally do NOT live here:
 *   - npm package names (technical identifiers; renaming risks tooling fallout)
 *   - the MongoDB database name (live data; rename = data migration)
 *   - the session cookie name (renaming invalidates active sessions)
 */

export interface BrandConfig {
  /** Full, public-facing product name. Used in <title>, emails, hero copy. */
  name: string;
  /** Short form for tight UI (top-bar, breadcrumbs, badges). */
  shortName: string;
  /** One-line value proposition. Used as page subtitles, hero subhead, meta. */
  tagline: string;
  /** Longer prose for SEO meta descriptions, app store listings, READMEs. */
  description: string;
}

export const brand: BrandConfig = {
  name: 'Revenue Radar',
  shortName: 'Revenue Radar',
  tagline: 'Know when local customers are most likely to need you',
  description:
    'Revenue Radar is a signal-driven mailer platform for the trades. Roofers, plumbers, HVAC, electricians, landscapers, and other trade businesses tell us their service area; we watch the conditions that drive demand — hail strikes for roofers, freeze warnings for plumbers, and more — and email the moment something fires nearby.',
};
