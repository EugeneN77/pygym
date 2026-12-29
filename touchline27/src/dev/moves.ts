import * as THREE from 'three';
import { loadFalls } from '../anim/falls';
import type { MoveId } from '../anim/moves';
import { BONE } from '../anim/skeleton';
import { loadAssets } from '../assets';
import { hooks } from '../debug';
import { createBall } from '../render/ball';
import { kitsFor } from '../render/kits';
import { PlayerRenderer } from '../render/players';
import { ALL_IDS, castFor, type Cast, type ViewName } from './casts';
import { sampleLooks } from './shots';
import { Show, type Actor } from './show';
import { stage } from './stage';

/** Where the camera is from the middle of the picture: right, up and back, any length. */
export const VIEWS: Record<ViewName, [number, number, number]> = { side: [1, 0.16, -0.18], front: [0.3, 0.16, -1], match: [0, 0.6, 1] };
export const FOV = 26;
const SPEEDS = [1, 0.5, 0.25, 0.1], PAUSE = 0.7;

/**
 * Players doing chosen moves on plain grass. With `move` in the address it plays by itself: `&view=side|front|match`,
 * `&speed=0.25`, arrow keys for the next and previous move, V for the view, S for the speed and space to hold still.
 * Without it, scripts step it through the hooks.
 */
export async function movesScene(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  await document.fonts.load('700 100px Barlow');
  const { renderer, scene, camera, draw } = stage(canvas), { players: pack, clips, moves, textures } = await loadAssets(), ball = createBall();
  scene.add(ball.mesh);
  const show = new Show(pack, clips, moves, query.has('nophysics') ? null : await loadFalls(pack));
  let players: PlayerRenderer | null = null, levels = new Uint8Array(0), cast: Cast = { actors: [], seconds: 1 }, view: ViewName = 'side';

  const begin = (actors: Actor[], settle?: number): void => {
    if (players) { scene.remove(players.group); players.dispose(); }
    levels = new Uint8Array(actors.length); players = new PlayerRenderer(pack, textures, actors.length); scene.add(players.group); players.setKits(kitsFor('RSA', 'NZL'));
    players.setLooks(sampleLooks(actors.length, 31).map((l, i) => ({ ...l, build: actors[i].state?.build ?? 3, team: actors[i].team ?? (i % 2) as 0 | 1, number: actors[i].number ?? 9 + i, bald: false })));
    show.begin(actors, settle);
  };
  /** Looks from `eye` at `target`, both metres right, up and back from the first player. */
  const look = (eye: readonly number[], target: readonly number[], fov: number): void => {
    const a = show.agents[0];
    camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false);
    camera.position.set(a.x + eye[0], eye[1], a.z + eye[2]); camera.lookAt(a.x + target[0], target[1], a.z + target[2]); camera.updateMatrixWorld();
    ball.mesh.visible = show.hasBall;
    if (show.hasBall) ball.place(show.ball, show.ball.subarray(3));
    players!.update(show.animator.pose, levels, 1 / 60, camera); draw();
  };
  const frame = (): void => {
    const { centre = [0, 0.95, 0], radius = 1.25 } = cast, way = VIEWS[view], long = Math.hypot(...way), narrow = Math.min(1, innerWidth / innerHeight / 1.2);
    const far = radius / Math.sin(FOV / 2 * Math.PI / 180) / long / narrow;
    look(centre.map((c, k) => c + way[k] * far), centre, FOV);
  };
  const open = (id: MoveId, from?: ViewName): Cast => { cast = castFor(id, moves); view = from ?? cast.view ?? 'side'; begin(cast.actors); return cast; };
  const advance = (seconds: number, dt = 1 / 60): number => { for (let k = 0; k < Math.round(seconds / dt); k++) show.advance(dt); return show.time; };

  Object.assign(hooks, {
    ids: () => ALL_IDS, time: () => show.time, advance, draw: frame, look, cast: begin,
    show(id: MoveId, from?: ViewName) { const { seconds, from: start = 0 } = open(id, from); return { seconds, from: start }; },
    /** Whether the first player's head and feet are in the picture. */
    onScreen(): boolean {
      const at = new Float32Array(3), p = new THREE.Vector3();
      return ['head', 'toeL', 'toeR'].every(n => { show.animator.jointWorld(0, BONE[n], at); p.set(at[0], at[1], at[2]).project(camera); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1; });
    },
  });
  if (query.has('move')) play(query);

  function play(asked: URLSearchParams): void {
    const label = document.createElement('div'), name = asked.get('move') as MoveId, unknown = !ALL_IDS.includes(name);
    label.className = 'label'; label.style.cssText = 'position:fixed;left:16px;top:12px;font:700 20px Barlow,sans-serif;color:#fff;text-shadow:0 1px 4px #000a;white-space:pre'; document.body.append(label);
    let n = unknown ? 0 : ALL_IDS.indexOf(name), speed = Math.min(4, Math.max(0.02, Number(asked.get('speed')) || 1)), held = false, last = 0;
    const wanted = asked.get('view'); let from = wanted && wanted in VIEWS ? wanted as ViewName : undefined;
    const tell = () => { label.textContent = `${unknown && ALL_IDS[n] === ALL_IDS[0] ? `No move called ${name}. ` : ''}${ALL_IDS[n]} · ${view} · ×${speed}\n${Math.max(0, show.time).toFixed(2)} s`; };
    const go = (to: number) => { n = (to + ALL_IDS.length) % ALL_IDS.length; open(ALL_IDS[n], from); tell(); };
    const names = Object.keys(VIEWS) as ViewName[], keys: Record<string, () => void> = {
      ArrowRight: () => go(n + 1), ArrowLeft: () => go(n - 1), ' ': () => { held = !held; },
      v: () => { view = from = names[(names.indexOf(view) + 1) % names.length]; }, s: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; },
    };
    addEventListener('keydown', e => { keys[e.key]?.(); tell(); });
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * speed; last = now;
      if (!held && dt > 0) { if (show.time > cast.seconds + PAUSE * speed) go(n); else show.advance(dt); }
      frame(); tell(); requestAnimationFrame(step);
    };
    go(n); requestAnimationFrame(now => { last = now; step(now); });
  }
}
