import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev proxies to `wrangler dev`; in production the same Worker serves dist + API
const apiTarget = process.env.API_PROXY ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': apiTarget,
      '/media': apiTarget,
    },
  },
});
