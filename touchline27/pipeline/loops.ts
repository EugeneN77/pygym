/** Cuts motion capture into seamless loops and packs them. */
import { readFile } from 'node:fs/promises';
import { BONE, BONES } from '../src/anim/skeleton';
import { writePack, type TypedArray } from '../src/core/pack';
import { parseBvh, qaxis, qbetween, qinv, qmul, qrotate, qslerp, type Quat, type Vec3 } from './bvh';
import { curlFingers, placeBone, retarget, type Motion, type Rig } from './retarget';
import type { RigBody } from './moves/body';
import { handsOnHips } from './moves/mood';
import { fetchSource, type MotionId } from './sources';
import { makeFaster, setLean, type GaitTarget } from './sprint';

const FPS = 60;
const IDLE_SECONDS = 5;
/** The stillest two seconds of the ready stance. */
const READY = 676;

/** Balls of the feet rest this far ahead of the hips when standing, in metres. */
const STANCE_AHEAD = 0.05;

/**
 * Source frames. For moving loops: a left landing, the right landing after it, the next left landing.
 * `way` is the direction of travel seen by the player: forwards unless stated.
 */
interface Cut { name: string; source: MotionId; speed: number; from: number; middle?: number; to: number; curl: number; way?: Way; leanDeg?: number; gaze?: Gaze }
/** Where a player looks on average, and how much of the captured looking around stays. */
interface Gaze { upDeg: number; keep: number }
interface MovingCut extends Cut { middle: number }
type Way = 'forward' | 'right' | 'back';
const AHEAD: Record<Way, [number, number]> = { forward: [0, -1], right: [1, 0], back: [0, 1] };

const CUTS: Cut[] = [
  { name: 'idle', source: 'cmu/111_28', speed: 0, from: 780, to: 1060, curl: 0.45, gaze: { upDeg: -2, keep: 0.8 } },
  { name: 'walk', source: 'cmu/07_01', speed: 1.5, from: 68, middle: 133, to: 199, curl: 0.45 },
  { name: 'jog', source: 'cmu/35_17', speed: 3.5, from: 34, middle: 79, to: 124, curl: 0.75, leanDeg: 10 },
  { name: 'run', source: 'cmu/102_10', speed: 5.5, from: 16, middle: 54, to: 93, curl: 0.8, leanDeg: 13 },
  { name: 'idleReady', source: 'cmu/77_03', speed: 0, from: READY, to: READY + 240, curl: 0.3, gaze: { upDeg: -6, keep: 0.35 } },
  { name: 'shuffleR', source: 'style/Neutral_SR', speed: 1.65, from: 2722, middle: 2734, to: 2760, curl: 0.3, way: 'right', gaze: { upDeg: -4, keep: 1 } },
  { name: 'backpedal', source: 'style/Neutral_BR', speed: 1.45, from: 510, middle: 530, to: 549, curl: 0.3, way: 'back', gaze: { upDeg: -4, keep: 1 } },
];

/** Beyond the captured run. */
const FASTER: Record<'fast' | 'sprint', GaitTarget> = {
  fast: { speed: 7.5, stepsPerSecond: 3.75, contact: 0.133, leanDeg: 7, kneeDeg: 115, thighDeg: 66, arms: 1.25 },
  sprint: { speed: 9.5, stepsPerSecond: 4.4, contact: 0.103, leanDeg: 8, kneeDeg: 125, thighDeg: 76, arms: 1.45 },
};

export interface Loop { rot: Quat[][]; root: Vec3[] }

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function sample(m: Motion, frame: number): { rot: Quat[]; root: Vec3 } {
  const a = Math.min(m.rot.length - 1, Math.max(0, Math.floor(frame))), b = Math.min(m.rot.length - 1, a + 1), t = frame - a;
  return { rot: m.rot[a].map((q, i) => qslerp(q, m.rot[b][i], t)), root: lerp(m.root[a], m.root[b], t) };
}

/** Resamples to `frames` and spreads the mismatch between the two ends over the whole loop. */
function close(m: Motion, frames: number, timing: (u: number) => number): Loop {
  const first = sample(m, timing(0)), last = sample(m, timing(1));
  const fix = first.rot.map((q, i) => qmul(qinv(last.rot[i]), q));
  const loop: Loop = { rot: [], root: [] };
  for (let f = 0; f < frames; f++) {
    const u = f / frames, s = sample(m, timing(u));
    loop.rot.push(s.rot.map((q, i) => qmul(q, qslerp([0, 0, 0, 1], fix[i], u))));
    loop.root.push(s.root.map((x, k) => x - (last.root[k] - first.root[k]) * u) as Vec3);
  }
  return loop;
}

