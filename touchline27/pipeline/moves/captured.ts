/** One-shot moves cut from motion capture. */
import { readFile } from 'node:fs/promises';
import { timing } from '../../src/config/timing';
import { BONE } from '../../src/anim/skeleton';
import { parseBvh, type Bvh, type Quat } from '../bvh';
import { retarget } from '../retarget';
import { fetchSource, type MotionId } from '../sources';
import type { RigBody } from './body';
import type { BuiltMove } from './pack';
import { clean, heading, join, mirrorTake, resample, shapeAt, shiftTake, standingHips, standUp, tameWrists, travel, turnTake, type Take } from './take';

const files = new Map<string, Promise<Bvh>>();
const open = (id: MotionId) => {
  if (!files.has(id)) files.set(id, fetchSource(id).then(p => readFile(p, 'utf8')).then(parseBvh));
  return files.get(id)!;
};

/** A stretch of a recording at 60 fps, played over `seconds`, before any clean-up. */
export async function capture(body: RigBody, id: MotionId, from: number, to: number, seconds: number, curl = 0.3, at: (u: number) => number = u => u): Promise<Take> {
  const motion = retarget(await open(id), body.rig, from, to, 'hips');
  return tameWrists(resample(motion, seconds, u => at(u) * (to - from), [curl, curl]));
}

/** Turns a take so that the player ends (or begins) facing straight ahead. */
export function faceAhead(t: Take, frame: number): Take { turnTake(t, -heading(t.rot[frame])); return t; }
/** Turns a take so that the path between two moments runs straight ahead. */
export function runAhead(t: Take, from: number, to: number): Take {
  const dx = t.root[to][0] - t.root[from][0], dz = t.root[to][2] - t.root[from][2];
  turnTake(t, -Math.atan2(dx, -dz)); return t;
}

/** How the players stand at rest. */
export async function standing(body: RigBody): Promise<{ pose: Quat[]; height: number }> {
  const t = faceAhead(await capture(body, 'cmu/111_28', 780, 800, 0.1), 0);
  const { p } = shapeAt(body, t, 0);
  return { pose: t.rot[0], height: t.root[0][1] - (p[BONE.toeL * 3 + 1] + p[BONE.toeR * 3 + 1]) / 2 + body.ground };
}

export async function capturedMoves(body: RigBody): Promise<BuiltMove[]> {
  const out: BuiltMove[] = [], hips = standingHips(body), { pose, height } = await standing(body);
  const add = (id: BuiltMove['id'], blend: BuiltMove['blend'], take: Take, marks: Record<string, number> = {}) => out.push({ id, part: 'full', blend, marks, take });

  /** `wait` keeps the player flat on the ground for that share of the move. */
  const rise = async (seconds: number, wait = 0) => capture(body, 'cmu/139_16', 205, 394, seconds, 0.15, u => Math.min(1, Math.max(0, u - wait) / (0.88 - wait)));
  const last = (t: Take) => t.rot.length - 1;
  const lie = (t: Take) => {
    faceAhead(t, last(t)); shiftTake(t, -t.root[last(t)][0], -t.root[last(t)][2]);
    clean(t, body, { hands: true, lies: true, footHeight: 0.07, footSpeed: 0.8 }); standUp(t, body, pose, height, 0.45);
    return travel(t, { hips });
  };
  add('getUpFront', 'getUp', lie(await rise(timing.getUpFront)));
  // The sit-up and turn onto the knees is quicker than in the recording, the push up to the feet close to real time.
  add('getUpBack', 'getUp', lie(await capture(body, 'cmu/140_09', 110, 545, timing.getUpBack, 0.15, u => u + 0.05 * Math.sin(Math.PI * u))));
  // From the side: roll onto the front, then push up. The roll is the fade between the two lying poses.
  const still = 0.05, roll = 0.35;
  const side = await capture(body, 'cmu/139_18', 130, 134, still + roll, 0.15);
  const left = lie(join(side, await rise(timing.getUpSide - still, 0.15), roll, true));
  add('getUpLeft', 'getUp', left);
  add('getUpRight', 'getUp', mirrorTake(left));

  /** Goes dead straight, so that the player covers the same ground whichever foot they begin on. */
  const eitherFoot = (id: BuiltMove['id'], take: Take) => {
    take.travel = take.travel.map(([, z]) => [0, z, 0]);
    add(id, 'run', take); out.push({ id, track: 'mirror', part: 'full', blend: 'run', marks: {}, take: mirrorTake(take) });
  };
  const stop = await capture(body, 'cmu/127_17', 14, 140, 0.8);
  eitherFoot('stop', travel(clean(runAhead(stop, 0, 20), body), { hips }));
  const start = await capture(body, 'cmu/127_17', 244, 356, 0.85);
  eitherFoot('start', travel(clean(runAhead(start, 20, last(start)), body), { hips }));
  return out;
}
