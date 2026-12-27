import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 用相對路徑，部署在 https://<user>.github.io/Computer-Graphics/ 或本機都能開
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 },
});
