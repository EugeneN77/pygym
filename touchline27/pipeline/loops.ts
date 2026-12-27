/** Cuts motion capture into seamless loops and packs them. */
import { readFile } from 'node:fs/promises';
import { BONE, BONES } from '../src/anim/skeleton';
import { writePack, type TypedArray } from '../src/core/pack';
import { parseBvh, qinv, qmul, qslerp, type Quat, type Vec3 } from './bvh';
import { curlFingers, placeBone, retarget, type Motion, type Rig } from './retarget';
import { fetchSource, type CmuClip } from './sources';

const FPS = 60;
const IDLE_SECONDS = 5;

/** Balls of the feet rest this far ahead of the hips when standing, in metres. */
const STANCE_AHEAD = 0.05;

/** Source frames. For moving loops: a left landing, the right landing after it, the next left landing. */
interface Cut { name: string; source: CmuClip; speed: number; from: number; middle?: number; to: number; curl: number }
interface MovingCut extends Cut { middle: number }

const CUTS: Cut[] = [
  { name: 'idle', source: '111_28', speed: 0, from: 780, to: 1060, curl: 0.45 },
  { name: 'walk', source: '07_01', speed: 1.5, from: 68, middle: 133, to: 199, curl: 0.45 },
  { name: 'jog', source: '35_17', speed: 3.5, from: 34, middle: 79, to: 124, curl: 0.75 },
  { name: 'run', source: '102_10', speed: 5.5, from: 16, middle: 54, to: 93, curl: 0.8 },
];

interface Loop { rot: Quat[][]; root: Vec3[] }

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

/** A foot is down while its ball is close to the ground and moving back with it. */
function contacts(loop: Loop, rig: Rig, speed: number): boolean[] {
  const n = loop.rot.length, toe = loop.rot.map((q, f) => placeBone(rig, q, loop.root[f], BONE.toeL));
  const lowest = Math.min(...toe.map(p => p[1]));
  return toe.map((p, f) => {
    const a = toe[(f + n - 1) % n], b = toe[(f + 1) % n], dt = 2 / FPS;
    const slip = Math.hypot((b[0] - a[0]) / dt, (b[2] - a[2]) / dt - speed, (b[1] - a[1]) / dt);
    return p[1] < lowest + 0.05 && slip < 0.4 * speed;
  });
}

function movingLoop(m: Motion, cut: MovingCut, rig: Rig): Loop & { contact: Uint8Array } {
  const half = cut.middle - cut.from, whole = cut.to - cut.from;
  const travel = Math.hypot(m.root[whole][0] - m.root[0][0], m.root[whole][2] - m.root[0][2]);
  const frames = 2 * Math.round(travel / cut.speed * FPS / 2);
  const loop = symmetrise(close(m, frames, u => (u < 0.5 ? u * 2 * half : half + (u - 0.5) * 2 * (whole - half))));

  const down = contacts(loop, rig, cut.speed);
  const start = down.findIndex((d, f) => d && !down[(f + frames - 1) % frames]);
  const planted = down.flatMap((d, f) => (d ? [placeBone(rig, loop.rot[f], loop.root[f], BONE.toeL)[1]] : []));
  const lift = toeHeight(rig) - planted.reduce((s, y) => s + y, 0) / planted.length;
  const turn = <T>(a: T[]) => a.map((_, f) => a[(f + start) % frames]);
  const contact = new Uint8Array(frames * 2);
  for (let f = 0; f < frames; f++) {
    contact[f * 2] = Number(down[(f + start) % frames]);
    contact[f * 2 + 1] = Number(down[(f + start + frames / 2) % frames]);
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

export async function packClips(rig: Rig): Promise<Uint8Array> {
  const arrays: Record<string, TypedArray> = {}, clips: object[] = [];
  for (const cut of CUTS) {
    const bvh = parseBvh(await readFile(await fetchSource(`cmu/${cut.source}`), 'utf8'));
    const moves = cut.middle !== undefined;
    const motion = retarget(bvh, rig, cut.from, cut.to, moves ? 'travel' : 'hips');
    curlFingers(motion, rig, cut.curl);
    const loop = moves ? movingLoop(motion, cut as MovingCut, rig) : standingLoop(motion, IDLE_SECONDS, rig);
    const frames = loop.rot.length;
    clips.push({ name: cut.name, frames, speed: cut.speed, cycle: cut.speed * frames / FPS });
    arrays[`${cut.name}.rot`] = Float32Array.from(loop.rot.flat(2));
    arrays[`${cut.name}.root`] = Float32Array.from(loop.root.flat());
    arrays[`${cut.name}.contact`] = loop.contact;
  }
  return writePack({ fps: FPS, clips }, arrays);
}
