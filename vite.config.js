import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev`        -> http://localhost:5173  (desktop, or Quest over USB with `adb reverse`)
// `npm run dev:quest`  -> https://<your-pc-ip>:5173 (Quest over Wi-Fi, accept the certificate warning once)
export default defineConfig(({ mode }) => ({
  base: './', // relative paths, so the site works on GitHub Pages under /<repo-name>/
  plugins: mode === 'quest' ? [basicSsl()] : [],
  build: { chunkSizeWarningLimit: 1500 }, // three.js is big, that's expected
  server: {
    host: true, // also listen on your local network
    port: 5173,
  },
}));
