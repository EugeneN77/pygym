import { loadClips, type ClipSet } from './anim/clips';
import { loadMoves, type MoveSet } from './anim/moves';
import { loadPlayers, type PlayerPack } from './anim/playerPack';
import { loadPlayerTextures, type PlayerTextures } from './render/textures';

export interface Assets { players: PlayerPack; clips: ClipSet; moves: MoveSet; textures: PlayerTextures }

async function bytes(url: string): Promise<ArrayBuffer> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`Could not load ${url} (${reply.status})`);
  return reply.arrayBuffer();
}

export async function loadAssets(): Promise<Assets> {
  const [players, clips, moves, textures] = await Promise.all([bytes('assets/players.bin'), bytes('assets/clips.bin'), bytes('assets/moves.bin'), loadPlayerTextures()]);
  return { players: loadPlayers(players), clips: loadClips(clips), moves: loadMoves(moves), textures };
}
