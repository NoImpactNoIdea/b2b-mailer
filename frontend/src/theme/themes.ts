/**
 * Themes registered for Revenue Radar.
 *
 * The actual palette for each theme lives in `src/index.css` under
 * `:root[data-theme='<id>']`. This module is the runtime registry the
 * `ThemeProvider` and `ThemeToggle` use to know which themes exist.
 *
 * To add a new theme:
 *   1. Add a new `:root[data-theme='<id>']` block in `src/index.css`
 *      with values for every CSS variable.
 *   2. Add the new id to `THEMES` and metadata to `THEME_META`.
 *   3. (Optional) Add it to the no-flash script's `valid` array in
 *      `index.html` so the persisted choice is honored before React mounts.
 */

export const THEMES = ['light', 'dark', 'plum'] as const;
export type Theme = (typeof THEMES)[number];

export interface ThemeMeta {
  id: Theme;
  label: string;
  description: string;
}

export const THEME_META: Record<Theme, ThemeMeta> = {
  light: {
    id: 'light',
    label: 'Light',
    description: 'Soft cream and deep navy. The Revenue Radar brand canon.',
  },
  dark: {
    id: 'dark',
    label: 'Dark',
    description: 'Navy-charcoal background with warm-white text. Easy on the eyes after hours.',
  },
  plum: {
    id: 'plum',
    label: 'Plum',
    description: 'Plum primary with the same brand structure. A distinctive alternate mood.',
  },
};

export const DEFAULT_THEME: Theme = 'light';

/** localStorage key. Namespaced so it never collides with another app's choice. */
export const THEME_STORAGE_KEY = 'rr.theme';

export const isTheme = (v: unknown): v is Theme =>
  typeof v === 'string' && (THEMES as readonly string[]).includes(v);
