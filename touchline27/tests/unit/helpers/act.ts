/** Plays moves on the runner and compares what the body does. */
import type { AgentState } from '../../../src/anim/animator';
import type { Move, MoveId, MoveSet } from '../../../src/anim/moves';
import { loadMoves } from '../../../src/anim/moves';
import { BONE, BONES, LEVEL_BONES } from '../../../src/anim/skeleton';
import { encodeMoves } from '../../../pipeline/moves/pack';
import { qaxis, qmul, type Quat } from '../../../pipeline/bvh';
import { ease } from '../../../pipeline/moves/take';
import { body, DEG, moves, type V } from './human';
import { loop } from './gait';
import { Run } from './run';

export const LEG_BONES = BONES.map((b, i) => ({ b, i })).filter(({ b }) => /^(pelvis|thigh|calf|foot|toe)/.test(b.name)).map(({ i }) => i);

let celebration: MoveSet | null = null;
/** The real moves, with a stand-in for `celebrate1` until it exists: both arms go up over 0.4 s. */
export function withCelebration(): MoveSet {
  if (moves.has('celebrate1')) return moves;
  if (celebration) return celebration;
  const idle = loop('idle'), frames = 73;
  const stand = BONES.map((_, i) => [...idle.rot.subarray(i * 4, i * 4 + 4)] as Quat), root = [...idle.root.subarray(0, 3)] as V;
  const rot = Array.from({ length: frames }, (_, f) => {
    const up = ease(f / 24), frame = stand.slice();
    frame[BONE.upperArmL] = qmul(qaxis([0, 0, 1], -2.3 * up), stand[BONE.upperArmL]);
    frame[BONE.upperArmR] = qmul(qaxis([0, 0, 1], 2.3 * up), stand[BONE.upperArmR]);
    return frame;
  });
  const extra = loadMoves(encodeMoves([{ id: 'celebrate1', part: 'upper', blend: 'run', marks: {}, take: {
    rot, root: rot.map(() => root), curl: rot.map(() => [0.3, 0.3]), contact: rot.map(() => [true, true]), travel: rot.map(() => [0, 0, 0]),
  } }], body).slice().buffer as ArrayBuffer);
  return celebration = { has: (id, track) => extra.has(id, track) || moves.has(id, track), get: (id, track) => (extra.has(id, track) ? extra : moves).get(id, track) };
}

export const running = (speed: number) => new Run({ speed }, 1, withCelebration()).go(1);
export const moving = (state: Partial<AgentState>) => new Run(state, 1, withCelebration()).go(1);
/** Carries the player along with a whole-body move, as the game does. */
export function follow(m: Move, from: number, to: number, a: AgentState): void {
  const at = (t: number) => {
    const f = Math.min(m.frames - 1, Math.max(0, t * 60)), i = Math.floor(f), j = Math.min(m.frames - 1, i + 1);
    return [0, 1, 2].map(c => m.travel[i * 3 + c] * (1 - f + i) + m.travel[j * 3 + c] * (f - i));
  };
  const b = at(from), e = at(to), dx = e[0] - b[0], dz = e[1] - b[1], h = a.heading - b[2];
  a.x += dx * Math.cos(h) - dz * Math.sin(h); a.z += dx * Math.sin(h) + dz * Math.cos(h); a.heading += e[2] - b[2];
}
/** Steps on, carried by whatever whole-body move is playing. */
export function advance(r: Run, seconds: number, hz = 60, drive?: (t: number, a: AgentState) => void): Run {
  for (let i = 0; i < Math.round(seconds * hz); i++) r.step(1 / hz, drive);
  return r;
}
export function playFrom(id: MoveId, at: number, steps: number[]): Run {
  const r = new Run({ speed: 0 }, 1, withCelebration()).go(0.5);
  r.a.x = 0; r.a.z = 0;
  r.animator.play(0, id, { at });
  const m = withCelebration().get(id);
  let t = at;
  follow(m, 0, at, r.a);
  for (const dt of steps) { follow(m, t, t + dt, r.a); t += dt; r.animator.update(dt, [r.a]); }
  return r;
}
export const playFor = (id: MoveId, steps: number[]) => playFrom(id, 0, steps);