const MIRROR = BONES.map(b => BONE[b.name.replace(/[LR]$/, s => (s === 'L' ? 'R' : 'L'))] ?? BONE[b.name]);

/** Averages a loop with its own mirror image half a cycle later, so both sides step alike. */
function symmetrise(loop: Loop): Loop {
  const n = loop.rot.length, half = n / 2;
  const cx = loop.root.reduce((s, r) => s + r[0], 0) / n, cz = loop.root.reduce((s, r) => s + r[2], 0) / n;
  return {
    rot: loop.rot.map((frame, f) => frame.map((q, i) => {
      const o = loop.rot[(f + half) % n][MIRROR[i]];
      return qslerp(q, [o[0], -o[1], -o[2], o[3]], 0.5);
    })),
    root: loop.root.map((r, f) => {
      const o = loop.root[(f + half) % n];
      return [(r[0] - cx - (o[0] - cx)) / 2, (r[1] + o[1]) / 2, (r[2] + o[2]) / 2 - cz];
    }),
  };
}

const toeHeight = (rig: Rig) => rig.bind[BONE.toeL * 3 + 1];

/** A foot is down while its ball is close to the ground and the ground carries it along. */
function contacts(loop: Loop, rig: Rig, speed: number, [ax, az]: [number, number], bone: number): boolean[] {
  const n = loop.rot.length, toe = loop.rot.map((q, f) => placeBone(rig, q, loop.root[f], bone));
  const lowest = Math.min(...toe.map(p => p[1]));
  return toe.map((p, f) => {
    const a = toe[(f + n - 1) % n], b = toe[(f + 1) % n], dt = 2 / FPS;
    const slip = Math.hypot((b[0] - a[0]) / dt + ax * speed, (b[2] - a[2]) / dt + az * speed, (b[1] - a[1]) / dt);
    return p[1] < lowest + 0.05 && slip < 0.4 * speed;
  });
}

function movingLoop(m: Motion, cut: MovingCut, rig: Rig): Loop & { contact: Uint8Array } {
  const half = cut.middle - cut.from, whole = cut.to - cut.from, way = cut.way ?? 'forward', ahead = AHEAD[way];
  const travel = Math.hypot(m.root[whole][0] - m.root[0][0], m.root[whole][2] - m.root[0][2]);
  const frames = 2 * Math.round(travel / cut.speed * FPS / 2);
  let loop: Loop, left: boolean[], right: boolean[];
  if (way === 'right') { // one foot leads and the other follows, so the two sides stay different
    loop = close(m, frames, u => u * whole);
    const middle = [0, 1, 2].map(c => loop.root.reduce((s, r) => s + r[c], 0) / frames);
    loop.root = loop.root.map(r => [r[0] - middle[0], r[1], r[2] - middle[2]]);
    left = contacts(loop, rig, cut.speed, ahead, BONE.toeL); right = contacts(loop, rig, cut.speed, ahead, BONE.toeR);
  } else {
    loop = symmetrise(close(m, frames, u => (u < 0.5 ? u * 2 * half : half + (u - 0.5) * 2 * (whole - half))));
    left = contacts(loop, rig, cut.speed, ahead, BONE.toeL); right = left.map((_, f) => left[(f + frames / 2) % frames]);
  }
  const start = left.findIndex((d, f) => d && !left[(f + frames - 1) % frames]);
  const planted = left.flatMap((d, f) => (d ? [placeBone(rig, loop.rot[f], loop.root[f], BONE.toeL)[1]] : []));
  const lift = toeHeight(rig) - planted.reduce((s, y) => s + y, 0) / planted.length;
  const turn = <T>(a: T[]) => a.map((_, f) => a[(f + start) % frames]);
  const contact = new Uint8Array(frames * 2);
  for (let f = 0; f < frames; f++) {
    contact[f * 2] = Number(left[(f + start) % frames]);
    contact[f * 2 + 1] = Number(right[(f + start) % frames]);
  }
  return { rot: turn(loop.rot), root: turn(loop.root).map(r => [r[0], r[1] + lift, r[2]]), contact };
}

/** A still stretch played forwards and back with a gentle ease, so there is no seam and the feet stay put. */
function standingLoop(m: Motion, seconds: number, rig: Rig): Loop & { contact: Uint8Array } {
  const frames = seconds * FPS, last = m.rot.length - 1;
  const loop = close(m, frames, u => last * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)));
  const toes = loop.rot.map((q, f) => [BONE.toeL, BONE.toeR].map(b => placeBone(rig, q, loop.root[f], b)));
  const mean = (get: (t: Vec3[]) => number) => toes.reduce((s, t) => s + get(t), 0) / frames;
  const x = mean(t => (t[0][0] + t[1][0]) / 2), z = mean(t => (t[0][2] + t[1][2]) / 2), y = mean(t => (t[0][1] + t[1][1]) / 2);
  return {
    rot: loop.rot, contact: new Uint8Array(frames * 2).fill(1),
    root: loop.root.map(r => [r[0] - x, r[1] - y + toeHeight(rig), r[2] - z - STANCE_AHEAD]),
  };
}

