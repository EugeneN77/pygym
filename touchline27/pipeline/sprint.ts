/** Makes faster running out of the captured run: legs from sprint mechanics, everything above from the actor. */
import { BONE } from '../src/anim/skeleton';
import { bendLimb } from '../src/anim/reach';
import { qaxis, qinv, qmul, qslerp, type Quat, type Vec3 } from './bvh';
import type { Loop } from './loops';
import type { RigBody, Shape } from './moves/body';
import { ease } from './moves/take';

const RAD = Math.PI / 180, X: Vec3 = [1, 0, 0];

export interface GaitTarget {
  speed: number;
  stepsPerSecond: number;
  /** Seconds each foot is on the ground. */
  contact: number;
  /** Lean of the trunk, degrees. */
  leanDeg: number;
  /** Greatest bend of the knee behind the body, degrees. */
  kneeDeg: number;
  /** How high the thigh comes up in front, degrees from hanging down. */
  thighDeg: number;
  /** How much further the arms swing than in the captured run. */
  arms: number;
}

const FRAMES = 48;

/** A smooth curve through points round a loop: [share of the loop, value]. */
function round(points: [number, number][]): (u: number) => number {
  const n = points.length, at = (i: number): [number, number] => {
    const k = ((i % n) + n) % n;
    return [points[k][0] + Math.floor(i / n), points[k][1]];
  };
  const slope = (i: number) => { const [a, x] = at(i - 1), [b, y] = at(i + 1); return (y - x) / (b - a); };
  return u => {
    const w = u - Math.floor(u);
    let i = n - 1;
    while (i > 0 && points[i][0] > w) i--;
    if (points[i][0] > w) i--; // before the first point: carry over from the last
    const [a, x] = at(i), [b, y] = at(i + 1), h = b - a, t = (w - a) / h;
    return x * (1 + 2 * t) * (1 - t) ** 2 + slope(i) * h * t * (1 - t) ** 2 + y * t * t * (3 - 2 * t) + slope(i + 1) * h * t * t * (t - 1);
  };
}

const average = (qs: Quat[]): Quat => {
  const sum = [0, 0, 0, 0];
  for (const q of qs) { const s = q.reduce((d, x, c) => d + x * qs[0][c], 0) < 0 ? -1 : 1; q.forEach((x, c) => { sum[c] += x * s; }); }
  const n = Math.hypot(...sum);
  return sum.map(x => x / n) as Quat;
};
/** The same turn, `k` times as large. */
const scaled = (q: Quat, k: number): Quat => {
  const w = q[3] < 0 ? -1 : 1, s = Math.hypot(q[0], q[1], q[2]);
  if (s < 1e-9) return q;
  return qaxis([q[0] * w / s, q[1] * w / s, q[2] * w / s], 2 * Math.atan2(s, q[3] * w) * k);
};

const leanOf = ({ p }: Shape) => Math.atan2(p[BONE.pelvis * 3 + 2] - p[BONE.neck1 * 3 + 2], p[BONE.neck1 * 3 + 1] - p[BONE.pelvis * 3 + 1]);
const stand = (body: RigBody, l: Loop, f: number) => body.stand(Float64Array.from(l.rot[f].flat()), l.root[f]);
const mean = (n: number, get: (f: number) => number) => { let s = 0; for (let f = 0; f < n; f++) s += get(f); return s / n; };
const pitchOf = ({ q }: Shape, b: number) => { const [x, y, z, w] = q.subarray(b * 4, b * 4 + 4); return Math.atan2(-2 * (y * z + w * x), 1 - 2 * (x * x + z * z)); };

/** Straightens or bends the back to an average lean, keeping the eyes level and the arms where they swing. */
export function setLean(l: Loop, body: RigBody, degrees: number): void {
  const n = l.rot.length, turn = (bones: string[], by: number) => {
    for (const frame of l.rot) for (const b of bones) frame[BONE[b]] = qmul(qaxis(X, by / bones.length), frame[BONE[b]]);
  };
  let total = 0;
  for (let k = 0; k < 4; k++) {
    const over = mean(n, f => leanOf(stand(body, l, f))) - degrees * RAD;
    turn(['spine1', 'spine2', 'spine3'], over * 1.3); total += over * 1.3;
  }
  turn(['upperArmL', 'upperArmR'], -total * 0.6);
  turn(['neck1', 'neck2', 'head'], mean(n, f => pitchOf(stand(body, l, f), BONE.head)) - 2 * RAD);
}

