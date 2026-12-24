// Serves dist/ on a free local port, for the browser scripts of this folder.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(fileURLToPath(new URL('.', import.meta.url)), '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

export async function serve() {
  const server = createServer((req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html');
    try {
      const body = readFileSync(join(dist, path));
      res.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream');
      // The scripts are named after their content, like on a real host.
      if (path.startsWith('/assets/') || path.startsWith('\\assets')) res.setHeader('cache-control', 'max-age=31536000');
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
