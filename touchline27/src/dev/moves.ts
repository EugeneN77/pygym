import { loadFalls } from '../anim/falls';
import { Animator, newAgent, type AgentState, type Carry } from '../anim/animator';
import { MOVE_IDS, type Move, type MoveId } from '../anim/moves';
import { loadAssets } from '../assets';
import { ballInKick, launchPoint, type KickKind } from '../core/kickPath';
import { timing } from '../config/timing';
import { HITS, paceAfterHit, type HitId } from '../core/hits';
import type { Grips } from '../core/holds';
import { smooth, wrapAngle } from '../core/math';
import { hooks } from '../debug';
import { createBall } from '../render/ball';
import { PlayerRenderer } from '../render/players';
import { sampleLooks } from './shots';
import { stage } from './stage';

export interface Actor { state?: Partial<AgentState>; carry?: Carry; plays?: [id: MoveId, at: number][]; /** Moves that bind the player on to others, told by their places in the list: left hand, then right hand, and where on those the hands go. */ binds?: [id: MoveId, at: number, on: number, also?: number, grips?: Grips][]; carries?: [how: Carry, at: number][]; /** Tackles by another of the actors, told by their place in the list. */ hits?: [id: HitId | 'heldUp', by: number, at: number][] }

/** How far and how high the viewer's kicks go, m/s ahead and up. */
const FLIGHT: Record<KickKind, [number, number]> = { chip: [9, 9], punt: [15, 19], dropKick: [16, 14], placeKick: [21, 15] };
const isKick = (id: string): id is KickKind => (MOVE_IDS.kicking as readonly string[]).includes(id);

