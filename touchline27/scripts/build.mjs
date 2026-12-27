// Bundles the game into dist/: one page, one script, generated assets and fonts.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
await rm(`${root}dist`, { recursive: true, force: true });
await mkdir(`${root}dist`, { recursive: true });
await build({
  entryPoints: [`${root}src/main.ts`],
  outfile: `${root}dist/main.js`,
  bundle: true, format: 'esm', target: 'chrome100', minify: true, legalComments: 'none', logLevel: 'warning',
});
await cp(`${root}index.html`, `${root}dist/index.html`);
if (existsSync(`${root}assets`)) await cp(`${root}assets`, `${root}dist/assets`, { recursive: true });
await cp(`${root}node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2`, `${root}dist/assets/barlow-700.woff2`);
await cp(`${root}node_modules/@fontsource/barlow/files/barlow-latin-500-normal.woff2`, `${root}dist/assets/barlow-500.woff2`);
