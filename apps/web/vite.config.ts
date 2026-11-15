import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // The single .env file lives in the repo root. Nothing from it is exposed to the client (no VITE_ variables are used).
  const env = loadEnv(mode, '../../', '');
  const api = `http://127.0.0.1:${env.PORT ?? '3000'}`;
  const tunnelHost = env.PUBLIC_URL ? new URL(env.PUBLIC_URL).hostname : null;
  return {
    // The domain gives this product two paths: the web app under /web/ and the API under /api.
    // Must equal WEB_BASE_PATH in apps/server/src/config.ts.
    base: '/web/',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: { '/api': api },
      // lets a temporary HTTPS tunnel (PUBLIC_URL=https://xyz.trycloudflare.com) reach the dev server
      allowedHosts: tunnelHost ? [tunnelHost] : [],
    },
    build: { outDir: 'dist', target: 'es2022', sourcemap: false },
  };
});
