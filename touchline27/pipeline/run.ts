/** Rebuilds everything in assets/ from the pinned sources: `npm run assets`. */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadBase } from './makehuman';
import { packPlayers } from './players';
import { buildTextures } from './textures';

const out = fileURLToPath(new URL('../assets/', import.meta.url));
await mkdir(out, { recursive: true });
const base = await loadBase();
await Promise.all([
  packPlayers(base).then(bytes => writeFile(`${out}players.bin`, bytes)),
  buildTextures(out),
]);
