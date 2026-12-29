/** Whether somebody who goes to ground looks like a person who is awake: what the head, the arms and the ball do on the way down and on the turf. */
import type { Carry } from '../../../src/anim/animator';
import { closest, COUNT, PART, shapeOf } from '../../../src/anim/bodyShape';
import type { Falls } from '../../../src/anim/falls';
import { timing } from '../../../src/config/timing';
import { HITS, paceAfterHit, type HitId } from '../../../src/core/hits';
import { qApply } from '../../../src/core/math';
import { BONE } from '../../../src/anim/skeleton';
import { falls } from './fall';
import { PairRun, shapes } from './pair';

export interface Down {
  /** How long the skull is on the turf in all, seconds, and the least room between the two while they lie there, metres. */
  skullDown: number; skullLying: number;
  /** How far the neck lets the head sink below where it is with a straight neck, at most while they lie there, metres. */
  droops: number;
  /** Highest wrist above the higher shoulder while they lie there, metres. */
  handUp: number;
  /** How long a foot is more than 0.3 m above the hips, seconds. */
  feetUp: number;
  /** Height of the higher ankle over whatever is below it, 1.8 s after the fall began, metres. A leg that lies on the other player does not hang. */
  hangs: number;
  /** Furthest that the middle of the ball gets from the middle of the chest, metres. */
  ball: number; ballAt: string;
  /** How far the head and the chest move in the last second and a half of lying there, metres, and the longest time that neither does, seconds. */
  headStirs: number; chestStirs: number; frozen: number;
}
/** How high an ankle is over the turf, or over the highest thing below it that is not its own leg. 0 when the leg lies on somebody else. */
function hanging(r: PairRun, i: number, side: 'L' | 'R'): number {
  const [x, y, z] = r.joint(i, `foot${side}`), own = [PART[`calf${side}`], PART[`foot${side}`]], mine = shapeOf(shapes, r.animator, i), near = new Float64Array(6); let under = 0;
  for (const n of [0, 1]) {
    const e = shapeOf(shapes, r.animator, n), { radius } = shapes[r.animator.build(n)];
    for (let k = 0; k < COUNT; k++) {
      if (n === i && own.includes(k)) continue;
      if (n !== i) for (const part of [PART[`thigh${side}`], ...own]) { closest(mine, part * 6, e, k * 6, near); if (near[1] > 0.5 && near[3] < radius[k] + shapes[r.animator.build(i)].radius[part] + 0.02) return 0; }
      for (let u = 0; u <= 1; u += 0.1) {
        const [px, py, pz] = [0, 1, 2].map(c => e[k * 6 + c] * (1 - u) + e[k * 6 + 3 + c] * u);
        if (Math.hypot(px - x, pz - z) < radius[k] + 0.06 && py < y) under = Math.max(under, py + radius[k]);
      }
    }
  }
  return y - under;
}
export interface DownSetup { carry?: Carry; carrier?: number; tackler?: number; physics?: Falls | null }
/** A hit, the fall of both, and three seconds of lying there: the carrier, then the tackler. */
export function goingDown(id: HitId, speed: number, { carry = 'both', carrier = 3, tackler = 3, physics = falls }: DownSetup = {}): [Down, Down] {
  const dt = 1 / 60, r = new PairRun(id, carrier, tackler, speed, { carry }), h = HITS[id], v = new Float64Array(3), ball = new Float64Array(7);
  const out = [0, 1].map((): Down => ({ skullDown: 0, skullLying: 9, droops: -9, handUp: -9, feetUp: 0, hangs: 0, ball: 0, ballAt: '', headStirs: 0, chestStirs: 0, frozen: 0 })) as [Down, Down];
  r.animator.setFalls(physics);
  while (r.time < timing.fallAfter - 1e-6) r.step(dt);
  let far = 0; for (let t = r.time; t < 3; t += dt) far += paceAfterHit(speed, t + dt / 2) * dt;
  const x = r.a.x, z = r.a.z - far, pace = paceAfterHit(speed, r.time);
  r.animator.fall(0, 0, -pace, x, z); r.animator.fall(1, 0, -pace, x + h.x, z + h.z);
  const start = r.time, still = [0, 0], heads: number[][][] = [[], []], chests: number[][][] = [[], []];
  const chest = new Float64Array(7);
  while (r.time < start + 3) {
    r.step(dt);
    const t = r.time - start;
    for (const i of [0, 1]) {
      const o = out[i], at = `${t.toFixed(2)} s`, e = shapeOf(shapes, r.animator, i), k = PART.head * 6, room = Math.min(e[k + 1], e[k + 4]) - shapes[r.animator.build(i)].radius[PART.head];
      if (e.length !== COUNT * 6) throw new Error('shape');
      r.animator.bone(i, BONE.spine4, chest);
      if (room < 0.01) o.skullDown += dt;
      if (Math.max(r.joint(i, 'footL')[1], r.joint(i, 'footR')[1]) > r.joint(i, 'pelvis')[1] + 0.3) o.feetUp += dt;
      if (t > 1.8 && t < 1.8 + dt) o.hangs = Math.max(hanging(r, i, 'L'), hanging(r, i, 'R'));
      if (t > 1.5) {
        o.skullLying = Math.min(o.skullLying, room);
        const neck = r.joint(i, 'neck1'), head = r.joint(i, 'head'), long = Math.hypot(head[0] - neck[0], head[1] - neck[1], head[2] - neck[2]);
        qApply(v, 0, chest, 3, 0, long, 0); o.droops = Math.max(o.droops, neck[1] + v[1] - head[1]);
      }
      ['handL', 'handR'].forEach((name, n) => {
        const w = r.joint(i, name);
        if (t > 1.5) o.handUp = Math.max(o.handUp, w[1] - Math.max(r.joint(i, 'upperArmL')[1], r.joint(i, 'upperArmR')[1]));
      });
      if (r.animator.ball(i, ball)) { const d = Math.hypot(ball[0] - chest[0], ball[1] - chest[1], ball[2] - chest[2]); if (d > o.ball) { o.ball = d; o.ballAt = at; } }
      if (t > 1.5) {
        const p = r.joint(i, 'head'), c = r.joint(i, 'neck1'), last = heads[i].length - 1;
        if (last >= 0) { const a = heads[i][last], b = chests[i][last]; still[i] = Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) + Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) < 5e-6 ? still[i] + dt : 0; o.frozen = Math.max(o.frozen, still[i]); }
        heads[i].push(p); chests[i].push(c);
      }
    }
  }
  const spread = (list: number[][]) => Math.hypot(...[0, 1, 2].map(c => Math.max(...list.map(p => p[c])) - Math.min(...list.map(p => p[c]))));
  for (const i of [0, 1]) { out[i].headStirs = spread(heads[i]); out[i].chestStirs = spread(chests[i]); }
  r.animator.setFalls(null); physics?.reset();
  return out;
}
