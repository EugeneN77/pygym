/** Lets tackled players fall through the physics, lie still and get up again, and watches how they do it. */
import { Animator, newAgent, type Carry } from '../../../src/anim/animator';
import { COUNT, PART_BONE, overlap, shapeOf } from '../../../src/anim/bodyShape';
import { loadFalls, type Falls } from '../../../src/anim/falls';
import { BONE, BONES } from '../../../src/anim/skeleton';
import { timing } from '../../../src/config/timing';
import { HITS, paceAfterHit, type HitId } from '../../../src/core/hits';
import { qApply, qMul, wrapAngle } from '../../../src/core/math';
import { HIT_IDS, PairRun, shapes } from './pair';
import { body } from './human';
import { clips, DEG, moves, players } from './run';
import type { Shape } from '../../../pipeline/moves/body';

export const falls = await loadFalls(players);
const at = (r: PairRun, i: number, bone: string) => { const o = new Float64Array(7); r.animator.bone(i, BONE[bone], o); return o; };
/** The turn of a bone as another sees it. */
function relative(r: PairRun, i: number, parent: string, child: string): Float64Array {
  const a = at(r, i, parent), b = at(r, i, child), out = Float64Array.of(-a[3], -a[4], -a[5], a[6]);
  qMul(out, 0, out, 0, b, 3); return out;
}
const angle = (q: Float64Array) => 2 * Math.acos(Math.min(1, Math.abs(q[3]))) * DEG;
/** Degrees by which the worst joint is bent further than a healthy one goes. */
export function jointExcess(r: PairRun, i: number): { most: number; at: string } {
  let worst = { most: 0, at: '' };
  const over = (joint: string, value: number, limit: number) => { if (value - limit > worst.most) worst = { most: value - limit, at: joint }; };
  over('back', angle(relative(r, i, 'pelvis', 'spine4')), 75);
  over('neck', angle(relative(r, i, 'spine4', 'head')), 75);
  for (const s of ['L', 'R']) {
    const out = s === 'L' ? -1 : 1, v = new Float64Array(3);
    for (const [name, upper, lower, end, way] of [['elbow', 'upperArm', 'foreArm', 'hand', 1], ['knee', 'thigh', 'calf', 'foot', -1]] as const) {
      const a = at(r, i, upper + s), b = at(r, i, lower + s), c = at(r, i, end + s), u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - b[k]);
      const cos = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / Math.hypot(...u) / Math.hypot(...w), bend = Math.acos(Math.max(-1, Math.min(1, cos))) * DEG;
      over(name + s, bend, 158);
      if (bend < 8) continue;
      // Which way it bends, as the upper bone sees it: elbows bring the hand forwards, knees the foot back.
      const back = Float64Array.of(-a[3], -a[4], -a[5], a[6]); qApply(v, 0, back, 0, w[0], w[1], w[2]);
      if (way === -1) over(`${name}${s} the wrong way`, Math.atan2(-v[2], -v[1]) * DEG, 3);
    }
    const hip = relative(r, i, 'pelvis', `thigh${s}`); qApply(v, 0, hip, 0, 0, -1, 0);
    over(`hip${s} back`, Math.atan2(v[2], -v[1]) * DEG * (v[1] < 0 ? 1 : 0), 40);
    over(`hip${s} out`, Math.asin(Math.max(-1, Math.min(1, v[0] * out))) * DEG, 65);
    const arm = relative(r, i, 'spine4', `upperArm${s}`), long = [0, 1, 2].map(c => players.bindLocal[(3 * BONES.length + BONE[`foreArm${s}`]) * 3 + c]), n = Math.hypot(...long);
    qApply(v, 0, arm, 0, long[0] / n, long[1] / n, long[2] / n);
    // Shoulders reach everywhere in front and above, and a little behind.
    over(`shoulder${s} back`, Math.asin(Math.max(-1, Math.min(1, v[2]))) * DEG, 65);
  }
  return worst;
}

