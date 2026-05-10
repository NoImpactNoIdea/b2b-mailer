/**
 * Frontend mirror of the backend brand config.
 *
 * Source of truth: `src/config/brand.ts` (in the repo root). The frontend
 * deploys separately and can't import from outside `frontend/src/`, so the
 * values are duplicated here. Keep them identical to the backend.
 *
 * Why a static mirror instead of a runtime API call: brand identity is what
 * the page renders BEFORE any API request resolves (top bar, hero, page
 * title, SEO meta). Loading it asynchronously would cause the brand to
 * flicker in. A static value at build time is the right tool.
 *
 * If we ever need per-deployment overrides (e.g. white-label), expose
 * `VITE_APP_NAME` etc. and read from `import.meta.env` here.
 */

export interface BrandConfig {
  name: string;
  shortName: string;
  tagline: string;
  description: string;
}

export const brand: BrandConfig = {
  name: 'Revenue Radar',
  shortName: 'Revenue Radar',
  tagline: 'Know when local customers are most likely to need you',
  description:
    'Revenue Radar is a signal-driven mailer platform for the trades. Roofers, plumbers, HVAC, electricians, landscapers, and other trade businesses tell us their service area; we watch the conditions that drive demand — hail strikes for roofers, freeze warnings for plumbers, and more — and email the moment something fires nearby.',
};
