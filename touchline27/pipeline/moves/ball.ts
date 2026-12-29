/** Passing, offloading, catching and gathering the ball. Seen from above, +x is the player's right and −z is straight ahead. */
import { BALL } from '../../src/core/ball';
import { timing } from '../../src/config/timing';
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import { GRIP, gripTurn, HOLD } from './carry';
import type { BuiltMove } from './pack';
import { buildMove, type Key, type Reach, type Step } from './poseKit';
import { mirrorTake, settle, standingHips, travel, type Take } from './take';

/** Arms on their way back to running. */
const LOOSE: Pick<Key, 'handL' | 'handR'> = {
  handL: { at: [-0.27, -0.30, -0.27], space: 'chest', elbow: [-0.35, -0.8, 0.6] }, handR: { at: [0.27, -0.30, -0.27], space: 'chest', elbow: [0.35, -0.8, 0.6] },
};
const chest = (at: Vec3, palm?: Vec3, fingers?: Vec3, elbow?: Vec3): Reach => ({ at, space: 'chest', palm, fingers, elbow });
const inChest = (at: Vec3, turn: Vec3) => ({ at, space: 'chest' as const, turn });
/** The ball in both hands: where it is, which way the right hand lies from it, and which way the fingers point. All as the chest sees it. */
const gripped = (at: Vec3, right: Vec3, fingers: Vec3) => inChest(at, gripTurn(right, fingers));
/** `z` is metres ahead. */
const foot = (x: number, ahead: number, more: Partial<Step> & { up?: number } = {}): Step => {
  const { up = 0, ...rest } = more;
  return { at: [x, up, -ahead], heading: x < 0 ? -6 : 6, down: up === 0, ...rest };
};

