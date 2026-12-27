/** Getting past people: cuts and side-steps from recordings, the spin, the fends and the stumble keyed by hand. */
import { covered, type Pace } from '../../src/core/kickPath';
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import { capture, runAhead } from './captured';
import type { MotionId } from '../sources';
import type { BuiltMove } from './pack';
import { buildMove, curve, type Key, type Reach, type Step } from './poseKit';
import { clean, ease, mirrorTake, standingHips, travel, turnTake, warp, type Take } from './take';

const chest = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'chest', elbow, palm, fingers });
/** Arms on their way back to running. */
const LOOSE: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.27, -0.30, -0.27], [-0.35, -0.8, 0.6]), handR: chest([0.27, -0.30, -0.27], [0.35, -0.8, 0.6]) };

/** Values at source frames, as a smooth curve over the seconds of the move. */
const over = (from: number, rate: number, points: [frame: number, ...values: number[]][]) => {
  const c = curve(points.map(p => (p[0] - from) / rate), points.map(p => p.slice(1)));
  return (s: number) => c(s);
};
/** A stretch of a recorded run at `rate` source frames a second, that sets off straight ahead. `down` are the planted frames of each foot. */
async function dodge(body: RigBody, id: MotionId, [from, to]: [number, number], rate: number, shift: [number, ...number[]][], down: [[number, number][], [number, number][]]): Promise<Take> {
  const take = await capture(body, id, from, to, (to - from) / rate), at = over(from, rate, shift);
  runAhead(take, 0, 6);
  warp(take, s => [at(s)[0], at(s)[1], 0], s => at(s)[2]);
  const spans = down.map(list => list.map(([a, b]) => [(a - from) / rate, (b - from) / rate] as [number, number])) as [[number, number][], [number, number][]];
  return clean(take, body, { plants: spans });
}

/** The right foot plants wide and the player leaves to the left. */
async function cut(body: RigBody): Promise<Take> {
  const t = await dodge(body, 'cmu/127_15', [12, 112], 150, [[12, 0, 0.09, 0], [30, 0, 0.08, 0], [50, 0, 0, -3], [72, 0, 0.04, -4], [112, 0, 0.09, 0]], [[[12, 20], [78, 98]], [[36, 60]]]);
  travel(t, { hips: standingHips(body), turn: 'path' });
  const first = t.travel[0][2];
  turnTake(t, -first); // sets off dead ahead
  return travel(t, { hips: standingHips(body), turn: 'path' });
}
/** Wide off the right foot, caught on the left one, and on in the old direction. */
async function sidestep(body: RigBody): Promise<Take> {
  const t = await dodge(body, 'cmu/127_13', [14, 138], 146, [
    [14, 0, 0.08, 0], [34, 0.02, 0.06, 0], [50, -0.04, -0.03, -6], [72, -0.46, 0.02, -4], [92, -0.80, -0.03, 6], [112, -0.93, 0.04, 2], [138, -1.0, 0.08, 0],
  ], [[[14, 22], [84, 102]], [[38, 60], [114, 138]]]);
  return travel(t, { hips: standingHips(body) });
}

/** A player running at `pace`: where they are, and feet placed from there. */
function runner(pace: Pace, turn: (t: number) => number = () => 0) {
  const k = new Float64Array(2), way = (t: number): [number, number, number] => { covered(pace, t, k); return [k[0], k[1], turn(t)]; };
  const foot = (t: number, x: number, ahead: number, more: Partial<Step> & { up?: number } = {}): Step => {
    const { up = 0, ...rest } = more, [kx, kz] = way(t);
    return { at: [kx + x, up, kz - ahead], heading: x < 0 ? -6 : 6, down: up === 0, ...rest };
  };
  return { way, foot };
}

