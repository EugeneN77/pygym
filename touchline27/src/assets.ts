import { loadClips, type ClipSet } from './anim/clips';
import { loadPlayers, type PlayerPack } from './anim/playerPack';
import { loadPlayerTextures, type PlayerTextures } from './render/textures';

export interface Assets { players: PlayerPack; clips: ClipSet; textures: PlayerTextures }

async function bytes(url: string): Promise<ArrayBuffer> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`Could not load ${url} (${reply.status})`);
  return reply.arrayBuffer();
}

export async function loadAssets(): Promise<Assets> {
  const [players, clips, textures] = await Promise.all([bytes('assets/players.bin'), bytes('assets/clips.bin'), loadPlayerTextures()]);
  return { players: loadPlayers(players), clips: loadClips(clips), textures };
}