const NECK = [BONE.neck1, BONE.neck2, BONE.head];

/** The people who were captured watched their feet or the room. Neck and head share what it takes to look ahead instead. */
function setGaze(loop: Loop, { upDeg, keep }: Gaze): void {
  const above = BONES[NECK[0]].parent, n = loop.rot.length;
  const spine = loop.rot.map(frame => { let q: Quat = [0, 0, 0, 1]; for (let b = above; b > 0; b = BONES[b].parent) q = qmul(frame[b], q); return q; });
  const ways = loop.rot.map((frame, f) => {
    const d = qrotate(NECK.reduce((q, b) => qmul(q, frame[b]), spine[f]), [0, 0, -1]);
    return { d, up: Math.asin(d[1]), right: Math.atan2(d[0], -d[2]) };
  });
  const up = ways.reduce((s, w) => s + w.up, 0) / n, right = ways.reduce((s, w) => s + w.right, 0) / n;
  loop.rot.forEach((frame, f) => {
    const u = upDeg * Math.PI / 180 + (ways[f].up - up) * keep, r = (ways[f].right - right) * keep;
    const turn = qbetween(ways[f].d, [Math.sin(r) * Math.cos(u), Math.sin(u), -Math.cos(r) * Math.cos(u)]);
    let was = spine[f], is = spine[f];
    NECK.forEach((b, k) => {
      was = qmul(was, frame[b]);
      const next = qmul(qslerp([0, 0, 0, 1], turn, (k + 1) / NECK.length), was);
      frame[b] = qmul(qinv(is), next); is = next;
    });
  });
}

const mirrorLoop = (loop: Loop & { contact: Uint8Array }): Loop & { contact: Uint8Array } => ({
  rot: loop.rot.map(frame => frame.map((_, i) => { const o = frame[MIRROR[i]]; return [o[0], -o[1], -o[2], o[3]] as Quat; })),
  root: loop.root.map(r => [-r[0], r[1], r[2]]),
  contact: loop.contact.map((_, i) => loop.contact[i ^ 1]),
});

export async function packClips(body: RigBody): Promise<Uint8Array> {
  const { rig } = body;
  const arrays: Record<string, TypedArray> = {}, clips: object[] = [];
  const add = (name: string, speed: number, loop: Loop & { contact: Uint8Array }, seconds = loop.rot.length / FPS) => {
    const frames = loop.rot.length;
    clips.push({ name, frames, speed, cycle: speed * seconds });
    arrays[`${name}.rot`] = Float32Array.from(loop.rot.flat(2));
    arrays[`${name}.root`] = Float32Array.from(loop.root.flat());
    arrays[`${name}.contact`] = loop.contact;
  };
  for (const cut of CUTS) {
    const bvh = parseBvh(await readFile(await fetchSource(cut.source), 'utf8'));
    const moves = cut.middle !== undefined, way = cut.way ?? 'forward';
    const motion = retarget(bvh, rig, cut.from, cut.to, moves ? 'travel' : 'hips', cut.source.startsWith('style') ? 'zero' : 'firstFrame');
    if (way !== 'forward') { // so far the travel points straight ahead
      const turn = qaxis([0, 1, 0], way === 'back' ? Math.PI : -Math.PI / 2);
      motion.root = motion.root.map(r => qrotate(turn, r));
      for (const frame of motion.rot) frame[BONE.pelvis] = qmul(turn, frame[BONE.pelvis]);
    }
    curlFingers(motion, rig, cut.curl);
    const loop = moves ? movingLoop(motion, cut as MovingCut, rig) : standingLoop(motion, IDLE_SECONDS, rig);
    if (cut.leanDeg !== undefined) setLean(loop, body, cut.leanDeg);
    if (cut.gaze) setGaze(loop, cut.gaze);
    add(cut.name, cut.speed, loop);
    if (cut.name === 'run') for (const [name, target] of Object.entries(FASTER)) add(name, target.speed, makeFaster(loop, target, body), 2 / target.stepsPerSecond);
    if (cut.name === 'idle') { const { rot, root } = handsOnHips(body, loop); add('idleHands', 0, { rot, root, contact: loop.contact }); }
    if (cut.name === 'shuffleR') add('shuffleL', cut.speed, mirrorLoop(loop));
  }
  return writePack({ fps: FPS, clips }, arrays);
}