/** Right round to the right on the left foot, back to the tackler, and away. */
function spin(body: RigBody): Take {
  const FULL = 2 * Math.PI, { way, foot } = runner([[0, 4.2, 0], [0.1, 3.8, 0.2], [0.4, 2.6, 1.6], [0.65, 3.2, 0.6], [0.85, 4.2, 0]], t => FULL * ease((t - 0.05) / 0.7));
  const arms = (l: Vec3, r: Vec3) => ({ handL: chest(l, [-0.7, -0.6, 0.2]), handR: chest(r, [0.7, -0.6, 0.2]) });
  const on = foot(0.09, -0.04, 0.36), round = foot(0.35, -0.02, 0.36), away = foot(0.61, -0.10, 0.36);
  return buildMove(body, null, [
    { t: 0, ...LOOSE, pelvis: [0, 0.98, 0.04], pelvisTurn: [12, 0, 0], chest: [4, 0, 0], head: [-8, 0, 0], footL: foot(0, -0.08, 0.40, { up: 0.12, pitch: -6 }), footR: foot(0, 0.10, -0.36, { up: 0.02, pitch: 46 }) },
    { t: 0.09, footL: { ...on, heading: 24 }, footR: foot(0.09, 0.18, -0.34, { up: 0.16, heading: 24, pitch: 50 }) },
    { t: 0.12, pelvis: [0, 0.92, 0.03], pelvisTurn: [14, 14, 2], chest: [6, 10, 0], head: [-6, 10, 0], ...arms([-0.13, -0.18, -0.28], [0.14, -0.20, -0.27]) },
    { t: 0.18, footL: { ...on, heading: 62, pitch: 10 }, footR: foot(0.18, 0.30, -0.04, { up: 0.22, heading: 76, pitch: 24 }) },
    { t: 0.24, pelvis: [0, 0.90, 0.0], pelvisTurn: [18, 88, 4], chest: [8, 20, 0], head: [-6, 34, 0] },
    { t: 0.27, footL: { ...on, heading: 112, pitch: 34 }, footR: foot(0.27, 0.15, 0.28, { up: 0.12, heading: 156, pitch: 14 }) },
    { t: 0.31, footL: { ...on, heading: 132, pitch: 50 } },
    { t: 0.35, footR: { ...round, heading: 204, pitch: 14 } },
    { t: 0.36, pelvis: [0, 0.92, 0.0], pelvisTurn: [16, 180, 0], chest: [8, 14, 0], head: [-6, 44, 0], ...arms([-0.12, -0.18, -0.28], [0.13, -0.20, -0.27]) },
    { t: 0.40, footL: foot(0.40, -0.12, -0.30, { up: 0.16, heading: 206, pitch: 48 }) },
    { t: 0.48, footL: foot(0.48, -0.20, 0.04, { up: 0.22, heading: 276, pitch: 34 }), footR: { ...round, heading: 262, pitch: 18 }, pelvis: [0, 0.91, 0.0], pelvisTurn: [16, 268, -3], chest: [6, 4, 0], head: [-6, 30, 0] },
    { t: 0.55, footL: foot(0.55, -0.13, 0.34, { up: 0.12, heading: 334, pitch: 6 }), footR: { ...round, heading: 306, pitch: 36 } },
    { t: 0.59, footR: { ...round, heading: 322, pitch: 50 } },
    { t: 0.61, footL: { ...away, heading: 352 }, pelvis: [0, 0.94, 0.02], pelvisTurn: [15, 332, 0], chest: [4, 0, 0], head: [-6, 10, 0] },
    { t: 0.68, footR: foot(0.68, 0.14, -0.34, { up: 0.18, heading: 350, pitch: 54 }) },
    { t: 0.77, footL: { ...away, heading: 355, pitch: 30 }, footR: foot(0.77, 0.12, 0.04, { up: 0.24, heading: 360, pitch: 34 }) },
    { t: 0.81, footL: { ...away, heading: 356, pitch: 46 } },
    { t: 0.85, ...LOOSE, footL: foot(0.85, -0.10, -0.52, { up: 0.05, heading: 358, pitch: 56 }), footR: foot(0.85, 0.10, 0.36, { up: 0.16, heading: 364, pitch: 6 }), pelvis: [0, 0.98, 0.04], pelvisTurn: [12, 360, 0], chest: [2, 0, 0], head: [-6, 0, 0] },
  ], { seconds: 0.85, path: way });
}

