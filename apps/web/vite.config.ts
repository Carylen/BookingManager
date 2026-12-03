import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev: API runs in `wrangler dev` on 8787; prod: same Worker serves dist + API
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/media': 'http://127.0.0.1:8787',
    },
  },
});
