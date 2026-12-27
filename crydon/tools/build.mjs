// Bundles src/ and three.js into one self-contained crydon.html that opens from disk.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), serve = process.argv.includes('--serve');
const face = (family, pkg, file, weight) => `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(join(root, 'node_modules/@fontsource', pkg, 'files', file)).toString('base64')}) format("woff2")}`;
export async function bundle() {
  const r = await build({ entryPoints: [join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), fonts = face('Pirata One', 'pirata-one', 'pirata-one-latin-400-normal.woff2', 400) + face('Cormorant SC', 'cormorant-sc', 'cormorant-sc-latin-500-normal.woff2', '400 600');
  const html = readFileSync(join(root, 'src/index.html'), 'utf8').replace('/*FONTS*/', () => fonts).replace('/*BUNDLE*/', () => js); writeFileSync(join(root, 'crydon.html'), html); return html;
}
const html = await bundle(); console.log(`crydon.html  ${(html.length / 1024).toFixed(0)} KB`);
if (serve) createServer(async (req, res) => { try { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(await bundle()); } catch (e) { res.statusCode = 500; res.end(`<pre>${e.message}</pre>`); } }).listen(5173, () => console.log('http://localhost:5173  (rebuilds on every reload)'));