export function makeFaster(run: Loop, target: GaitTarget, body: RigBody): Loop & { contact: Uint8Array } {
  const { speed, contact, stepsPerSecond, kneeDeg: K, thighDeg: T } = target, period = 2 / stepsPerSecond, s = contact / period;
  const n = run.rot.length, { bind } = body.rig, L = body.legLength;

  // Everything above the legs keeps the actor's rhythm, with the middle of each step at the same moment.
  const middle = 0.105 - s / 2, whole: Loop = { rot: [], root: [] };
  const means = run.rot[0].map((_, i) => average(run.rot.map(f => f[i])));
  const size: Record<string, number> = { pelvis: 1.1, spine1: 1.1, spine2: 1.1, spine3: 1.1, spine4: 1.1, upperArmL: target.arms, upperArmR: target.arms, foreArmL: 0.6, foreArmR: 0.6, clavicleL: 1.3, clavicleR: 1.3 };
  const names = Object.entries(size).map(([b, k]) => [BONE[b], k] as const);
  for (let f = 0; f < FRAMES; f++) {
    const u = (f / FRAMES + middle + 1) % 1 * n, a = Math.floor(u) % n, b = (a + 1) % n, t = u - Math.floor(u);
    const rot = run.rot[a].map((q, i) => qslerp(q, run.rot[b][i], t));
    for (const [i, k] of names) rot[i] = qmul(means[i], scaled(qmul(qinv(means[i]), rot[i]), k));
    whole.rot.push(rot);
    whole.root.push([0, 1, 2].map(c => run.root[a][c] * (1 - t) + run.root[b][c] * t) as Vec3);
  }
  setLean(whole, body, target.leanDeg);

  // The leg in the air, as angles: thigh from hanging down (forwards positive) and bend of the knee.
  const thigh = round([[0, 27], [s, -24], [s + 0.07, -29], [0.5, 14], [0.6, T * 0.76], [0.7, T], [0.8, T * 0.93], [0.91, 44]]);
  const knee = round([[0, 18], [s, 24], [s + 0.05, 44], [0.37, K * 0.7], [0.45, K * 0.94], [0.52, K], [0.6, K * 0.9], [0.7, K * 0.67], [0.82, 54], [0.92, 33]]);
  // How far the heel is up from flat, for the foot on the ground, and the ankle's bend for the foot in the air.
  const heel = (u: number) => (u < s * 0.45 ? 9 - 5 * u / (s * 0.45) : 4 + 60 * ((u - s * 0.45) / (s * 0.55)) ** 1.5);
  const ankle = round([[0, -8], [s, -24], [s + 0.12, -26], [0.5, -6], [0.7, 6], [0.9, 2]]);

  // On the ground the ball of the foot moves straight back at the speed of the run.
  const front = speed * contact * 0.475, ballY = body.ground, x = 0.055;
  const foot = [0, 1, 2].map(c => bind[BONE.toeL * 3 + c] - bind[BONE.footL * 3 + c]), long = Math.hypot(foot[1], foot[2]), droop = Math.atan2(-foot[1], -foot[2]);
  const overBall = (pitch: number): [number, number] => [long * Math.sin(droop + pitch * RAD), long * Math.cos(droop + pitch * RAD)]; // up, back
  const ground = (u: number) => { const [up, back] = overBall(heel(u)); return { y: ballY + up, z: -front + speed * period * u + back }; };

  // Hips as high as the leg allows as the foot leaves, lowest in mid-step.
  const hip = (shape: Shape) => [shape.p[BONE.thighL * 3 + 1], shape.p[BONE.thighL * 3 + 2]];
  const bob = 0.017, rise = (u: number) => -bob * Math.cos(4 * Math.PI * (u - s * 0.55));
  whole.root = whole.root.map((r, f) => [r[0] * 0.7, rise(f / FRAMES), r[2] * 0.6]);
  let height = Infinity;
  for (let f = 0; f <= Math.ceil(s * FRAMES); f++) {
    const u = Math.min(s, f / FRAMES), at = ground(u), [y, z] = hip(stand(body, whole, f)), reach = L * (u > s * 0.8 ? 0.998 : 0.97);
    height = Math.min(height, at.y + Math.sqrt(reach * reach - (at.z - z) ** 2) - y);
  }
  whole.root = whole.root.map(r => [r[0], r[1] + height, r[2]]);

  const TOE_BEND = 50; // as far as toes bend back at push-off, let go again over the next fifth of a stride
  const upper = body.legs[0].upper, lower = body.legs[0].lower, end = body.legs[0].end, toe = BONE.toeL;
  const thighLong = Math.hypot(...[0, 1, 2].map(c => bind[lower * 3 + c] - bind[upper * 3 + c])), shin = L - thighLong;
  const free = (u: number, f: number) => { // where the angles alone would put the ankle
    const [y, z] = hip(stand(body, whole, f)), a = thigh(u) * RAD, b = a - knee(u) * RAD;
    return { y: y - thighLong * Math.cos(a) - shin * Math.cos(b), z: z - thighLong * Math.sin(a) - shin * Math.sin(b), shank: b / RAD };
  };
  const leave = ground(s), land = ground(0), freeLeave = free(s, Math.round(s * FRAMES)), freeLand = free(1, 0);
  const legs: Quat[][] = [], flag: number[] = [], half = FRAMES / 2;
  for (let f = 0; f < FRAMES; f++) {
    const u = f / FRAMES, down = u < s - 1e-9, shape = stand(body, whole, f), { q, p } = shape;
    let at: { y: number; z: number }, pitch: number;
    if (down) { at = ground(u); pitch = heel(u); } else {
      const w = (u - s) / (1 - s), a = (1 - w) ** 3 * (1 + 3 * w), b = w ** 3 * (4 - 3 * w), air = free(u, f);
      at = { y: air.y + (leave.y - freeLeave.y) * a + (land.y - freeLand.y) * b, z: air.z + (leave.z - freeLeave.z) * a + (land.z - freeLand.z) * b };
      // Shank swung back and toes pointed both tip the toe down.
      pitch = -air.shank - ankle(u);
      pitch += (heel(s) - (-freeLeave.shank - ankle(s))) * a + (heel(0) - (-freeLand.shank - ankle(1))) * b;
    }
    const side = down ? 1 : 1 - 0.35 * Math.sin(Math.PI * (u - s) / (1 - s));
    // Start from a leg that swings straight ahead, so the knee does not splay.
    const lift = thigh(u) * RAD, outward = qaxis([0, 1, 0], 0.05);
    q.set(qmul(outward, qaxis(X, lift)), upper * 4); q.set(qmul(outward, qaxis(X, lift - knee(u) * RAD)), lower * 4);
    body.hang(q, p, lower); body.hang(q, p, end);
    bendLimb(q, p, bind, body.legs[0], -x * side, at.y, at.z);
    const footTurn = qmul(qaxis([0, 1, 0], 0.06), qaxis(X, -pitch * RAD)), bent = down ? Math.min(TOE_BEND, Math.max(0, pitch)) : Math.min(TOE_BEND, heel(s)) * (1 - ease((u - s) / 0.24));
    const world = (i: number) => [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]] as Quat;
    const parts: Quat[] = [];
    parts[0] = qmul(qinv(world(BONE.pelvis)), world(upper)); parts[1] = qmul(qinv(world(upper)), world(lower));
    parts[2] = qmul(qinv(world(lower)), footTurn); parts[3] = qaxis(X, bent * RAD);
    legs.push(parts); flag.push(Number(down));
  }
  // The other leg does the same half a stride later, mirrored.
  const out: Loop & { contact: Uint8Array } = { rot: whole.rot, root: whole.root, contact: new Uint8Array(FRAMES * 2) };
  for (let f = 0; f < FRAMES; f++) {
    [upper, lower, end, toe].forEach((b, k) => { out.rot[f][b] = legs[f][k]; });
    [body.legs[1].upper, body.legs[1].lower, body.legs[1].end, BONE.toeR].forEach((b, k) => {
      const o = legs[(f + half) % FRAMES][k];
      out.rot[f][b] = [o[0], -o[1], -o[2], o[3]];
    });
    out.contact[f * 2] = flag[f]; out.contact[f * 2 + 1] = flag[(f + half) % FRAMES];
  }
  return out;
}
