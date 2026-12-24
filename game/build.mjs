// Bundles src/main.js and copies static files into dist/. `--serve` also hosts dist/ on :8080.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/assets', { recursive: true });
await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'es2020', minify: !process.argv.includes('--dev'), outfile: 'dist/game.js', legalComments: 'none' });
cpSync('assets', 'dist/assets', { recursive: true });
cpSync('static', 'dist', { recursive: true });

if (process.argv.includes('--serve')) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  const port = +process.env.PORT || 8080;
  createServer((q, r) => {
    const f = join('dist', normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
    try { const b = readFileSync(f); r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
  }).listen(port, () => console.log('http://localhost:' + port));
}
