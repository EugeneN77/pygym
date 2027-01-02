// Downloads the free (CC0) Mint models used by the table and shrinks them for the web.
// To swap a model: change its slug here, or drop your own GLB at public/models/<slot>.glb.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
// slot: [Mint slug, kept share of triangles, texture size]
const MODELS = {
  saucer: ['low-poly-ufo', 0.3, 512],
  planetA: ['lava-planet', 0.15, 512],
  planetB: ['frozen-ice-planet', 0.15, 512],
  planetC: ['desert-planet', 0.15, 512],
  saturn: ['planet-saturn', 0.25, 512],
  rocket: ['low-poly-rocket', 0.3, 512],
  ship: ['low-poly-spaceship', 0.35, 512],
  fuelPump: ['sci-fi-fuel-pump-station', 0.35, 512],
  astronaut: ['cartoon-astronaut-character', 0.35, 512],
  alien: ['chibi-alien', 0.35, 512],
  station: ['rotating-ring-space-station', 0.4, 512],
  dish: ['radio-telescope-dish', 0.35, 512],
  satellite: ['low-poly-satellite', 0.3, 512],
  crystal: ['alien-planet-crystal-rock', 0.3, 512],
  asteroid: ['rocky-space-asteroid', 0.15, 512],
  spring: ['compression-spring', 0.6, 256],
  knob: ['star-knob', 0.6, 256],
};
const out = new URL('../public/models/', import.meta.url).pathname;
const cache = new URL('../.cache/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
await mkdir(cache, { recursive: true });
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const rows = await Promise.all(Object.entries(MODELS).map(async ([slot, [slug, ratio, tex]]) => {
  const raw = `${cache}${slug}.glb`;
  if (!(await stat(raw).catch(() => null))) {
    await run('curl', ['-fsSL', '-m', '60', '--retry', '2', '-o', raw, `https://mint.gg/free-3d-models/download/${slug}.glb`]);
  }
  const doc = await io.readBinary(new Uint8Array(await readFile(raw)));
  await doc.transform(
    dedup(), weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 80 }),
    prune(), quantize(),
  );
  const bytes = await io.writeBinary(doc);
  await writeFile(`${out}${slot}.glb`, bytes);
  return [slot, slug, Math.round(bytes.length / 1024)];
}));
await writeFile(`${out}CREDITS.md`, `# Models\n\nAll from Mint's free 3D library, CC0. Simplified and compressed by \`scripts/fetch-models.mjs\`.\n\n| Slot | Source |\n|---|---|\n${rows.map(([s, g]) => `| ${s} | https://mint.gg/free-3d-models/${g} |`).join('\n')}\n`);
for (const r of rows) console.log(r.join('  '), 'KB');