/** To the left, from in front of the chest: arms swing across, wrists flick, hands finish pointing at the target. */
function shortPass(body: RigBody): Take {
  const go = timing.passShort;
  return buildMove(body, null, [
    { t: 0, ...HOLD, ball: gripped([0.09, -0.16, -0.36], [1, 0, 0.15], [0.1, 0, -1]), pelvisTurn: [0, 4, 0], chest: [4, 9, 0], head: [0, -30, 0] },
    { t: go * 0.55, pelvisTurn: [0, -5, 0] },
    { t: go, exact: true, ...GRIP, ball: gripped([-0.26, -0.08, -0.42], [0.6, 0.6, -0.5], [-0.72, 0, -0.7]), chest: [6, -16, -3], head: [0, -38, 0], curl: [0.3, 0.3] },
    { t: go + 0.09, pelvisTurn: [0, -7, 0], chest: [6, -21, -4], ball: gripped([-0.85, 0.02, -0.52], [0.5, 0.66, -0.55], [-0.8, 0, -0.6]), handL: chest([-0.60, 0.02, -0.36], [0.45, 0.8, 0.2], [-1, 0.2, -0.35], [-0.2, -1, 0.1]), handR: chest([-0.30, 0.00, -0.47], [-0.2, -0.95, 0.1], [-1, 0.05, -0.35], [0.1, -1, 0]), curl: [0.12, 0.12] },
    { t: go + 0.2, chest: [5, -17, -3], head: [0, -34, 0], handL: chest([-0.57, -0.06, -0.36], [0.5, 0.8, 0.2], [-1, 0, -0.35], [-0.2, -1, 0.1]), handR: chest([-0.27, -0.09, -0.46], [-0.25, -0.95, 0.1], [-1, -0.1, -0.4], [0.2, -1, 0.1]), curl: [0.2, 0.2] },
    { t: 0.6, pelvisTurn: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 0.6 });
}

/** To the left over ten metres or more: the ball drops to the far hip, then hips, chest, arms and wrists unwind in that order. */
function longPass(body: RigBody): Take {
  const go = timing.passLong;
  return buildMove(body, null, [
    { t: 0, ...HOLD, ball: gripped([0.15, -0.21, -0.32], [0.97, 0.08, 0.2], [0.1, -0.15, -1]), pelvisTurn: [3, 6, 0], chest: [5, 12, 2], head: [0, -34, 0] },
    { t: 0.04, pelvisTurn: [5, 13, 0] },
    { t: 0.05, chest: [8, 24, 5], head: [0, -56, 0] },
    { t: 0.077, ...GRIP, ball: gripped([0.24, -0.31, -0.26], [0.93, 0.15, 0.25], [0.1, -0.25, -0.95]), curl: [0.32, 0.32] },
    { t: 0.135, pelvisTurn: [6, -10, 0] },
    { t: 0.146, ball: gripped([-0.02, -0.215, -0.39], [0.9, 0.31, 0.005], [-0.25, -0.155, -0.97]) },
    { t: 0.17, chest: [8, -15, -5] },
    { t: go, exact: true, ...GRIP, ball: gripped([-0.23, -0.09, -0.44], [0.45, 0.75, -0.45], [-0.88, 0, -0.45]), head: [0, -28, 0], curl: [0.3, 0.3] },
    { t: go + 0.07, pelvisTurn: [6, -13, 0], chest: [8, -24, -6], head: [0, -22, 0], ball: gripped([-1.04, -0.08, -0.62], [0.2, 0.92, -0.4], [-1, 0, -0.2]), handL: chest([-0.59, 0.10, -0.36], [0.45, 0.85, 0.2], [-1, 0.3, -0.35], [-0.2, -1, 0.1]), handR: chest([-0.31, 0.09, -0.45], [-0.1, -0.98, 0.1], [-1, 0.2, -0.4], [0.1, -1, 0]), curl: [0.08, 0.08] },
    { t: go + 0.24, chest: [7, -24, -6], handL: chest([-0.57, 0.04, -0.36], [0.5, 0.8, 0.2], [-1, 0.05, -0.35], [-0.2, -1, 0.1]), handR: chest([-0.28, 0.01, -0.45], [-0.2, -0.96, 0.1], [-1, 0, -0.4], [0.2, -1, 0.1]), curl: [0.18, 0.18] },
    { t: 0.8, pelvisTurn: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 0.8 });
}

/** One hand, to the left, out of a tackle: the arm goes round the tackler and the wrist flicks the ball up. */
function offload(body: RigBody): Take {
  const go = timing.passShort, { handL } = GRIP;
  return buildMove(body, null, [
    { t: 0, handL, ball: gripped([-0.36, -0.10, -0.33], [0.35, 0.85, -0.4], [-0.6, 0, -0.8]), handR: chest([0.26, 0.00, -0.42], [0, -0.45, -0.9], [-0.2, 0.9, -0.45], [0.8, -0.5, 0.2]), chest: [6, -6, 0], head: [0, -35, 0], curl: [0.35, 0.2] },
    { t: go, exact: true, handL, ball: gripped([-0.65, 0.04, -0.30], [0.1, 0.9, -0.45], [-1, 0.1, -0.1]), chest: [7, -17, -9], head: [0, -52, 0], curl: [0.3, 0.2] },
    { t: go + 0.09, ball: gripped([-1.20, 0.16, -0.32], [0.3, 0.85, -0.45], [-1, 0.5, 0]), handL: chest([-0.69, 0.14, -0.14], [0.3, 0.85, -0.45], [-0.85, 0.5, 0], [-0.3, -1, 0.2]), curl: [0.1, 0.2] },
    { t: go + 0.22, handL: chest([-0.66, 0.05, -0.16], [0.1, 0.85, -0.5], [-0.95, 0.1, 0], [-0.3, -1, 0.2]), handR: chest([0.26, -0.05, -0.40], [0, -0.45, -0.9], [-0.2, 0.9, -0.45], [0.8, -0.5, 0.2]), chest: [8, -20, -9], head: [0, -46, 0], curl: [0.2, 0.25] },
    { t: 0.65, chest: [0, 0, 0], head: [0, 0, 0], ...LOOSE, curl: [0.3, 0.3] },
  ], { seconds: 0.65 });
}

/** Hands wait a little apart and further out than the ball, close on it, then ride back with it. */
const READY = (s: number, out: number): Reach => ({ at: [s * out, 0.01, 0.03], space: 'ball', palm: [-s, 0, -0.35], elbow: [s * 0.5, -1, 0.15] });
const ready = (out = 0.135) => ({ handL: READY(-1, out), handR: READY(1, out) });
const CATCH = 0.30, WIDE = BALL.width / 2;

function catchChest(body: RigBody): Take {
  return buildMove(body, null, [
    { t: 0, handL: chest([-0.22, -0.24, -0.33]), handR: chest([0.22, -0.24, -0.33]), chest: [0, 0, 0], head: [0, 0, 0], curl: [0.3, 0.3] },
    { t: 0.19, ...ready(), ball: inChest([0, -0.17, -0.57], [0, 0, 0]), chest: [6, 0, 0], head: [6, 0, 0], curl: [0.1, 0.1] },
    { t: CATCH, exact: true, ...GRIP, ball: inChest([0, -0.17, -0.57], [0, 0, 0]), chest: [6, 0, 0], head: [10, 0, 0], curl: [0.24, 0.24] },
    { t: 0.42, ...HOLD, ball: inChest([0.01, -0.17, -0.42], [14, 0, 0]), chest: [8, 0, 0] },
    { t: 0.6, ...HOLD, chest: [0, 0, 0], head: [0, 0, 0] },
  ], { seconds: 0.6 });
}
function catchOverhead(body: RigBody): Take {
  return buildMove(body, null, [
    { t: 0, handL: chest([-0.24, -0.08, -0.36]), handR: chest([0.24, -0.08, -0.36]), chest: [0, 0, 0], head: [-14, 0, 0], curl: [0.3, 0.3] },
    { t: 0.2, ...ready(), ball: inChest([0, 0.69, -0.28], [-14, 0, 0]), chest: [-7, 0, 0], head: [-30, 0, 0], curl: [0.1, 0.1] },
    { t: CATCH, exact: true, ...GRIP, ball: inChest([0, 0.69, -0.28], [-14, 0, 0]), chest: [-8, 0, 0], head: [-32, 0, 0], curl: [0.24, 0.24] },
    { t: 0.45, ...HOLD, ball: inChest([0.01, 0.30, -0.44], [0, 0, 0]), chest: [0, 0, 0], head: [-6, 0, 0] },
    { t: 0.72, ...HOLD, chest: [2, 0, 0], head: [0, 0, 0] },
  ], { seconds: 0.72 });
}

/** Down to a ball below the knees without breaking stride. */
function catchLow(body: RigBody): Take {
  const base = body.rig.bind[3 + 1];
  const keys: Key[] = [
    { t: 0, pelvis: [0, base - 0.07, 0.02], pelvisTurn: [6, 0, 0], spine: [6, 0, 0], chest: [0, 0, 0], head: [4, 0, 0], handL: chest([-0.24, -0.28, -0.32]), handR: chest([0.24, -0.28, -0.32]), curl: [0.3, 0.3], footL: foot(-0.12, 0.16), footR: foot(0.12, -0.42, { up: 0.16, pitch: 45 }) },
    { t: 0.19, footR: foot(0.13, 0.86) }, { t: 0.20, footL: foot(-0.12, 0.16) },
    { t: 0.21, pelvis: [0, base - 0.30, -0.52], pelvisTurn: [30, 0, 0], spine: [24, 0, 0], chest: [10, 0, 0], head: [-22, 0, 0], ...ready(0.14), ball: { at: [0, 0.45, -1.13], space: 'model', turn: [30, 0, 0] }, curl: [0.1, 0.1] },
    { t: CATCH, exact: true, pelvis: [0, base - 0.35, -0.72], pelvisTurn: [32, 0, 0], spine: [27, 0, 0], chest: [12, 0, 0], head: [-18, 0, 0], ...GRIP, ball: { at: [0, 0.45, -1.13], space: 'model', turn: [30, 0, 0] }, curl: [0.24, 0.24] },
    { t: 0.45, pelvis: [0, base - 0.26, -1.08], pelvisTurn: [24, 0, 0], spine: [18, 0, 0], ...HOLD, ball: inChest([0.01, -0.24, -0.36], [30, 0, 0]) },
    { t: 0.53, footL: foot(-0.12, 1.60) }, { t: 0.56, footR: foot(0.13, 0.86) },
    { t: 0.68, pelvis: [0, base - 0.12, -1.55], pelvisTurn: [12, 0, 0], spine: [8, 0, 0], chest: [4, 0, 0], head: [-4, 0, 0] },
    { t: 0.86, pelvis: [0, base - 0.05, -1.92], pelvisTurn: [5, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [0, 0, 0], ...HOLD, footL: foot(-0.12, 1.60), footR: foot(0.13, 2.05) },
  ];
  return travel(buildMove(body, null, keys, { seconds: 0.86 }), { hips: standingHips(body) });
}

/** Off the turf on the run: one foot lands beside the ball, both hands scoop it from the sides. */
function pickUp(body: RigBody): Take {
  /** Fingers along the turf. The ball lies with a point towards the player. */
  const scoop = (out: number) => { const hand = (s: number): Reach => ({ at: [s * out, 0, -0.01], space: 'ball', palm: [-s, 0, 0.25], fingers: [0, 1, -0.12], elbow: [s * 0.7, -0.6, 0.5] }); return { handL: hand(-1), handR: hand(1) }; };
  const base = body.rig.bind[3 + 1], ball = { at: [0, 0.10, -1.12] as Vec3, space: 'model' as const, turn: [88, 0, 0] as Vec3 };
  const keys: Key[] = [
    { t: 0, pelvis: [0, base - 0.08, 0.02], pelvisTurn: [8, 0, 0], spine: [8, 0, 0], chest: [0, 0, 0], head: [6, 0, 0], handL: chest([-0.24, -0.30, -0.28]), handR: chest([0.24, -0.30, -0.28]), curl: [0.3, 0.3], footL: foot(-0.12, 0.18), footR: foot(0.12, -0.42, { up: 0.16, pitch: 45 }) },
    { t: 0.20, footL: foot(-0.12, 0.18) }, { t: 0.22, footR: foot(0.24, 0.98) },
    { t: 0.27, pelvis: [-0.03, base - 0.42, -0.62], pelvisTurn: [44, 0, 0], spine: [34, 0, 0], chest: [12, 0, 0], head: [-30, 0, 0], ...scoop(0.15), ball, curl: [0.12, 0.12] },
    { t: 0.36, exact: true, pelvis: [-0.03, base - 0.47, -0.80], pelvisTurn: [48, 0, 0], spine: [38, 0, 0], chest: [14, 0, 0], head: [-26, 0, 0], ...scoop(WIDE), ball, curl: [0.3, 0.3] },
    { t: 0.52, pelvis: [0, base - 0.36, -1.16], pelvisTurn: [36, 0, 0], spine: [26, 0, 0], ...HOLD, ball: inChest([0.01, -0.33, -0.34], [55, 0, 0]) },
    { t: 0.60, footL: foot(-0.12, 1.72) }, { t: 0.62, footR: foot(0.24, 0.98) },
    { t: 0.76, pelvis: [0, base - 0.16, -1.66], pelvisTurn: [16, 0, 0], spine: [12, 0, 0], chest: [6, 0, 0], head: [-6, 0, 0] },
    { t: 0.95, pelvis: [0, base - 0.05, -2.06], pelvisTurn: [6, 0, 0], spine: [5, 0, 0], chest: [2, 0, 0], head: [0, 0, 0], ...HOLD, footL: foot(-0.12, 1.72), footR: foot(0.13, 2.20) },
  ];
  return travel(buildMove(body, null, keys, { seconds: 0.95 }), { hips: standingHips(body) });
}

/** Off one foot into the air, ball taken at the top of the jump, down on both feet. */
function catchJump(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], top = base + 0.54, G = 9.81, off = 0.017, down = 0.60, z = (t: number) => -0.05 - 1.35 * t;
  const height = (t: number) => top - G / 2 * (t - CATCH) ** 2;
  const air = (t: number, x: number, below: number, behind: number, pitch: number): Step => ({ at: [x, height(t) - below, z(t) + behind], heading: x * 40, pitch, down: false });
  const arc: Key[] = [0.06, 0.12, 0.18, 0.24, 0.36, 0.42, 0.48, 0.54].map(t => ({ t, pelvis: [0, height(t), z(t)] }));
  const land = -z(down) + 0.05;
  const keys: Key[] = [
    { t: 0, pelvis: [0, height(0), z(0)], pelvisTurn: [2, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [-20, 0, 0], handL: chest([-0.20, 0.24, -0.38], [0.8, 0, -0.4]), handR: chest([0.20, 0.24, -0.38], [-0.8, 0, -0.4]), curl: [0.3, 0.3], footL: foot(-0.10, 0, { pitch: 52 }), footR: { at: [0.13, 0.50, z(0) - 0.24], heading: 5, pitch: 20, down: false } },
    { t: off, footL: foot(-0.10, 0, { pitch: 56 }) },
    { t: 0.17, footL: air(0.17, -0.11, 0.99, 0.20, 58), footR: air(0.17, 0.14, 0.72, -0.26, 30) },
    { t: 0.17, ...ready(), ball: inChest([0, 0.72, -0.24], [-10, 0, 0]), chest: [-6, 0, 0], head: [-30, 0, 0], curl: [0.1, 0.1] },
    { t: CATCH, exact: true, pelvis: [0, top, z(CATCH)], pelvisTurn: [0, 0, 0], spine: [-3, 0, 0], ...GRIP, ball: inChest([0, 0.72, -0.24], [-10, 0, 0]), chest: [-7, 0, 0], head: [-30, 0, 0], curl: [0.24, 0.24], footL: air(CATCH, -0.12, 0.96, 0.14, 48), footR: air(CATCH, 0.14, 0.78, -0.18, 34) },
    { t: 0.46, ...HOLD, ball: inChest([0.01, 0.22, -0.42], [6, 0, 0]), chest: [2, 0, 0], head: [2, 0, 0], footL: air(0.46, -0.15, 0.93, 0.03, 34), footR: air(0.46, 0.16, 0.91, -0.10, 28) },
    { t: down, pelvis: [0, height(down), z(down)], pelvisTurn: [6, 0, 0], spine: [6, 0, 0], ...HOLD, footL: foot(-0.16, land - 0.10, { pitch: 24 }), footR: foot(0.16, land + 0.10, { pitch: 20 }) },
    { t: 0.66, footL: foot(-0.16, land - 0.10), footR: foot(0.16, land + 0.10) },
    { t: 0.74, pelvis: [0, base - 0.24, -land - 0.04], pelvisTurn: [16, 0, 0], spine: [14, 0, 0], chest: [6, 0, 0], head: [-12, 0, 0] },
    { t: 1.05, pelvis: [0, base - 0.03, -land + standingHips(body)[1]], pelvisTurn: [2, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...HOLD, footL: foot(-0.16, land - 0.10), footR: foot(0.16, land + 0.10) },
  ];
  return travel(buildMove(body, null, [...keys, ...arc].sort((a, b) => a.t - b.t), { seconds: 1.05 }), { hips: standingHips(body) });
}

/** Off the front foot, flat along the turf, both hands on the ball and the body down behind it. */
function diveOnBall(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], turn: Vec3 = [88, 0, 0], loose: Vec3 = [0, 0.10, -2.02], safe: Vec3 = [0.02, 0.10, -2.16];
  const palms = (out: number) => { const hand = (s: number): Reach => ({ at: [s * out, 0.005, -0.02], space: 'ball', palm: [-s, 0, 0.25], fingers: [0, 1, -0.25], elbow: [s, -0.35, 0.35] }); return { handL: hand(-1), handR: hand(1) }; };
  const keys: Key[] = [
    { t: 0, pelvis: [0, base - 0.08, 0.02], pelvisTurn: [10, 0, 0], spine: [8, 0, 0], chest: [0, 0, 0], head: [6, 0, 0], handL: chest([-0.24, -0.26, -0.30]), handR: chest([0.24, -0.26, -0.30]), curl: [0.3, 0.3], footL: foot(-0.12, 0.18), footR: foot(0.12, -0.42, { up: 0.16, pitch: 45 }) },
    { t: 0.17, footL: foot(-0.12, 0.18, { pitch: 30 }) }, { t: 0.18, footR: foot(0.13, 0.86) },
    { t: 0.20, pelvis: [0, base - 0.30, -0.66], pelvisTurn: [42, 0, 0], spine: [16, 0, 0], chest: [4, 0, 0], head: [-24, 0, 0] },
    { t: 0.28, footR: foot(0.13, 0.86, { pitch: 44 }) }, { t: 0.31, footR: foot(0.14, 0.82, { up: 0.075, pitch: 56 }) },
    { t: 0.32, ...palms(0.15), ball: { at: loose, space: 'model', turn }, pelvis: [0, 0.60, -1.12], pelvisTurn: [68, 0, 0], spine: [8, 0, 0], chest: [-2, 0, 0], head: [-38, 0, 0], curl: [0.12, 0.12], footL: foot(-0.14, 0.42, { up: 0.42, pitch: 78 }) },
    { t: 0.42, exact: true, ...palms(WIDE), ball: { at: loose, space: 'model', turn }, pelvis: [0, 0.37, -1.42], pelvisTurn: [80, 0, 0], spine: [-2, 0, 0], chest: [-6, 0, 0], head: [-44, 0, 0], curl: [0.3, 0.3], footL: foot(-0.16, 0.58, { up: 0.40, pitch: 88 }), footR: foot(0.16, 0.50, { up: 0.26, pitch: 84 }) },
    { t: 0.52, pelvis: [0, 0.17, -1.62], pelvisTurn: [86, 0, 0], spine: [-10, 0, 0], chest: [-10, 0, 0], head: [-36, 0, 0], footL: foot(-0.17, 0.68, { up: 0.16, pitch: 80 }), footR: foot(0.17, 0.64, { up: 0.08, pitch: 72 }) },
    { t: 0.60, footL: foot(-0.17, 0.74, { up: 0.03, pitch: 62 }), footR: foot(0.17, 0.74, { up: 0.03, pitch: 62 }) },
    { t: 0.72, ...palms(WIDE), ball: { at: safe, space: 'model', turn }, pelvis: [0, 0.14, -1.78], pelvisTurn: [87, 0, 0], spine: [-14, 0, 0], chest: [-14, 0, 0], head: [-20, 0, 0], footL: foot(-0.17, 0.80, { up: 0.025, pitch: 62, down: true }), footR: foot(0.17, 0.80, { up: 0.025, pitch: 62, down: true }) },
    { t: 0.95, ...palms(WIDE), ball: { at: safe, space: 'model', turn }, pelvis: [0, 0.14, -1.80], pelvisTurn: [87, 0, 0], spine: [-12, 0, 0], chest: [-10, 0, 0], head: [-8, 0, 0], curl: [0.34, 0.34], footL: foot(-0.17, 0.80, { up: 0.025, pitch: 62, down: true }), footR: foot(0.17, 0.80, { up: 0.025, pitch: 62, down: true }) },
  ];
  const t = buildMove(body, null, keys, { seconds: 0.95 });
  settle(t, body, false);
  return travel(t, { hips: standingHips(body) });
}

export function ballMoves(body: RigBody): BuiltMove[] {
  const out: BuiltMove[] = [];
  const pair = (id: 'passShort' | 'passLong' | 'offload', release: number, left: Take) =>
    out.push({ id: `${id}L`, part: 'upper', blend: 'ball', marks: { release }, take: left }, { id: `${id}R`, part: 'upper', blend: 'ball', marks: { release }, take: mirrorTake(left) });
  pair('passShort', timing.passShort, shortPass(body)); pair('passLong', timing.passLong, longPass(body)); pair('offload', timing.passShort, offload(body));
  out.push(
    { id: 'catchChest', part: 'upper', blend: 'ball', marks: { catch: CATCH }, take: catchChest(body) },
    { id: 'catchOverhead', part: 'upper', blend: 'ball', marks: { catch: CATCH }, take: catchOverhead(body) },
    { id: 'catchLow', part: 'full', blend: 'ball', marks: { catch: CATCH }, take: catchLow(body) },
    { id: 'catchJump', part: 'full', blend: 'ball', marks: { catch: CATCH }, take: catchJump(body) },
    { id: 'pickUp', part: 'full', blend: 'ball', marks: { gather: 0.36 }, take: pickUp(body) },
    { id: 'diveOnBall', part: 'full', arms: 3, blend: 'ball', marks: { gather: 0.42 }, take: diveOnBall(body) },
  );
  return out;
}