const PUSH = 0.22;
/** The left arm goes from the ribs into the tackler, stays there, and comes back. The trunk leans away behind it. */
function fend(body: RigBody): Take {
  const out: Vec3 = [-0.76, -0.24, -0.6], up: Vec3 = [-0.4, 0.9, -0.1];
  const loose = chest([-0.27, -0.28, -0.28], [-0.35, -0.8, 0.6], [0.6, -0.75, 0.1], [-0.1, -0.3, -0.95]);
  return buildMove(body, null, [
    { t: 0, handL: loose, chest: [0, 0, 0], head: [0, 0, 0], pelvisTurn: [0, 0, 0], curl: [0.3, 0.3] },
    { t: PUSH * 0.36, handL: chest([-0.33, -0.13, -0.30], [-0.5, -0.9, 0.3], [-0.2, -0.75, -0.6], [-0.35, 0.5, -0.8]), chest: [2, -6, 3], head: [0, -26, 0], curl: [0.15, 0.3] },
    { t: PUSH, exact: true, handL: chest([-0.66, 0.02, -0.40], [-0.3, -1, 0.2], out, up), chest: [6, 14, 8], head: [0, -40, 0], pelvisTurn: [2, 6, 3], curl: [0.05, 0.3] },
    { t: PUSH + 0.23, handL: chest([-0.65, 0.0, -0.36], [-0.3, -1, 0.2], out, up), chest: [6, 16, 8], head: [0, -36, 0], pelvisTurn: [2, 7, 3], curl: [0.05, 0.3] },
    { t: 0.75, handL: loose, chest: [0, 0, 0], head: [0, 0, 0], pelvisTurn: [0, 0, 0], curl: [0.3, 0.3] },
  ], { seconds: 0.75 });
}