export function joint(r: Run, name: string): V {
  const p = new Float32Array(3);
  r.animator.jointWorld(0, BONE[name], p);
  return [p[0], p[1], p[2]];
}
export const handAt = (r: Run, s: 'L' | 'R') => joint(r, `hand${s}`);
export const shoulderAt = (r: Run, s: 'L' | 'R') => joint(r, `upperArm${s}`);
export const gap3 = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const relative = (r: Run, i: number): V => { const p = joint(r, BONES[i].name); return [p[0] - r.a.x, p[1], p[2] - r.a.z]; };

/** Largest distance between the same joints of two players, metres, relative to where each stands. */
export const poseGap = (a: Run, b: Run) => Math.max(...LEVEL_BONES[2].map(i => gap3(relative(a, i), relative(b, i))));
export function largestGap(a: Run, b: Run, bones: number[], seconds: number): number {
  let worst = 0;
  for (let i = 0; i < seconds * 60; i++) { a.step(1 / 60); b.step(1 / 60); for (const n of bones) worst = Math.max(worst, gap3(relative(a, n), relative(b, n))); }
  return worst;
}
export function largestJump(r: Run, seconds: number, drive?: (t: number, a: AgentState) => void): number {
  r.maxJointStepDeg = 0; r.maxFootSlide = 0; r.time = 0;
  advance(r, seconds, 60, drive);
  if (r.anyNaN) throw new Error('the pose holds something that is not a number');
  return r.maxJointStepDeg;
}
export function footSlip(r: Run, seconds: number): number { r.maxFootSlide = 0; r.lowestToe = 9; r.highestPlant = 0; return advance(r, seconds).maxFootSlide; }

/** Where the face points: yaw to the right of the player's heading, pitch upwards, degrees. */
export function headAngles(r: Run) {
  const o = new Float64Array(7);
  r.animator.bone(0, BONE.head, o);
  const [x, y, z, w] = o.slice(3), ahead = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
  const yaw = (Math.atan2(ahead[0], -ahead[2]) - r.a.heading) * DEG;
  return { yaw: yaw - 360 * Math.round(yaw / 360), pitch: Math.asin(ahead[1]) * DEG };
}
/** Bend of each knee and elbow, from the angle at the middle joint. Negative when a knee points backwards. */
export function bendsNow(r: Run): Record<'calfL' | 'calfR' | 'foreArmL' | 'foreArmR', number> {
  const angle = (a: string, b: string, c: string) => {
    const [p, q, s] = [joint(r, a), joint(r, b), joint(r, c)], u = [0, 1, 2].map(k => q[k] - p[k]), v = [0, 1, 2].map(k => s[k] - q[k]);
    return Math.acos(Math.min(1, u.reduce((d, x, k) => d + x * v[k], 0) / Math.hypot(...u) / Math.hypot(...v))) * DEG;
  };
  const knee = (s: string) => {
    const o = new Float64Array(7), h = joint(r, `thigh${s}`), k = joint(r, `calf${s}`), f = joint(r, `foot${s}`);
    r.animator.bone(0, BONE[`thigh${s}`], o);
    const [x, y, z, w] = o.slice(3), ahead = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
    const out = [0, 1, 2].reduce((d, c) => d + ahead[c] * (k[c] - (h[c] + f[c]) / 2), 0);
    return angle(`thigh${s}`, `calf${s}`, `foot${s}`) * (out < -0.01 ? -1 : 1);
  };
  return { calfL: knee('L'), calfR: knee('R'), foreArmL: angle('upperArmL', 'foreArmL', 'handL'), foreArmR: angle('upperArmR', 'foreArmR', 'handR') };
}
