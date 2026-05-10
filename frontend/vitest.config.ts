import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Vitest configuration for the SPA. Kept separate from `vite.config.ts` so
 * dev-server settings (proxy, env loading) don't bleed into the test
 * environment.
 *
 * - `environment: jsdom` so React components mount against a DOM.
 * - `globals: true` so test files don't need to import `describe`/`it`/etc.
 * - `setupFiles` brings in `@testing-library/jest-dom` matchers + cleanup.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: true,
  },
});
