// Bundles the game into dist/: one page, one script, generated assets and fonts.
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
await rm(`${root}dist`, { recursive: true, force: true });
await mkdir(`${root}dist`, { recursive: true });
// Real starters, if `npm run names` was given team sheets.
const names = existsSync(`${root}names.local.json`) ? await readFile(`${root}names.local.json`, 'utf8') : 'null';
await build({
  entryPoints: [`${root}src/main.ts`],
  // Whatever is imported later, such as the physics, becomes a file of its own.
  define: { __NAMES__: names },
  outdir: `${root}dist`, chunkNames: '[name]', splitting: true,
  bundle: true, format: 'esm', target: 'chrome100', minify: true, legalComments: 'none', logLevel: 'warning',
});
await cp(`${root}index.html`, `${root}dist/index.html`);
if (existsSync(`${root}assets`)) await cp(`${root}assets`, `${root}dist/assets`, { recursive: true });
await cp(`${root}node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2`, `${root}dist/assets/barlow-700.woff2`);
await cp(`${root}node_modules/@fontsource/barlow/files/barlow-latin-500-normal.woff2`, `${root}dist/assets/barlow-500.woff2`);
// The flags of the teams in the game, by the code on the scoreboard.
await mkdir(`${root}dist/assets/flags`, { recursive: true });
for (const [code, file] of Object.entries({ RSA: 'za', NZL: 'nz' })) await sharp(`${root}node_modules/flag-icons/flags/4x3/${file}.svg`, { density: 300 }).resize(112, 84).webp({ lossless: true }).toFile(`${root}dist/assets/flags/${code}.webp`);

// The licences of three.js and Barlow say that their text must travel with every copy.
const text = path => readFile(root + path, 'utf8');
const credits = (await text('CREDITS.md')).replace(/^# .*\n+/, '').replaceAll('**', '');
await writeFile(`${root}dist/credits.txt`, [credits,
  'THREE.JS\n\n' + await text('node_modules/three/LICENSE'), 'BARLOW\n\n' + await text('node_modules/@fontsource/barlow/LICENSE'),
  'FLAG-ICONS\n\n' + await text('node_modules/flag-icons/LICENSE'),
  'RAPIER\n\n' + await text('node_modules/@dimforge/rapier3d-compat/LICENSE')].join('\n\n'));
