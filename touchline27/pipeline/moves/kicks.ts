/** Kicks with the right foot. The run, the drop and the ball come from `kickPath`, the body is built to suit. */
import { ballIn, ballRadius } from '../../src/core/ball';
import { ballInKick, kickerAt, kickTimes, launchPoint, type KickKind } from '../../src/core/kickPath';
import { BONE } from '../../src/anim/skeleton';
import { MOVE_IDS } from '../../src/anim/moves';
import { qinv, qrotate, type Quat, type Vec3 } from '../bvh';
import { MOTION_BUILD, type RigBody, type Shape } from './body';
import { GRIP, HOLD } from './carry';
import type { BuiltMove } from './pack';
import { buildMove, type Key, type Reach, type Step } from './poseKit';
import { shapeAt, type Take } from './take';

const chest = (at: Vec3, elbow?: Vec3): Reach => ({ at, space: 'chest', elbow });
/** Arms on their way back to running. */
const LOOSE: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.27, -0.30, -0.27], [-0.35, -0.8, 0.6]), handR: chest([0.27, -0.30, -0.27], [0.35, -0.8, 0.6]) };

/** Everything that depends on where the kicker is at a given time. */
function track(kind: KickKind) {
  const k = new Float64Array(2), way = (t: number): [number, number] => { kickerAt(kind, t, k); return [k[0], k[1]]; };
  return {
    way,
    /** A foot on the turf or in the air at height `up`, `ahead` of where the kicker is at `t`. */
    foot(t: number, x: number, ahead: number, more: Partial<Step> & { up?: number } = {}): Step {
      const { up = 0, ...rest } = more, [kx, kz] = way(t);
      return { at: [kx + x, up, kz - ahead], heading: x < 0 ? -8 : 8, down: up === 0, ...rest };
    },
    /** The ball where the fall has it. */
    ball(t: number): NonNullable<Key['ball']> {
      const o = new Float64Array(7), [kx, kz] = way(t);
      if (!ballInKick(kind, t, o)) throw new Error(`${kind}: no ball at ${t}`);
      return { at: [kx + o[0], o[1], kz + o[2]], space: 'model', turn: [-2 * Math.atan2(o[3], o[6]) * 180 / Math.PI, 0, 0] };
    },
  };
}

