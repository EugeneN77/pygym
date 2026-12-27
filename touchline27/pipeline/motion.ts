/** Rebuilds only the movement files, from the players already in assets/: `npm run motion`. */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadClips } from '../src/anim/clips';
import { loadPlayers, type PlayerPack } from '../src/anim/playerPack';
import { packClips } from './loops';
import { MOTION_BUILD, RigBody } from './moves/body';
import { packMoves } from './moves/pack';

const out = fileURLToPath(new URL('../assets/', import.meta.url));

export async function buildMotion(players: PlayerPack): Promise<void> {
  const bodies = players.builds.map((_, build) => new RigBody(players, build)), clips = await packClips(bodies[MOTION_BUILD]);
  await writeFile(`${out}clips.bin`, clips);
  await writeFile(`${out}moves.bin`, await packMoves(bodies, loadClips(clips.slice().buffer)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildMotion(loadPlayers(Uint8Array.from(await readFile(`${out}players.bin`)).buffer));
