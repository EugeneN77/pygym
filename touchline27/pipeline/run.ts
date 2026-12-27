/** Rebuilds everything in assets/ from the pinned sources: `npm run assets`. */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadBase } from './makehuman';
import { packClips } from './loops';
import { packPlayers } from './players';
import { loadPlayers } from '../src/anim/playerPack';
import { buildFace, buildTextures } from './textures';

/** Motion is fitted to this build (eight/centre); the animator rescales it for the others. */
const MOTION_BUILD = 3;

const out = fileURLToPath(new URL('../assets/', import.meta.url));
await mkdir(out, { recursive: true });
const base = await loadBase();
await Promise.all([
  packPlayers(base).then(async ({ bytes, bind }) => {
    await writeFile(`${out}players.bin`, bytes);
    await buildFace(loadPlayers(Uint8Array.from(bytes).buffer).levels[0], out);
    await writeFile(`${out}clips.bin`, await packClips({ bind: bind[MOTION_BUILD] }));
  }),
  buildTextures(out),
]);