export interface Fall { settledAfter: number; fastestPart: number; fastestAt: string; deepestBone: number; deepestHand: number; handAt: string; overlapAtRest: number; worstJointExcess: number; excessAt: string; restToTarget: number; largestJump: number; jumpAt: string; standingAfter: number; physics: boolean[]; pose: Float32Array; kit: number[]; kitDepth: number; gotUp: string[] }
/** Ways in which physics goes wrong, done to every body in it. */
const BREAK = {
  explodes: (f: Falls) => f.world.forEachRigidBody(b => b.setLinvel({ x: 60, y: 90, z: -40 }, true)),
  'never settles': (f: Falls) => f.world.forEachRigidBody(b => b.setLinvel({ x: 12, y: 1, z: 0 }, true)),
  'loses its numbers': (f: Falls) => f.world.forEachRigidBody(b => b.setTranslation({ x: NaN, y: 0, z: 0 }, true)),
};
export interface FallSetup { carry?: Carry; fallStiffness?: number; carrier?: number; tackler?: number; physics?: Falls | null; sabotage?: keyof typeof BREAK; hz?: number; each?: (r: PairRun, falling: number) => void }
const HANDS = BONES.map(b => b.name).filter(n => /^(hand|thumb|index|middle|ring|little)/.test(n));
const KIT = ['hemFront', 'hemBack', 'hemL', 'hemR', 'shortsFrontL', 'shortsBackL', 'shortsFrontR', 'shortsBackR'];

/** A hit, the fall of both, and both getting up. */
export function falling(id: HitId, speed: number, { carry, fallStiffness, carrier = 3, tackler = 3, physics = falls, sabotage, hz = 60, each }: FallSetup = {}): Fall {
  const normal = falls.stiffness;
  if (fallStiffness !== undefined) falls.stiffness = fallStiffness;
  try {
    const r = new PairRun(id, carrier, tackler, speed, { carry }), h = HITS[id], dt = 1 / hz, out: Fall = { settledAfter: 9, fastestPart: 0, fastestAt: '', deepestBone: 9, deepestHand: 9, handAt: '', overlapAtRest: 9, worstJointExcess: 0, excessAt: '', restToTarget: 0, largestJump: 0, jumpAt: '', standingAfter: 9, physics: [], pose: new Float32Array(0), kit: [], kitDepth: 0, gotUp: [] };
    r.animator.setFalls(physics);
    while (r.time < timing.fallAfter - 1e-6) r.step(dt);
    let far = 0; for (let t = r.time; t < 3; t += dt) far += paceAfterHit(speed, t + dt / 2) * dt;
    const x = r.a.x, z = r.a.z - far, to = [[x, z], [x + h.x, z + h.z]], v = paceAfterHit(speed, r.time);
    out.physics = [0, 1].map(i => r.animator.fall(i, 0, -v, to[i][0], to[i][1]));
    const start = r.time, before = [0, 1].map(() => new Float64Array(COUNT * 3)); let touched = 0, up = false;
    const parts = (i: number, f: (k: number, now: Float64Array) => void) => { for (let k = 0; k < COUNT; k++) f(k, at(r, i, BONES[PART_BONE[k]].name)); };
    [0, 1].forEach(i => parts(i, (k, p) => before[i].set(p.subarray(0, 3), k * 3)));
    for (let done = 0; done < 0.5 && r.time < 8; ) {
      if (sabotage && r.time - start > 0.15) BREAK[sabotage](falls);
      r.step(dt);
      each?.(r, r.time - start);
      const t = r.time - start, resting = [0, 1].every(i => r.animator.resting(i));
      for (const i of [0, 1]) {
        for (const b of HANDS) { const y = r.joint(i, b)[1]; if (y < out.deepestHand) { out.deepestHand = y; out.handAt = `${i ? 'tackler' : 'carrier'} ${b} at ${r.time.toFixed(2)}`; } }
        if (!up) {
          // The first frame still belongs to the tackle.
          parts(i, (k, p) => {
            const pace = Math.hypot(p[0] - before[i][k * 3], p[1] - before[i][k * 3 + 1], p[2] - before[i][k * 3 + 2]) / dt;
            if (t > 1.5 * dt && pace > out.fastestPart) { out.fastestPart = pace; out.fastestAt = `${i ? 'tackler' : 'carrier'} ${BONES[PART_BONE[k]].name} at ${r.time.toFixed(2)}`; }
            before[i].set(p.subarray(0, 3), k * 3);
          });
          const e = shapeOf(shapes, r.animator, i), { radius } = shapes[r.animator.build(i)];
          for (let k = 0; k < COUNT; k++) out.deepestBone = Math.min(out.deepestBone, e[k * 6 + 1] - radius[k], e[k * 6 + 4] - radius[k]);
          const j = jointExcess(r, i); if (j.most > out.worstJointExcess) { out.worstJointExcess = j.most; out.excessAt = `${i ? 'tackler' : 'carrier'} ${j.at} at ${r.time.toFixed(2)}`; }
          if (!i) { out.kitDepth = Math.max(out.kitDepth, kitInLeg(r, i)); if (Math.abs(t - 0.4) < dt / 2) out.kit = KIT.map(b => kitAngle(r, i, b)); }
        }
        if (!touched && r.joint(i, 'pelvis')[1] < 0.35) touched = r.time;
      }
      if (resting && !up) {
        up = true; out.settledAfter = t; out.overlapAtRest = overlap(shapes, r.animator, 0, 1); out.pose = poseOf(r);
        for (const i of [0, 1]) { const p = r.joint(i, 'pelvis'); out.restToTarget = Math.max(out.restToTarget, Math.hypot(p[0] - to[i][0], p[2] - to[i][1])); }
        out.gotUp = [0, 1].map(i => r.animator.getUp(i));
      }
      if (up && [0, 1].every(i => r.animator.current(i) === null || r.joint(i, 'pelvis')[1] > 0.85 && r.joint(i, 'head')[1] > 1.45)) { if (!done) out.standingAfter = r.time - touched; done += dt; }
    }
    out.largestJump = r.jump; out.jumpAt = r.jumpAt;
    return out;
  } finally { falls.stiffness = normal; }
}
export const fallingWithout = (id: HitId, speed: number) => falling(id, speed, { physics: null });
/** Where the thirteen parts of both are from the first one's hips, then how they are turned. */
function poseOf(r: PairRun): Float32Array {
  const out: number[] = [];
  for (const i of [0, 1]) for (const b of PART_BONE) { const parent = BONES[b].parent, q = relative(r, i, parent < 1 ? 'root' : BONES[parent].name, BONES[b].name); out.push(...q); }
  return Float32Array.from(out);
}
/** Largest difference between two resting poses, in radians at any one joint. */
export function poseGap(a: Fall, b: Fall): number {
  let most = 0;
  for (let k = 0; k < a.pose.length; k += 4) { let d = 0; for (let c = 0; c < 4; c++) d += a.pose[k + c] * b.pose[k + c]; most = Math.max(most, 2 * Math.acos(Math.min(1, Math.abs(d)))); }
  return most;
}