/** From the hands onto the laces: a long last stride, the leg whips through and carries on above the hips. */
function punt(body: RigBody): Take {
  const { contact: c, drop } = kickTimes('punt'), d = drop!, { way, foot, ball } = track('punt');
  return buildMove(body, null, [
    { t: 0, ...HOLD, pelvis: [0, 0.98, 0.05], pelvisTurn: [10, 6, 0], chest: [4, 0, 0], head: [6, 0, 0], footL: foot(0, -0.10, -0.32, { up: 0.24, pitch: 60 }), footR: foot(0, 0.10, -0.14, { pitch: 10 }) },
    { t: 0.08, footL: foot(0.08, -0.11, 0.12, { up: 0.18, pitch: 22 }), footR: foot(0, 0.10, -0.14, { pitch: 42 }) },
    { t: d, exact: true, ...GRIP, ball: ball(d), curl: [0.25, 0.25], pelvis: [0, 1.0, 0.05], pelvisTurn: [8, 14, 0], chest: [8, -8, 0], head: [16, 0, 0] },
    { t: d + 0.05, ball: ball(d + 0.05) },
    { t: d + 0.08, handL: chest([-0.30, -0.36, -0.40]), handR: chest([0.28, -0.40, -0.36]), curl: [0.05, 0.05] },
    { t: 0.19, footL: foot(0.27, -0.11, 0.36, { up: 0.09, pitch: -12 }), swingR: { hip: -40, out: 4, knee: 22, point: 30 } },
    { t: 0.27, footL: foot(0.27, -0.10, 0.42, { pitch: -4 }), swingR: { hip: -40, out: 8, knee: 58, point: 30 }, pelvis: [0, 0.965, 0.04], pelvisTurn: [0, 20, 2] },
    { t: c - 0.09, swingR: { hip: -26, out: 12, knee: 88, point: 28 } },
    { t: c - 0.07, handL: chest([-0.58, 0.0, -0.02], [-0.4, -0.8, 0.5]), handR: chest([0.36, -0.40, -0.12], [0.5, -0.4, 0.8]), chest: [2, -20, 0] },
    { t: c - 0.045, swingR: { hip: 20, out: 8, knee: 86, point: 28 } },
    { t: c, exact: true, footL: foot(0.27, -0.10, 0.42, { pitch: 4 }), swingR: { hip: 62, out: 0, knee: 40, point: 28 }, pelvis: [0, 0.965, 0.0], pelvisTurn: [-10, -4, 3], chest: [10, 2, 0], head: [22, 0, 0], handL: chest([-0.58, 0.08, -0.22], [-0.4, -0.8, 0.5]), handR: chest([0.48, -0.34, 0.10], [0.5, -0.3, 0.8]), curl: [0.15, 0.15] },
    { t: c + 0.045, swingR: { hip: 82, out: -4, knee: 9, point: 36 } },
    { t: c + 0.16, footL: foot(0.27, -0.10, 0.42, { pitch: 24 }), swingR: { hip: 110, out: -8, knee: 7, point: 38 }, pelvis: [0, 1.02, 0.02], pelvisTurn: [-16, -22, 0], chest: [14, 20, 0], head: [6, 0, 0], handL: chest([-0.26, 0.04, -0.50], [-0.5, -0.8, 0.2]), handR: chest([0.56, -0.18, 0.12], [0.5, -0.4, 0.8]) },
    { t: c + 0.29, footL: foot(0.27, -0.10, 0.42, { pitch: 38 }), swingR: { hip: 74, out: 0, knee: 40, point: 20 }, pelvisTurn: [-4, -14, 0] },
    { t: c + 0.34, footL: foot(0.27, -0.10, 0.42, { pitch: 44 }) },
    { t: c + 0.40, swingR: { hip: 40, out: 0, knee: 36, point: 6 }, pelvis: [0, 0.99, 0.03], chest: [6, 6, 0] },
    { t: c + 0.49, footL: foot(0.9, -0.12, -0.14, { up: 0.09, pitch: 40 }), footR: foot(1.0, 0.11, 0.12) },
    { t: 1.05, footL: foot(1.05, -0.12, 0.02), footR: foot(1.0, 0.11, 0.12), pelvis: [0, 1.0, 0.05], pelvisTurn: [6, 0, 0], chest: [2, 0, 0], head: [-6, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 1.05, path: way });
}

/** A short stab under the ball, on the run. */
function chip(body: RigBody): Take {
  const { contact: c, drop } = kickTimes('chip'), d = drop!, { way, foot, ball } = track('chip');
  return buildMove(body, null, [
    { t: 0, ...HOLD, pelvis: [0, 0.98, 0.05], pelvisTurn: [12, 4, 0], chest: [4, 0, 0], head: [6, 0, 0], footL: foot(0, -0.10, -0.34, { up: 0.24, pitch: 60 }), footR: foot(0, 0.10, -0.14, { pitch: 14 }) },
    { t: 0.07, footL: foot(0.07, -0.11, 0.12, { up: 0.18, pitch: 22 }), footR: foot(0, 0.10, -0.14, { pitch: 44 }) },
    { t: d, exact: true, ...GRIP, ball: ball(d), curl: [0.25, 0.25], pelvis: [0, 1.0, 0.05], pelvisTurn: [12, 10, 0], chest: [10, -6, 0], head: [18, 0, 0] },
    { t: d + 0.05, ball: ball(d + 0.05) },
    { t: d + 0.08, handL: chest([-0.30, -0.36, -0.40]), handR: chest([0.28, -0.40, -0.36]), curl: [0.05, 0.05] },
    { t: 0.19, footL: foot(0.28, -0.11, 0.34, { up: 0.09, pitch: -12 }), swingR: { hip: -30, out: 4, knee: 30, point: 20 } },
    { t: 0.28, footL: foot(0.28, -0.10, 0.40, { pitch: -4 }), swingR: { hip: -26, out: 6, knee: 66, point: 12 }, pelvis: [0, 0.95, 0.04], pelvisTurn: [6, 12, 2] },
    { t: c - 0.08, swingR: { hip: -2, out: 6, knee: 84, point: 2 }, handL: chest([-0.46, -0.12, -0.12], [-0.4, -0.8, 0.5]), handR: chest([0.36, -0.36, -0.12], [0.5, -0.4, 0.8]), chest: [8, -10, 0] },
    { t: c - 0.04, swingR: { hip: 30, out: 3, knee: 80, point: 2 } },
    { t: c, exact: true, footL: foot(0.28, -0.10, 0.40, { pitch: 4 }), swingR: { hip: 53, out: -3, knee: 40, point: 8 }, pelvis: [0, 0.95, 0.03], pelvisTurn: [2, 0, 2], chest: [12, 2, 0], head: [22, 0, 0], handL: chest([-0.44, -0.10, -0.26], [-0.4, -0.8, 0.5]), handR: chest([0.40, -0.34, 0.02], [0.5, -0.3, 0.8]), curl: [0.2, 0.2] },
    { t: c + 0.04, swingR: { hip: 61, out: -5, knee: 20, point: 6 } },
    { t: c + 0.12, footL: foot(0.28, -0.10, 0.40, { pitch: 44 }), swingR: { hip: 64, out: -5, knee: 16, point: 14 }, pelvisTurn: [6, -10, 0], chest: [8, 8, 0], head: [2, 0, 0] },
    { t: c + 0.18, swingR: { hip: 50, out: 0, knee: 26, point: 2 } },
    { t: c + 0.27, footL: foot(0.68, -0.11, -0.30, { up: 0.24, pitch: 60 }), footR: foot(0.76, 0.10, 0.16) },
    { t: 0.88, footL: foot(0.90, -0.11, 0.22, { up: 0.10, pitch: 0 }), footR: foot(0.76, 0.10, 0.16, { pitch: 30 }), pelvis: [0, 0.99, 0.05], pelvisTurn: [10, 0, 0], chest: [4, 0, 0], head: [-6, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 0.88, path: way });
}

/** Dropped on its point and struck as it comes up. */
function dropKick(body: RigBody): Take {
  const { contact: c, drop } = kickTimes('dropKick'), d = drop!, { way, foot, ball } = track('dropKick');
  return buildMove(body, null, [
    { t: 0, ...HOLD, pelvis: [0, 0.98, 0.05], pelvisTurn: [8, -4, 0], chest: [4, 0, 0], head: [6, 0, 0], footL: foot(0, -0.10, -0.14, { pitch: 14 }), footR: foot(0, 0.10, -0.30, { up: 0.22, pitch: 58 }) },
    { t: 0.07, footL: foot(0, -0.10, -0.14, { pitch: 42 }), footR: foot(0.07, 0.11, 0.10, { up: 0.17, pitch: 20 }) },
    { t: 0.16, footR: foot(0.16, 0.10, 0.34, { pitch: -4 }), footL: foot(0.16, -0.10, -0.34, { up: 0.16, pitch: 60 }) },
    { t: d, exact: true, ...GRIP, ball: ball(d), curl: [0.25, 0.25], pelvis: [0, 0.98, 0.05], pelvisTurn: [10, 4, 0], chest: [12, -4, 0], head: [18, 0, 0], footL: foot(d, -0.10, -0.28, { up: 0.23, pitch: 56 }) },
    { t: d + 0.05, ball: ball(d + 0.05) },
    { t: d + 0.08, handL: chest([-0.30, -0.36, -0.40]), handR: chest([0.28, -0.40, -0.36]), curl: [0.05, 0.05] },
    { t: 0.32, footR: foot(0.16, 0.10, 0.34, { pitch: 42 }), footL: foot(0.32, -0.11, 0.14, { up: 0.17, pitch: 18 }) },
    { t: 0.42, footL: foot(0.50, -0.12, 0.34, { up: 0.08, pitch: -12 }), swingR: { hip: -36, out: 6, knee: 24, point: 28 }, pelvis: [0, 0.98, 0.05], pelvisTurn: [6, 16, 2] },
    { t: 0.50, footL: foot(0.50, -0.12, 0.38, { pitch: -4 }), swingR: { hip: -36, out: 12, knee: 62, point: 30 }, pelvis: [-0.02, 0.945, 0.04], pelvisTurn: [2, 20, 3] },
    { t: c - 0.09, swingR: { hip: -14, out: 14, knee: 92, point: 24 }, handL: chest([-0.60, 0.04, 0.02], [-0.4, -0.8, 0.5]), handR: chest([0.36, -0.40, -0.12], [0.5, -0.4, 0.8]), chest: [10, -20, 0] },
    { t: c - 0.045, swingR: { hip: 24, out: 10, knee: 92, point: 28 } },
    { t: c, exact: true, footL: foot(0.50, -0.12, 0.38, { pitch: 2 }), swingR: { hip: 52, out: 1, knee: 52, point: 28 }, pelvis: [-0.03, 0.935, 0.02], pelvisTurn: [-2, 0, 4], chest: [16, 2, 0], head: [22, 0, 0], handL: chest([-0.60, 0.08, -0.18], [-0.4, -0.8, 0.5]), handR: chest([0.48, -0.34, 0.08], [0.5, -0.3, 0.8]), curl: [0.15, 0.15] },
    { t: c + 0.045, swingR: { hip: 68, out: -4, knee: 14, point: 36 } },
    { t: c + 0.18, footL: foot(0.50, -0.12, 0.38, { pitch: 22 }), swingR: { hip: 96, out: -9, knee: 8, point: 38 }, pelvis: [0, 1.0, 0.02], pelvisTurn: [-10, -24, 0], chest: [14, 22, 0], head: [8, 0, 0], handL: chest([-0.24, 0.02, -0.50], [-0.5, -0.8, 0.2]), handR: chest([0.56, -0.18, 0.12], [0.5, -0.4, 0.8]) },
    { t: c + 0.31, footL: foot(0.50, -0.12, 0.38, { pitch: 32 }), swingR: { hip: 66, out: 0, knee: 38, point: 20 }, pelvisTurn: [-2, -14, 0] },
    { t: c + 0.41, footL: foot(0.50, -0.12, 0.38, { pitch: 38 }), swingR: { hip: 38, out: 0, knee: 34, point: 6 }, pelvis: [0, 0.99, 0.03], chest: [6, 6, 0] },
    { t: c + 0.50, footL: foot(1.12, -0.12, -0.14, { up: 0.09, pitch: 40 }), footR: foot(1.22, 0.11, 0.12) },
    { t: 1.27, footL: foot(1.27, -0.12, 0.02), footR: foot(1.22, 0.11, 0.12), pelvis: [0, 1.0, 0.05], pelvisTurn: [6, 0, 0], chest: [2, 0, 0], head: [-6, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 1.27, path: way });
}

/** Four steps on a curve, the plant beside the tee, and a long swing through the ball. */
function placeKick(body: RigBody): Take {
  const { contact: c } = kickTimes('placeKick'), { way, foot } = track('placeKick'), swing = (s: 1 | -1, k = 1): Pick<Key, 'handL' | 'handR'> => ({
    handL: chest([-0.30, -0.36 + 0.06 * k * s, -0.16 - 0.16 * k * s], [-0.35, -0.7, 0.7]), handR: chest([0.30, -0.36 - 0.06 * k * s, -0.16 + 0.16 * k * s], [0.35, -0.7, 0.7]) });
  return buildMove(body, null, [
    { t: 0, pelvis: [0, 1.0, 0.06], pelvisTurn: [4, 14, 0], spine: [4, 0, 0], chest: [4, -4, 0], head: [16, -4, 0], ...swing(1, 0.1), curl: [0.4, 0.4], footL: foot(0, -0.13, 0), footR: foot(0, 0.13, -0.08) },
    { t: 0.12, footR: foot(0, 0.13, -0.08, { pitch: 8 }), pelvis: [0, 0.985, 0.03] },
    { t: 0.28, footR: foot(0.34, 0.11, 0.04, { up: 0.10, pitch: 14 }), pelvisTurn: [10, 16, 0], ...swing(1, 0.7) },
    { t: 0.42, footR: foot(0.44, 0.11, 0.28), footL: foot(0, -0.13, 0, { pitch: 26 }), pelvis: [0, 0.985, 0.04] },
    { t: 0.50, footL: foot(0, -0.13, 0, { pitch: 46 }) },
    { t: 0.62, footL: foot(0.62, -0.10, -0.02, { up: 0.17, pitch: 30 }), footR: foot(0.44, 0.11, 0.28, { pitch: 14 }), ...swing(-1, 0.9) },
    { t: 0.74, footL: foot(0.75, -0.10, 0.36), footR: foot(0.44, 0.11, 0.28, { pitch: 48 }), pelvis: [0, 0.965, 0.05], pelvisTurn: [12, 18, 0], chest: [6, -4, 0] },
    { t: 0.86, footL: foot(0.75, -0.10, 0.36, { pitch: 6 }), footR: foot(0.86, 0.10, -0.02, { up: 0.18, pitch: 30 }) },
    { t: 0.93, footL: foot(0.75, -0.10, 0.36, { pitch: 44 }), ...swing(1, 1) },
    { t: 1.0, footR: foot(1.01, 0.10, 0.34), footL: foot(1.0, -0.10, -0.20, { up: 0.22, pitch: 58 }), pelvis: [0, 0.955, 0.05], pelvisTurn: [12, 18, 0] },
    { t: 1.13, footR: foot(1.01, 0.10, 0.34, { pitch: 42 }), footL: foot(1.13, -0.10, 0.22, { up: 0.15, pitch: 10 }), chest: [6, -14, 0], handL: chest([-0.52, -0.06, -0.02], [-0.4, -0.8, 0.5]) },
    { t: 1.21, footL: foot(1.29, -0.12, 0.34, { up: 0.08, pitch: -12 }), swingR: { hip: -38, out: 8, knee: 24, point: 28 }, pelvis: [0, 0.965, 0.05], pelvisTurn: [6, 22, 2] },
    { t: 1.29, footL: foot(1.29, -0.12, 0.38, { pitch: -4 }), swingR: { hip: -38, out: 16, knee: 64, point: 30 }, pelvis: [-0.03, 0.935, 0.04], pelvisTurn: [2, 26, 5] },
    { t: c - 0.09, swingR: { hip: -14, out: 18, knee: 94, point: 24 }, handL: chest([-0.62, 0.10, 0.04], [-0.4, -0.8, 0.5]), handR: chest([0.36, -0.40, -0.10], [0.5, -0.4, 0.8]), chest: [10, -26, 0] },
    { t: c - 0.045, swingR: { hip: 24, out: 12, knee: 92, point: 28 } },
    { t: c, exact: true, footL: foot(1.29, -0.12, 0.38, { pitch: 2 }), swingR: { hip: 52, out: 1, knee: 52, point: 28 }, pelvis: [-0.05, 0.92, 0.02], pelvisTurn: [-2, 2, 7], chest: [18, 2, 0], head: [22, 0, 0], handL: chest([-0.62, 0.10, -0.16], [-0.4, -0.8, 0.5]), handR: chest([0.50, -0.32, 0.08], [0.5, -0.3, 0.8]), curl: [0.15, 0.15] },
    { t: c + 0.045, swingR: { hip: 68, out: -5, knee: 14, point: 36 } },
    { t: c + 0.18, footL: foot(1.29, -0.12, 0.38, { pitch: 22 }), swingR: { hip: 97, out: -12, knee: 8, point: 38 }, pelvis: [0, 1.0, 0.0], pelvisTurn: [-8, -26, 0], chest: [16, 24, 0], head: [8, 0, 0], handL: chest([-0.22, 0.02, -0.50], [-0.5, -0.8, 0.2]), handR: chest([0.58, -0.16, 0.12], [0.5, -0.4, 0.8]) },
    { t: c + 0.31, footL: foot(1.29, -0.12, 0.38, { pitch: 42 }), swingR: { hip: 66, out: -4, knee: 38, point: 20 }, pelvisTurn: [0, -14, 0] },
    { t: c + 0.41, swingR: { hip: 38, out: 0, knee: 34, point: 6 }, pelvis: [0, 0.99, 0.03], chest: [6, 6, 0] },
    { t: c + 0.50, footL: foot(1.92, -0.12, -0.14, { up: 0.09, pitch: 40 }), footR: foot(2.02, 0.11, 0.12) },
    { t: 2.1, footL: foot(2.1, -0.12, 0.02), footR: foot(2.02, 0.11, 0.12), pelvis: [0, 1.0, 0.05], pelvisTurn: [4, 0, 0], chest: [2, 0, 0], head: [-8, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 2.1, path: way });
}

const BUILD: Record<KickKind, (body: RigBody) => Take> = { chip, punt, dropKick, placeKick };

export const kickMoves = (body: RigBody): BuiltMove[] => MOVE_IDS.kicking.map(id => ({
  id, part: 'full', arms: 3, blend: 'run', marks: Object.fromEntries(Object.entries(kickTimes(id)).filter(([, t]) => t !== undefined)) as Record<string, number>, take: BUILD[id](body),
}));

/** How far the boot presses into the ball at contact, metres. */
const PRESS = 0.004;
/** How far below the middle of the ball the boot aims, metres. */
const LOW: Record<KickKind, number> = { punt: 0, chip: 0.02, dropKick: 0.03, placeKick: 0.03 };
/** For each build and kick, how far the boot must be moved at contact to meet the ball with the laces. */
export function strikes(bodies: readonly RigBody[], kicks: readonly BuiltMove[]): Float32Array {
  const legs = bodies[MOTION_BUILD].legLength;
  return Float32Array.from(bodies.flatMap(body => kicks.flatMap(({ id, take, marks }) => {
    const at = marks.contact * 60, f = Math.floor(at), u = at - f, size = body.legLength / legs;
    // Between two frames the boot moves a hand's width, so the pose at exactly that moment counts.
    const poses = [f, f + 1].map(n => {
      const [x, z] = take.travel[n], r = take.root[n];
      return shapeAt(body, { ...take, rot: [take.rot[n]], root: [[(r[0] - x) * size, r[1] * size, (r[2] - z) * size]] }, 0);
    });
    const pose: Shape = { q: poses[0].q.map((v, i) => v + ((dotAt(poses[0].q, poses[1].q, i >> 2) < 0 ? -1 : 1) * poses[1].q[i] - v) * u), p: poses[0].p.map((v, i) => v + (poses[1].p[i] - v) * u) };
    for (let i = 0; i < pose.q.length; i += 4) { const n = Math.hypot(...pose.q.subarray(i, i + 4)); for (let c = 0; c < 4; c++) pose.q[i + c] /= n; }
    return meet(body, pose, id as KickKind);
  })));
}
const dotAt = (a: Float64Array, b: Float64Array, i: number) => a[i * 4] * b[i * 4] + a[i * 4 + 1] * b[i * 4 + 1] + a[i * 4 + 2] * b[i * 4 + 2] + a[i * 4 + 3] * b[i * 4 + 3];

/** Moves the laces under the middle of the ball, then along the kick until boot and ball just touch. */
function meet(body: RigBody, s: Shape, kind: KickKind): Vec3 {
  const o = new Float64Array(7), foot = BONE.footR, toe = BONE.toeR, turn = [...s.q.subarray(foot * 4, foot * 4 + 4)] as Quat;
  ballInKick(kind, kickTimes(kind).contact, o);
  const to = launchPoint(kind), un = qinv([o[3], o[4], o[5], o[6]]), way = qrotate(turn, [0, 0.8, -0.6]);
  const laces = [0, 1, 2].map(c => s.p[foot * 3 + c] * 0.45 + s.p[toe * 3 + c] * 0.55) as Vec3;
  const off = [0, 1, 2].map(c => to[c] - (c === 1 ? LOW[kind] : 0) - way[c] * (ballRadius(0) + 0.05) - laces[c]) as Vec3;
  const skin = body.points(s, 'feet'), deep = () => {
    let most = -9;
    for (let i = 0; i < skin.length; i += 3) most = Math.max(most, ballIn(...qrotate(un, [skin[i] + off[0] - to[0], skin[i + 1] + off[1] - to[1], skin[i + 2] + off[2] - to[2]])));
    return most;
  };
  for (let n = 0; n < 30; n++) { const by = deep() - PRESS; for (let c = 0; c < 3; c++) off[c] -= way[c] * by; if (Math.abs(by) < 1e-4) break; }
  return off;
}
