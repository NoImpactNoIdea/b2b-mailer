import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { brand } from './brand';

/**
 * Brand identity is duplicated in three places by design:
 *
 *   1. `src/config/brand.ts`             (canonical, this module's source)
 *   2. `frontend/src/config/brand.ts`    (mirror — separate deployable)
 *   3. `frontend/index.html`             (static <title> + <meta description>)
 *
 * The duplication is intentional (see comments in those files), but the
 * three copies must stay in lockstep. These tests run against the file
 * contents on disk so any drift fails CI immediately.
 */

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const FRONTEND_BRAND_PATH = path.join(REPO_ROOT, 'frontend/src/config/brand.ts');
const FRONTEND_HTML_PATH = path.join(REPO_ROOT, 'frontend/index.html');

const readFile = (p: string) => fs.readFileSync(p, 'utf8');

describe('brand identity', () => {
  it('is set to the canonical product values', () => {
    expect(brand.name).toBe('Revenue Radar');
    expect(brand.shortName).toBe('Revenue Radar');
    expect(brand.tagline).toBe('Know when local customers are most likely to need you');
    expect(brand.description).toMatch(/^Revenue Radar is a signal-driven mailer platform/);
    // Positioning sanity: stay anchored on the trades, not generic
    // "local-services" copy that drifted in earlier revisions.
    expect(brand.description.toLowerCase()).toContain('trades');
    expect(brand.description.toLowerCase()).not.toContain('local-services');
  });

  it('frontend mirror has the same name, shortName, tagline, and description', () => {
    const fe = readFile(FRONTEND_BRAND_PATH);
    expect(fe).toContain(`name: '${brand.name}'`);
    expect(fe).toContain(`shortName: '${brand.shortName}'`);
    expect(fe).toContain(`tagline: '${brand.tagline}'`);
    // Description is long; spot-check a unique opening phrase.
    expect(fe).toContain(brand.description.slice(0, 80));
  });

  it('frontend index.html title and meta description reflect the brand', () => {
    const html = readFile(FRONTEND_HTML_PATH);
    expect(html).toMatch(new RegExp(`<title>${brand.name}\\b`));
    expect(html).toContain(brand.tagline);
    // The meta description is allowed to be shorter than the full prose, but
    // it must at least start with the same opening phrase.
    expect(html).toContain(brand.description.slice(0, 80));
  });
});
