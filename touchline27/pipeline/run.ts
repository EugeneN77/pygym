/** Rebuilds everything in assets/ from the pinned sources: `npm run assets`. */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadBase } from './makehuman';
import { buildMotion } from './motion';
import { packPlayers } from './players';
import { loadPlayers } from '../src/anim/playerPack';
import { buildSpectators } from './spectators';
import { buildFace, buildTextures } from './textures';

const out = fileURLToPath(new URL('../assets/', import.meta.url));
await mkdir(out, { recursive: true });
const base = await loadBase();
const [players] = await Promise.all([
  packPlayers(base).then(async ({ bytes }) => {
    await writeFile(`${out}players.bin`, bytes);
    const players = loadPlayers(Uint8Array.from(bytes).buffer);
    await buildFace(players.levels[0], out);
    await buildMotion(players);
    return players;
  }),
  buildTextures(out),
]);
await buildSpectators(players, out);
