import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// For `npm run dev`, start a studio server first and point VF_SERVER at it.
const target = process.env.VF_SERVER ?? 'http://127.0.0.1:4300';
const proxy = { target, changeOrigin: true, headers: { origin: target } };

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000 },
  server: { proxy: { '/api': proxy, '/preview': proxy, '/events': { ...proxy, ws: true } } },
});