/** How far a kit bone swings against the body it hangs on, degrees. */
export function kitAngle(r: PairRun, i: number, bone: string): number { return angle(relative(r, i, BONES[BONES[BONE[bone]].parent].name, bone)); }
/** How deep the hems of the shorts are inside the thighs, metres. */
export function kitInLeg(r: PairRun, i: number): number {
  let deep = 0;
  for (const s of ['L', 'R']) for (const [side, way] of [['Front', -1], ['Back', 1]] as const) {
    // A panel turned towards the leg goes into it. Its hem is about 0.2 m from its top.
    const q = relative(r, i, `thigh${s}`, `shorts${side}${s}`), v = new Float64Array(3); qApply(v, 0, q, 0, 0, -1, 0);
    deep = Math.max(deep, -v[2] * way * 0.2);
  }
  return deep;
}
export const standing = (): number[] => {
  const animator = new Animator(clips, moves, players, 1, 3), a = [newAgent({ build: 3 })];
  for (let k = 0; k < 120; k++) animator.update(1 / 60, a);
  return KIT.map(b => kitAngle({ animator } as unknown as PairRun, 0, b));
};
export const kitGap = (fall: Fall, still: number[]) => fall.kit.reduce((sum, v, k) => sum + Math.abs(v - still[k]), 0) / still.length;