/** Players doing chosen moves on plain grass, stepped by hand or watched live. */
export async function movesScene(canvas: HTMLCanvasElement): Promise<void> {
  await document.fonts.load('700 100px Barlow');
  const { renderer, scene, camera, draw } = stage(canvas), { players: pack, clips, moves, textures } = await loadAssets(), ball = createBall();
  scene.add(ball.mesh);
  const falls = new URLSearchParams(location.search).has('nophysics') ? null : await loadFalls(pack);
  let players: PlayerRenderer | null = null, animator: Animator, agents: AgentState[] = [], actors: Actor[] = [], levels = new Uint8Array(0), time = 0;
  const held = new Float64Array(7);
  /** The whole-body move each player is in, when it began, and where they stood. */
  let doing: ({ move: Move; at: number; x: number; z: number; heading: number } | null)[] = [];
  /** A whole-body move carries its player over the pitch. True while one does. */
  const carried = (i: number): boolean => {
    const d = doing[i], a = agents[i];
    if (!d || time - d.at >= d.move.seconds) { doing[i] = null; return false; }
    const f = Math.min(d.move.frames - 1, Math.round((time - d.at) * 60)) * 3, { travel } = d.move, c = Math.cos(d.heading), s = Math.sin(d.heading);
    a.x = d.x + travel[f] * c - travel[f + 1] * s; a.z = d.z + travel[f] * s + travel[f + 1] * c; a.heading = d.heading + travel[f + 2];
    return true;
  };
  /** Tackles that are going on: who has whom, since when, how fast they were, and where the tackler came from as the carrier sees it. */
  let tackles: { on: number; by: number; id: HitId | 'heldUp'; at: number; speed: number; from: [number, number, number]; down: boolean; up: number }[] = [];
  /** What the rules will do later: the carrier slows down and the tackler is brought to their place. */
  const tackled = (dt: number): void => {
    for (const tackle of tackles) {
      const { on, by, id, at, speed, from } = tackle, a = agents[on], b = agents[by], t = time - at, place = HITS[id as HitId] ?? HITS.hitFrontChest, w = smooth(t / timing.align), c = Math.cos(a.heading), s = Math.sin(a.heading);
      a.speed = b.speed = paceAfterHit(speed, t); a.x += s * a.speed * dt; a.z -= c * a.speed * dt; b.crouch = 0;
      const x = from[0] + (place.x - from[0]) * w, z = from[1] + (place.z - from[1]) * w;
      b.x = a.x + x * c - z * s; b.z = a.z + x * s + z * c; b.heading = a.heading + from[2] + wrapAngle(place.turn - from[2]) * w;
      if (id === 'heldUp') continue;
      if (!tackle.down && t >= timing.fallAfter - 1e-6) {
        let far = 0; for (let u = t; u < 3; u += dt) far += paceAfterHit(speed, u + dt / 2) * dt;
        tackle.down = true;
        for (const [i, p] of [[on, a], [by, b]] as const) animator.fall(i, s * a.speed, -c * a.speed, p.x + s * far, p.z - c * far);
      }
      // The tackler has to be first on their feet, and the carrier gives them room.
      [by, on].forEach((i, n) => { if (tackle.down && tackle.up === n && animator.resting(i) && t > 1.6 + n * 0.7) { animator.getUp(i); tackle.up++; } });
    }
  };
  /** The ball between hand and boot, and on its way. */
  const kicked = (i: number): boolean => {
    const plays = actors[i].plays?.filter(([id, at]) => isKick(id) && at <= time), last = plays?.[plays.length - 1];
    if (!last) return false;
    const id = last[0] as KickKind, t = time - last[1], a = agents[i], c = Math.cos(a.heading), s = Math.sin(a.heading), { contact } = moves.get(id).marks;
    if (t <= contact) { if (!ballInKick(id, t, held)) return false; }
    else {
      const [x, y, z] = launchPoint(id), u = t - contact, [ahead, up] = FLIGHT[id], turn = u * 9;
      held.set([x, Math.max(0.1, y + up * u - 4.905 * u * u), z - ahead * u, Math.sin(turn / 2), 0, 0, Math.cos(turn / 2)]);
    }
    const [x, , z] = held; held[0] = a.x + x * c - z * s; held[2] = a.z + x * s + z * c;
    return true;
  };
  // Whole frames, because adding up sixtieths would start some moves a frame early.
  let frame = 0;
  const now = (at: number) => Math.round(at * 60) === frame;
  const advance = () => {
    const dt = 1 / 60;
    actors.forEach(({ plays = [], binds = [], carries = [], hits = [] }, i) => {
      for (const [id, at] of plays) if (now(at)) {
        animator.play(i, id);
        const move = moves.get(id), { x, z, heading } = agents[i];
        if (move.part === 'full') doing[i] = { move, at: time, x, z, heading };
      }
      for (const [id, at, on, also, grips] of binds) if (now(at)) animator.bind(i, id, on, 0, also, grips);
      for (const [how, at] of carries) if (now(at)) animator.carry(i, how);
      for (const [id, by, at] of hits) if (now(at)) {
        const a = agents[i], b = agents[by], dx = b.x - a.x, dz = b.z - a.z, c = Math.cos(a.heading), s = Math.sin(a.heading);
        animator.hit(i, by, id); tackles.push({ on: i, by, id, at: time, speed: a.speed, from: [dx * c + dz * s, dz * c - dx * s, wrapAngle(b.heading - a.heading)], down: false, up: 0 });
      }
    });
    time = ++frame / 60;
    tackled(dt);
    agents.forEach((a, i) => { if (!carried(i) && !tackles.some(t => t.on === i || t.by === i)) { a.x += Math.sin(a.heading + a.drift) * a.speed * dt; a.z -= Math.cos(a.heading + a.drift) * a.speed * dt; } });
    animator.update(dt, agents);
    ball.mesh.visible = agents.some((_, i) => animator.ball(i, held) || kicked(i));
    if (ball.mesh.visible) ball.place(held, held.subarray(3));
  };
  Object.assign(hooks, {
    /** `settle` seconds pass before the first move starts. */
    cast(list: Actor[], settle = 1) {
      if (players) { scene.remove(players.group); players.dispose(); }
      actors = list; doing = []; tackles = []; frame = -Math.round(settle * 60); time = frame / 60; levels = new Uint8Array(list.length);
      players = new PlayerRenderer(pack, textures, list.length); animator = new Animator(clips, moves, pack, list.length, 27); animator.setFalls(falls);
      scene.add(players.group);
      const looks = sampleLooks(list.length, 31).map((l, i) => ({ ...l, build: list[i].state?.build ?? 3, team: (i % 2) as 0 | 1, number: 9 + i, bald: false }));
      players.setLooks(looks);
      agents = list.map((a, i) => newAgent({ level: 0, ...a.state, build: looks[i].build }));
      list.forEach((a, i) => animator.carry(i, a.carry ?? 'none'));
      while (frame < 0) advance();
    },
    advance(seconds: number) { for (let k = 0; k < Math.round(seconds * 60); k++) advance(); return time; },
    /** Looks at the first player from a place beside them: metres right, up and behind. */
    look([x, y, z]: number[], [tx, ty, tz]: number[], fov: number) {
      const a = agents[0];
      camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false);
      camera.position.set(a.x + x, y, a.z + z); camera.lookAt(a.x + tx, ty, a.z + tz); camera.updateMatrixWorld();
      players!.update(animator.pose, levels, 1 / 60, camera); draw();
    },
  });
}
