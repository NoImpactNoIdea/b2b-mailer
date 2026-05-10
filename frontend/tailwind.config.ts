import type { Config } from 'tailwindcss';

/**
 * Revenue Radar — Tailwind theme.
 *
 * The `colors` map below has TWO halves:
 *
 * 1. `colors.brand.*` — STATIC brand swatches. These are pinned hex values
 *    and never flip with the theme. Use them only when a fixed brand color
 *    is required (e.g. a brand illustration that must always be navy).
 *
 * 2. Semantic colors (`primary`, `secondary`, `accent`, `background`,
 *    `surface`, `foreground`, `muted`, `border`, `input`, `ring`,
 *    `destructive`) — DYNAMIC. They resolve to `hsl(var(--name) / <alpha>)`
 *    so the same Tailwind class (`bg-primary`, `text-foreground`, etc.)
 *    flips automatically across the three themes. The HSL channel values
 *    live in `src/index.css` under `:root[data-theme='light' | 'dark' | 'plum']`.
 *    Use these everywhere in real UI.
 *
 * Adding a new theme is now a CSS-only change: add a new
 * `:root[data-theme='<name>']` block in `src/index.css` and add the name
 * to `THEMES` in `src/theme/themes.ts`. No tailwind.config.ts change needed.
 */
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ----- Static brand swatches ------------------------------------
        brand: {
          navy: '#12324A',
          green: '#2E7D5B',
          amber: '#F5A524',
          cream: '#F8F5EE',
          charcoal: '#1F2933',
          slate: '#64748B',
          sand: '#F1EFE8',
          'warm-gray': '#E5E1D8',
          red: '#DC2626',
        },

        // ----- Semantic, theme-driven -----------------------------------
        background: 'hsl(var(--background) / <alpha-value>)',
        surface: 'hsl(var(--surface) / <alpha-value>)',
        foreground: 'hsl(var(--foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          foreground: 'hsl(var(--primary-foreground) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary) / <alpha-value>)',
          foreground: 'hsl(var(--secondary-foreground) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          foreground: 'hsl(var(--accent-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted) / <alpha-value>)',
          foreground: 'hsl(var(--muted-foreground) / <alpha-value>)',
        },
        border: 'hsl(var(--border) / <alpha-value>)',
        input: 'hsl(var(--input) / <alpha-value>)',
        ring: 'hsl(var(--ring) / <alpha-value>)',
        destructive: {
          DEFAULT: 'hsl(var(--destructive) / <alpha-value>)',
          foreground: 'hsl(var(--destructive-foreground) / <alpha-value>)',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        // Slightly warmer card shadow tuned for the cream background.
        card: '0 1px 2px 0 rgb(31 41 51 / 0.04), 0 1px 3px 0 rgb(31 41 51 / 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