/** The left toes catch, the trunk goes down and ahead, and three long steps get back under it. */
function stumble(body: RigBody): Take {
  const { way, foot } = runner([[0, 4.6, 0], [0.2, 4.4, 0], [0.6, 3.2, 0], [0.9, 3.0, 0], [1.3, 3.8, 0]]);
  const right = foot(0, 0.10, 0.02), save = foot(0.38, 0.14, 0.52), lunge = foot(0.62, -0.16, 0.50), third = foot(0.86, 0.13, 0.42), last = foot(1.12, -0.11, 0.34);
  return buildMove(body, null, [
    { t: 0, ...LOOSE, pelvis: [0, 0.98, 0.04], pelvisTurn: [12, 0, 0], chest: [4, 0, 0], head: [-6, 0, 0], footL: foot(0, -0.10, -0.34, { up: 0.14, pitch: 44 }), footR: right },
    { t: 0.09, footL: foot(0.09, -0.11, -0.22, { up: 0.05, pitch: 30 }), footR: { ...right, pitch: 30 } },
    { t: 0.107, footR: { ...right, pitch: 38 } },
    { t: 0.17, footL: foot(0.12, -0.11, -0.22, { up: 0.04, pitch: 46 }), pelvis: [0, 0.97, -0.02], pelvisTurn: [22, 0, 2], chest: [10, 4, 0], head: [-10, 0, 0] },
    { t: 0.20, handL: chest([-0.42, -0.14, -0.34], [-0.7, -0.6, 0.3]), handR: chest([0.44, -0.10, -0.30], [0.7, -0.6, 0.3]), curl: [0.1, 0.1] },
    { t: 0.215, footR: foot(0.215, 0.11, -0.38, { up: 0.15, pitch: 58 }) },
    { t: 0.30, footR: foot(0.30, 0.13, 0.16, { up: 0.17, pitch: 24 }) },
    { t: 0.36, footL: foot(0.36, -0.12, -0.56, { up: 0.16, pitch: 60 }), pelvis: [0, 0.88, -0.06], pelvisTurn: [46, 4, -2], spine: [10, 0, 0], chest: [8, 4, 0], head: [-34, 0, 0] },
    { t: 0.38, footR: save },
    { t: 0.40, handL: chest([-0.50, 0.02, -0.36], [-0.7, -0.6, 0.3]), handR: chest([0.52, -0.02, -0.30], [0.7, -0.6, 0.3]) },
    { t: 0.50, footL: foot(0.50, -0.15, 0.06, { up: 0.22, pitch: 34 }), footR: { ...save, pitch: 26 } },
    { t: 0.56, footR: { ...save, pitch: 48 }, pelvis: [0, 0.755, -0.02], pelvisTurn: [58, -4, 3], spine: [12, 0, 0], chest: [4, -6, 0], head: [-46, 0, 0] },
    { t: 0.62, footL: lunge, handL: chest([-0.46, 0.08, -0.40], [-0.7, -0.6, 0.3]), handR: chest([0.48, 0.0, -0.40], [0.7, -0.6, 0.3]) },
    { t: 0.68, pelvis: [0, 0.76, 0.0], pelvisTurn: [56, -4, 0], spine: [10, 0, 0], chest: [2, -4, 0] },
    { t: 0.74, footR: foot(0.74, 0.14, 0.02, { up: 0.22, pitch: 40 }), footL: { ...lunge, pitch: 24 } },
    { t: 0.80, footL: { ...lunge, pitch: 46 } },
    { t: 0.86, footR: third, pelvis: [0, 0.86, 0.02], pelvisTurn: [38, 4, 0], spine: [6, 0, 0], chest: [2, 4, 0], head: [-30, 0, 0], handL: chest([-0.42, -0.10, -0.32], [-0.6, -0.7, 0.4]), handR: chest([0.42, -0.14, -0.30], [0.6, -0.7, 0.4]) },
    { t: 1.0, footL: foot(1.0, -0.12, 0.04, { up: 0.22, pitch: 36 }), footR: { ...third, pitch: 26 } },
    { t: 1.06, footR: { ...third, pitch: 48 } },
    { t: 1.12, footL: last, pelvis: [0, 0.95, 0.04], pelvisTurn: [20, 0, 0], spine: [2, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0] },
    { t: 1.22, footR: foot(1.22, 0.12, -0.04, { up: 0.22, pitch: 44 }) },
    { t: 1.3, ...LOOSE, footL: { ...last, pitch: 18 }, footR: foot(1.3, 0.11, 0.26, { up: 0.18, pitch: 16 }), pelvis: [0, 0.98, 0.04], pelvisTurn: [12, 0, 0], spine: [0, 0, 0], chest: [4, 0, 0], head: [-6, 0, 0], curl: [0.3, 0.3] },
  ], { seconds: 1.3, path: way });
}

export async function evasionMoves(body: RigBody): Promise<BuiltMove[]> {
  const out: BuiltMove[] = [], full = { part: 'full', blend: 'run' } as const;
  const left = await cut(body), step = await sidestep(body), arm = fend(body);
  out.push(
    { id: 'cutL', ...full, marks: { plant: (50 - 12) / 150 }, take: left }, { id: 'cutR', ...full, marks: { plant: (50 - 12) / 150 }, take: mirrorTake(left) },
    { id: 'sidestepL', ...full, marks: { plant: (50 - 14) / 146 }, take: step }, { id: 'sidestepR', ...full, marks: { plant: (50 - 14) / 146 }, take: mirrorTake(step) },
    { id: 'spin', ...full, marks: { plant: 0.2 }, take: spin(body) },
    { id: 'fendL', part: 'upper', arms: 1, blend: 'run', marks: { push: PUSH }, take: arm }, { id: 'fendR', part: 'upper', arms: 2, blend: 'run', marks: { push: PUSH }, take: mirrorTake(arm) },
    { id: 'stumble', ...full, marks: {}, take: stumble(body) },
  );
  return out;
}
