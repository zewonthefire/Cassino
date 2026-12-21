import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works from any static host or sub-path (GitHub Pages, a file share, etc.).
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
});
