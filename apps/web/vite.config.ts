import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

// Build id shown in the debug export: git commit and build time.
let commit = 'dev';
try {
  commit = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  /* not a git checkout */
}
const BUILD = `${commit} ${new Date().toISOString().slice(0, 16)}Z`;

// base './' so the build works from any static host or sub-path (GitHub Pages, a file share, etc.).
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  define: { __BUILD__: JSON.stringify(BUILD) },
});
