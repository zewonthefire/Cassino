import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** reseaux.json: the script of each network and its size, so that the page can say how much is loaded (src/jeu/reseau.ts). */
const networks = (): Plugin => ({
  name: 'reseaux',
  apply: 'build',
  writeBundle: {
    order: 'post',
    handler(options, bundle) {
      const files: Record<string, { url: string; bytes: number }> = {};
      for (const [name, x] of Object.entries(bundle)) {
        const file = /neural-(\w+)-[^/]*\.js$/.exec(name)?.[1];
        const bytes = Buffer.byteLength(x.type === 'chunk' ? x.code : x.source);
        // Two scripts bear the name: the weights, and their small description.
        if (file && bytes > (files[file]?.bytes ?? 0)) files[file] = { url: `./${name}`, bytes };
      }
      writeFileSync(join(options.dir!, 'reseaux.json'), JSON.stringify(files));
    },
  },
});

// base './' so the build works from any static host or sub-path, like the first version.
export default defineConfig({
  base: './',
  plugins: [react(), networks()],
  worker: { format: 'es' },
});
