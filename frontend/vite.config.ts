import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Two dev modes:
//   1. Same-origin (recommended for fast local dev): leave VITE_API_URL empty.
//      The browser hits /api on the dev server; Vite proxies to VITE_DEV_PROXY_TARGET.
//   2. Cross-origin (mirrors prod): set VITE_API_URL=http://localhost:4000/api.
//      The browser calls the backend directly; the backend must allow CLIENT_ORIGIN.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiUrl = env.VITE_API_URL ?? '';
  const proxyTarget = env.VITE_DEV_PROXY_TARGET || 'http://localhost:4000';
  const useProxy = apiUrl === '';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: false,
      proxy: useProxy
        ? {
            '/api': {
              target: proxyTarget,
              changeOrigin: false,
              secure: false,
            },
          }
        : undefined,
    },
    preview: {
      port: 4173,
    },
  };
});