/** How near the parts of somebody who falls come to somebody who stands in the way, from skin to the middle of the legs, metres, and how fast they get. */
export function fallingAt(ahead: number, pace: number): { nearest: number; fastest: number; rests: boolean } {
  const animator = new Animator(clips, moves, players, 3, 5), h = HITS.hitFrontWaist, out = { nearest: 9, fastest: 0, rests: false };
  animator.setFalls(falls);
  const all = [newAgent({ speed: 5, build: 3 }), newAgent({ speed: 2, build: 3, heading: h.turn, x: h.x, z: h.z }), newAgent({ build: 1, speed: pace, heading: Math.PI / 2 })], [a, b, c] = all;
  let down = false;
  const step = (speed: number) => { a.speed = b.speed = speed; a.z -= speed / 60; b.x = a.x + h.x; b.z = a.z + h.z; c.x += pace / 60; if (!down) c.z = a.z - ahead; animator.update(1 / 60, all); };
  c.x = -pace * 0.8;
  animator.hit(0, 1, h.id);
  for (let k = 0; k < 21; k++) step(paceAfterHit(5, k / 60));
  down = true; animator.fall(0, 0, -4, a.x, a.z - 1.2); animator.fall(1, 0, -4, b.x, b.z - 1.2);
  const now = new Float64Array(COUNT * 3), p = new Float64Array(7);
  for (let k = 0; k < 120 && !out.rests; k++) {
    step(0);
    PART_BONE.forEach((bone, n) => {
      animator.bone(0, bone, p);
      if (k > 1) out.fastest = Math.max(out.fastest, Math.hypot(p[0] - now[n * 3], p[1] - now[n * 3 + 1], p[2] - now[n * 3 + 2]) * 60);
      now.set(p.subarray(0, 3), n * 3);
      if (p[1] < 1.4) out.nearest = Math.min(out.nearest, Math.hypot(p[0] - c.x, p[2] - c.z) - shapes[3].radius[n]);
    });
    out.rests = animator.resting(0) && animator.resting(1);
  }
  animator.setFalls(null); falls.reset();
  return out;
}
/** Many falls at once, a metre and a half apart. */
export class Heap {
  readonly animator; readonly agents; time = 0;
  constructor(readonly players14: number, readonly count: number, physics: Falls | null = falls) {
    this.animator = new Animator(clips, moves, players, players14, 5);
    this.animator.setFalls(physics);
    this.agents = Array.from({ length: players14 }, (_, i) => newAgent({ x: (i % 7) * 2.2, z: Math.floor(i / 7) * 3, speed: 4, build: i % 6 }));
    for (let k = 0; k < 40; k++) this.step();
  }
  readonly started: boolean[] = [];
  /** Carrier 0 falls with tackler 1, and so on; an odd one out is tackled by the player before. */
  start(): boolean[] {
    for (let i = 0; i + 1 < this.count + this.count % 2; i += 2) { const a = this.agents[i], b = this.agents[i + 1], h = HITS[HIT_IDS[i % 10]]; b.x = a.x + h.x; b.z = a.z + h.z; b.heading = h.turn; this.animator.hit(i, i + 1, h.id); }
    for (let k = 0; k < 21; k++) this.step();
    for (let i = 0; i < this.count; i++) this.started.push(this.animator.fall(i, 0, -2, this.agents[i].x, this.agents[i].z - 0.5));
    return this.started;
  }
  step(): void {
    for (let i = 0; i < this.agents.length; i++) { const a = this.agents[i]; if (this.started.length || this.animator.current(i)?.startsWith('hit')) a.speed *= i < this.count ? 0.9 : 1; a.z -= a.speed / 60; }
    this.animator.update(1 / 60, this.agents); this.time += 1 / 60;
  }
}
/** Seconds until this player stands again, from the start of the falls. */
export function standsAgain(heap: Heap, i: number): number {
  const p = new Float32Array(3); let up = false;
  for (let t = 0; t < 8; t += 1 / 60) {
    heap.step();
    if (!up && heap.animator.resting(i)) { heap.animator.getUp(i); up = true; }
    heap.animator.jointWorld(i, BONE.pelvis, p);
    if (up && p[1] > 0.85) return t;
  }
  return 9;
}
/** Milliseconds that animation and physics take for each frame, the middle one of many. */
export function frameCost(playing: number, fallers: number): number {
  const costs: number[] = [];
  for (let n = 0; n < 6; n++) {
    const heap = new Heap(playing, fallers); heap.start();
    for (let k = 0; k < 40; k++) { const t = performance.now(); heap.step(); if (n > 1) costs.push(performance.now() - t); }
  }
  return costs.sort((a, b) => a - b)[costs.length >> 1];
}

export interface Rising { /** Furthest that anybody is off the turf or in it while they get up, metres, beyond what they lay on. */ floats: number; sinks: number; floatsAt: string; sinksAt: string }
/** Both get up after a tackle. Whoever lies on somebody or on the ball may take a moment to come down. */
export function rising(id: HitId, speed: number, physics: Falls | null = falls): Rising {
  const out: Rising = { floats: 0, sinks: 0, floatsAt: '', sinksAt: '' }, began = [-1, -1], lay = [0, 0];
  falling(id, speed, { physics, each: r => {
    for (const i of [0, 1]) {
      if (!r.animator.current(i)?.startsWith('getUp')) continue;
      const { joints, turns } = r.animator as unknown as { joints: Float32Array; turns: Float32Array }, n = BONES.length, q = turns.slice(i * n * 4, (i + 1) * n * 4), p = joints.slice(i * n * 3, (i + 1) * n * 3);
      const y = body.lowest({ q, p } as unknown as Shape, 'support');
      if (began[i] < 0) { began[i] = r.time; lay[i] = y; }
      const t = r.time - began[i], over = y - Math.max(0, lay[i]) * Math.max(0, 1 - t / 0.25), told = `${i ? 'tackler' : 'carrier'} at ${t.toFixed(2)}`;
      if (over > out.floats) { out.floats = over; out.floatsAt = told; }
      if (-y > out.sinks) { out.sinks = -y; out.sinksAt = told; }
    }
  } });
  return out;
}

