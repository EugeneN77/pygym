import * as THREE from 'three';
import { newAgent, type AgentState } from '../anim/animator';
import { loadAssets } from '../assets';
import type { Weather } from '../config/light';
import { QUALITY, type QualityName } from '../config/quality';
import { SHOTS, type CameraShot, type ShotName } from '../config/shots';
import { createRng } from '../core/rng';
import { hooks } from '../debug';
import { looksFor } from '../game/looks';
import { createMatchView, type MatchView } from '../render/matchView';
import type { PlayerLook } from '../render/players';
import { createStats } from '../render/stats';

/** A moment of play by hand: x, z, heading in degrees, speed. Even numbers attack towards -z. */
const PLAY: [number, number, number, number][] = [
  [0, 0, 4, 5.4], [1.4, -5.6, 172, 3.4], [-3.6, 2.6, 2, 5], [-3.4, -7.2, 160, 3], [4.6, 3.2, -4, 4.6], [5.2, -6.4, 190, 3.2],
  [-8, 4.4, 6, 4.6], [-8.4, -7.8, 170, 2.4], [9.6, 4.6, -6, 4.4], [10, -7, 185, 2.6], [2.4, 6.8, 0, 4], [14.5, -8, 188, 1.6],
  [-13, 5.6, 8, 3.6], [-13.4, -8.2, 172, 1.4], [15, 6.4, -8, 4], [-1.4, -11, 180, 1.2], [-1.8, 8.2, 0, 3], [6.8, -12.5, 184, 0],
  [-6.2, 9.4, 4, 3], [-9.5, -13.6, 176, 0.8], [6.8, 9, -4, 2.8], [20, -9.5, 196, 1.4], [21, 8.4, -10, 3.6], [-19, -9.4, 165, 1.2],
  [-18.6, 7.8, 10, 3.2], [0.6, -22, 180, 1.4], [0.4, 14, 0, 2.4], [15, -24, 190, 1.2], [-12, 13, 4, 2], [-16, -25, 170, 1.6],
];

export function sampleLooks(count: number, seed: number): PlayerLook[] {
  const rng = createRng(seed).fork('squad');
  return looksFor(rng.fork('faces'), Array.from({ length: count }, (_, i) => ({ build: rng.int(0, 5), team: (i % 2) as 0 | 1, number: (i >> 1) + 1 })));
}

/** The five camera shots in every weather and preset. Used by tests/browser/shots.cjs. */
export async function shotsScene(canvas: HTMLCanvasElement): Promise<void> {
  await Promise.all([document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]);
  const assets = await loadAssets();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true }), stats = createStats(renderer);
  let view: MatchView | null = null, agents: AgentState[] = [];
  Object.assign(hooks, {
    setUp(weather: Weather, quality: QualityName, seed = 27) {
      view?.dispose();
      view = createMatchView(renderer, assets, { weather, quality: QUALITY[quality], players: PLAY.length, seed }); view.setSides('RSA', 'NZL');
      const looks = sampleLooks(PLAY.length, seed);
      view.setLooks(looks); view.setPriority(0, 1); view.setSize(innerWidth, innerHeight); view.setMood(0.35);
      agents = PLAY.map(([x, z, deg, speed], i) => newAgent({ x, z, heading: deg * Math.PI / 180, speed, level: 1, build: looks[i].build }));
      hooks.view = view;
      return { textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
    },
    shoot(name: ShotName | CameraShot, frames = 40, scale = 1) {
      const shot = typeof name === 'string' ? SHOTS[name] : name;
      view!.setScale(scale);
      // Run on the spot, so that every picture has the same framing.
      for (let i = 0; i < frames; i++) {
        view!.aim(shot, agents[0].x, agents[0].z); view!.update(1 / 60, agents);
        for (const a of agents) { a.x += Math.sin(a.heading) * a.speed / 60; a.z -= Math.cos(a.heading) * a.speed / 60; }
      }
      stats.begin(); view!.render();
      agents.forEach((a, i) => { a.x = PLAY[i][0]; a.z = PLAY[i][1]; });
      return stats.read();
    },
    /** Share of the last picture that its subject covers: how much of it changes without that. */
    subject(name: ShotName): number {
      const { scene, players } = view!, what = name === 'behindCarrier' || name === 'closeUp' ? players.group : scene.getObjectByName(name === 'establishing' ? 'crowd' : 'posts')!, gl = renderer.getContext() as WebGL2RenderingContext;
      const { width, height } = canvas, read = (): Uint8Array => { const data = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data); return data; };
      view!.render(); const whole = read(); what.visible = false; view!.render(); const without = read(); what.visible = true; let n = 0;
      for (let i = 0; i < whole.length; i += 4) if (Math.abs(whole[i] - without[i]) + Math.abs(whole[i + 1] - without[i + 1]) + Math.abs(whole[i + 2] - without[i + 2]) > 40) n++;
      return n / (width * height);
    },
    /** Leaves nothing of the players but their shadows. */
    hidePlayers(hidden: boolean) { view!.players.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.colorWrite = m.depthWrite = !hidden; }); },
    /** Where on screen the turf round a player is, 0 to 1 across and down. */
    turfAround(player: number, radius: number) {
      const { x, z } = agents[player], p = new THREE.Vector3(), out: number[][] = [];
      for (let r = 0.5; r <= radius; r += 0.25) for (let a = 0; a < 48; a++) { p.set(x + Math.cos(a / 48 * 2 * Math.PI) * r, 0, z + Math.sin(a / 48 * 2 * Math.PI) * r).project(view!.camera); out.push([(p.x + 1) / 2, (1 - p.y) / 2]); }
      return out;
    },
    parts() {
      const list: [string, number][] = [];
      view!.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) list.push([m.name || 'players', (m.geometry.index!.count / 3) * ((m.geometry as THREE.InstancedBufferGeometry).instanceCount ?? 1)]); });
      return list;
    },
  });
}