export interface LaidBack { /** Metres behind the hips, on the own team's side, and above the turf. */ behind: number; high: number; /** Highest that hips came. */ hips: number; /** Fastest that somebody who lies flat turned round on the turf, degrees a second, and most that any bone turned in a frame. */ spin: number; jump: number; jumpAt: string; /** Seconds until on both feet after `getUp`. */ stands: number }
/** Somebody is tackled, lies still, lays the ball back, stays down a while and then gets up. */
export function layingBack(id: HitId, speed: number, { physics = falls, carrier = 3, wait = 0.8 }: { physics?: Falls | null; carrier?: number; wait?: number } = {}): LaidBack {
  const dt = 1 / 60, r = new PairRun(id, carrier, 3, speed), h = HITS[id], out: LaidBack = { behind: -9, high: 9, hips: 0, spin: 0, jump: 0, jumpAt: '', stands: 9 }, ball = new Float64Array(7);
  r.animator.setFalls(physics);
  while (r.time < timing.fallAfter - 1e-6) r.step(dt);
  let far = 0; for (let t = r.time; t < 3; t += dt) far += paceAfterHit(speed, t + dt / 2) * dt;
  const x = r.a.x, z = r.a.z - far, v = paceAfterHit(speed, r.time);
  r.animator.fall(0, 0, -v, x, z); r.animator.fall(1, 0, -v, x + h.x, z + h.z);
  while (!r.animator.resting(0) && r.time < 5) r.step(dt);
  // The tackler rolls away.
  r.animator.getUp(1); r.jump = 0; r.jumpAt = '';
  r.animator.play(0, 'presentBall');
  const m = moves.get('presentBall'), way = () => { const q = r.joint(0, 'neck1'), p = r.joint(0, 'pelvis'), x = q[0] - p[0], z = q[2] - p[2]; return { angle: Math.atan2(x, -z), flat: Math.hypot(x, z) > 0.3 }; };
  let was = way();
  for (let t = 0; t < m.seconds + wait; t += dt) {
    r.step(dt);
    const now = way(); out.hips = Math.max(out.hips, r.joint(0, 'pelvis')[1]); if (now.flat && was.flat) out.spin = Math.max(out.spin, Math.abs(wrapAngle(now.angle - was.angle)) * DEG / dt); was = now;
  }
  r.animator.ball(0, ball); const p = r.joint(0, 'pelvis');
  out.behind = ball[2] - p[2]; out.high = ball[1]; out.jump = r.jump; out.jumpAt = r.jumpAt;
  r.animator.getUp(0);
  for (let t = 0; t < 5; t += dt) { r.step(dt); if (r.joint(0, 'pelvis')[1] > 0.85) { out.stands = t; break; } }
  return out;
}
/** Most that any bone turns in a frame when somebody who is getting up starts something else after `wait` seconds, and something else again a moment later. */
export function interrupted(id: HitId, wait: number, physics: Falls | null = falls): { jump: number; jumpAt: string } {
  const dt = 1 / 60, r = new PairRun(id, 3, 1, 5), h = HITS[id];
  r.animator.setFalls(physics);
  while (r.time < timing.fallAfter - 1e-6) r.step(dt);
  const x = r.a.x, z = r.a.z - 1, v = paceAfterHit(5, r.time);
  r.animator.fall(0, 0, -v, x, z); r.animator.fall(1, 0, -v, x + h.x, z + h.z);
  while (!r.animator.resting(0) && r.time < 5) r.step(dt);
  r.animator.getUp(0); r.step(dt); r.step(dt); r.jump = 0; r.jumpAt = '';
  for (let t = 0; t < wait; t += dt) r.step(dt);
  r.animator.play(0, 'stumble'); r.step(dt); r.step(dt); r.step(dt); r.animator.play(0, 'spin');
  for (let t = 0; t < 0.6; t += dt) r.step(dt);
  return { jump: r.jump, jumpAt: r.jumpAt };
}
