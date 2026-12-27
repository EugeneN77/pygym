/**
 * Scoring, and what players show about it. The dive on file, CMU 128_11, turned out to be a slow roll over the back, so the
 * dive over the line is keyed by hand like the rest.
 */
import { FULL_CURL, MOVE_FPS } from '../../src/anim/moves';
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import { GRIP, gripTurn, HOLD } from './carry';
import type { BuiltMove } from './pack';
import { buildMove, type Base, type Key, type Reach, type Step, type Swing } from './poseKit';
import { settle, standingHips, travel, type Take } from './take';

const chest = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'chest', elbow, palm, fingers });
/** `ahead` is metres in front of where the move starts. */
const foot = (x: number, ahead: number, more: Partial<Step> & { up?: number } = {}): Step => { const { up = 0, ...rest } = more; return { at: [x, up, -ahead], heading: x < 0 ? -8 : 8, down: up === 0, ...rest }; };
/** The ball between both palms, with the fingers pointing this way. */
const gripped = (at: Vec3, fingers: Vec3, space: 'chest' | 'model' = 'chest'): Pick<Key, 'handL' | 'handR' | 'ball'> => ({ ...GRIP, ball: { at, space, turn: gripTurn([1, 0, 0], fingers) } });
/** Arms on their way back to running, and hanging at rest. */
const LOOSE: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.27, -0.30, -0.27], [-0.35, -0.8, 0.6]), handR: chest([0.27, -0.30, -0.27], [0.35, -0.8, 0.6]) };
const HANG: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.27, -0.46, -0.10], [-0.5, -0.5, 0.8]), handR: chest([0.27, -0.46, -0.10], [0.5, -0.5, 0.8]) };
/** Hands on the hips: thumbs behind, fingers in front, elbows out. */
const onHips = (x: number, y: number, z: number): Pick<Key, 'handL' | 'handR'> => {
  const hand = (s: number) => chest([s * x, y, z], [s * 1, -0.1, 0.45], [-s * 0.93, -0.3, 0.1], [-s * 0.2, -0.45, -0.85]);
  return { handL: hand(-1), handR: hand(1) };
};

const G = 9.81;
/** When the ball touches the turf, seconds. */
const GROUND = { dive: 0.55, easy: 0.60 };
/** Off the right foot at full speed, flat through the air with the ball out in front, and a slide on the chest. */
function dive(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], off = 0.15, land = 0.60, end = 1.45, speed = 6.6, onto = 4.2, flat = 0.188;
  const from = 0.86, rise = 0.62, height = (t: number) => from + rise * (t - off) - G / 2 * (t - off) ** 2;
  /** Hips from the start, metres ahead: through the air at full speed, then the turf takes it off them. */
  const ahead = (t: number) => (t <= land ? speed * t : speed * land + onto * (end - land) / 2.4 * (1 - (1 - Math.min(1, (t - land) / (end - land))) ** 2.4));
  const leg = (hip: number, knee: number, out: number, more: Partial<Swing> = {}): Swing => ({ hip, knee, out, point: 46, hips: true, ...more });
  const air: Key[] = [0.24, 0.31, 0.38, 0.45, GROUND.dive].map(t => ({ t, pelvis: [0, height(t), -ahead(t)] }));
  const slide: Key[] = [land, 0.68, 0.78, 0.9, 1.05, 1.2, end].map(t => ({ t, pelvis: [0, flat, -ahead(t)] }));
  const press: Vec3 = [0, -0.62, -0.78], out: Vec3 = [0, 0.77, -0.64], ground = GROUND.dive;
  const spot = (t: number, up: number): Vec3 => [0.01, up, -(ahead(t) + 1.02)];
  const keys: Key[] = [
    { t: 0, pelvis: [0, base - 0.10, 0], pelvisTurn: [14, 0, 0], spine: [10, 0, 0], chest: [2, 0, 0], head: [-4, 0, 0], ...HOLD, footR: foot(0.10, 0.42), footL: foot(-0.12, -0.36, { up: 0.24, pitch: 60 }) },
    { t: 0.08, pelvis: [0, base - 0.19, -ahead(0.08)], pelvisTurn: [34, 0, 0], footR: foot(0.10, 0.42, { pitch: 14 }), swingL: { hip: 46, knee: 80, point: 10 } },
    { t: off, pelvis: [0, from, -ahead(off)], pelvisTurn: [56, 0, 0], spine: [4, 0, 0], chest: [-4, 0, 0], head: [-30, 0, 0], footR: foot(0.10, 0.42, { pitch: 58 }) },
    { t: off + 0.05, swingL: leg(28, 60, 6) }, { t: off + 0.09, swingR: leg(-16, 22, 4) },
    { t: 0.30, pelvisTurn: [80, 0, 0], ...gripped([0.01, 0.55, -0.32], out), spine: [-6, 0, 0], chest: [-8, 0, 0], head: [-44, 0, 0] },
    { t: 0.38, swingL: leg(-6, 34, 8), swingR: leg(-10, 14, 7) },
    { t: 0.46, pelvisTurn: [91, 0, 0], spine: [-8, 0, 0], chest: [-10, 0, 0], head: [-46, 0, 0] },
    { t: ground, exact: true, ...gripped(spot(ground, 0.105), press, 'model'), curl: [0.3, 0.3], pelvisTurn: [94, 0, 0], spine: [-10, 0, 0], chest: [-8, 0, 0], head: [-40, 0, 0], swingL: leg(-10, 24, 9), swingR: leg(-12, 30, 8) },
    { t: land + 0.03, pelvisTurn: [88, 0, 0], spine: [-13, 0, 0] },
    { t: 0.70, ...gripped(spot(0.70, 0.105), press, 'model'), pelvisTurn: [87, 0, 0], spine: [-12, 0, 0], chest: [-10, 0, 0], head: [-34, 0, 0], swingL: leg(-6, 46, 9), swingR: leg(-8, 56, 8) },
    { t: 1.0, ...gripped(spot(1.0, 0.105), press, 'model'), swingL: leg(0, 26, 10), swingR: leg(0, 34, 9) },
    { t: end, ...gripped(spot(end, 0.105), press, 'model'), pelvisTurn: [87, 0, 0], spine: [-8, 0, 0], chest: [-6, 0, 0], head: [-16, 0, 0], swingL: leg(2, 6, 10), swingR: leg(2, 8, 9), curl: [0.32, 0.32] },
  ];
  const t = buildMove(body, null, [...keys, ...air, ...slide].sort((a, b) => a.t - b.t), { seconds: end, lag: 0.02 });
  settle(t, body, false);
  return travel(t, { hips: standingHips(body) });
}
/** Nobody near: three slowing steps, both hands put the ball down, and up again without it. */
function touchDown(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], at = GROUND.easy, spot: Vec3 = [0.02, 0.105, -1.98], press: Vec3 = [0, -0.80, -0.60];
  const l = foot(-0.17, 1.62, { heading: -14 }), r = foot(0.17, 1.32, { heading: 12 });
  return travel(buildMove(body, null, [
    { t: 0, pelvis: [0, base - 0.06, 0.02], pelvisTurn: [8, 0, 0], spine: [6, 0, 0], chest: [0, 0, 0], head: [4, 0, 0], ...HOLD, footL: foot(-0.12, 0.26), footR: foot(0.12, -0.40, { up: 0.18, pitch: 48 }) },
    { t: 0.16, footL: foot(-0.12, 0.26, { pitch: 34 }) }, { t: 0.13, footR: foot(0.12, 0.44, { up: 0.12, pitch: 10 }) },
    { t: 0.24, pelvis: [0, base - 0.17, -0.74], pelvisTurn: [22, 0, 0], spine: [16, 0, 0], chest: [6, 0, 0], head: [6, 0, 0], footR: r },
    { t: 0.32, footL: foot(-0.14, 0.92, { up: 0.12, pitch: 26 }) }, { t: 0.43, footL: l },
    { t: at, exact: true, pelvis: [0, base - 0.43, -1.36], pelvisTurn: [50, 0, 0], spine: [36, 0, 0], chest: [14, 0, 0], head: [-22, 0, 0], ...gripped(spot, press, 'model'), curl: [0.3, 0.3], footL: l, footR: r },
    { t: at + 0.09, pelvis: [0, base - 0.44, -1.39], ...gripped(spot, press, 'model'), curl: [0.2, 0.2] },
    { t: at + 0.22, pelvisTurn: [44, 0, 0], head: [-10, 0, 0], handL: { at: [-0.22, 0.27, -1.90], space: 'model' }, handR: { at: [0.25, 0.27, -1.90], space: 'model' }, curl: [0.12, 0.12] },
    { t: 1.05, pelvis: [0, base - 0.12, -1.47], pelvisTurn: [14, 0, 0], spine: [10, 0, 0], chest: [2, 0, 0], head: [-8, 0, 0], ...LOOSE },
    { t: 1.35, pelvis: [0, base - 0.02, -1.49 + standingHips(body)[1]], pelvisTurn: [2, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], head: [-4, 0, 0], ...HANG, curl: [0.35, 0.35], footL: l, footR: r },
  ], { seconds: 1.35 }), { hips: standingHips(body) });
}

/** Both arms up in a wide V, for the crowd. */
function armsUp(body: RigBody): Take {
  const up = (s: number, y: number, x: number): Reach => chest([s * x, y, -0.10], [s * 0.9, 0.1, 0.4], [-s * 0.5, 0.1, -0.85], [s * 0.25, 1, 0]);
  const v = (y: number, x = 0.50) => ({ handL: up(-1, y, x), handR: up(1, y, x) });
  return buildMove(body, null, [
    { t: 0, ...LOOSE, chest: [0, 0, 0], head: [0, 0, 0], curl: [0.4, 0.4] },
    { t: 0.16, handL: chest([-0.40, 0.02, -0.30], [-0.8, -0.6, 0.2]), handR: chest([0.40, 0.02, -0.30], [0.8, -0.6, 0.2]) },
    { t: 0.36, ...v(0.71), chest: [-8, 0, 0], head: [-14, 0, 0], curl: [FULL_CURL, FULL_CURL] },
    { t: 0.62, ...v(0.61, 0.56), chest: [-5, -3, 0] }, { t: 0.88, ...v(0.72), chest: [-9, 3, 0], head: [-16, 8, 0] }, { t: 1.14, ...v(0.62, 0.56), chest: [-6, -2, 0], head: [-14, -8, 0] }, { t: 1.40, ...v(0.71), chest: [-8, 0, 0], head: [-14, 0, 0] },
    { t: 1.68, handL: chest([-0.46, 0.0, -0.26], [-0.8, -0.6, 0.2]), handR: chest([0.46, 0.0, -0.26], [0.8, -0.6, 0.2]) },
    { t: 1.95, ...LOOSE, chest: [0, 0, 0], head: [0, 0, 0], curl: [0.35, 0.35] },
  ], { seconds: 1.95 });
}

/** The right fist goes up twice and is pulled down hard. */
function punches(body: RigBody): Take {
  const high = chest([0.30, 0.71, -0.14], [0.9, -0.1, 0.2], [-0.9, 0, 0.3], [0, 1, 0]), low = chest([0.26, 0.02, -0.38], [0.5, -0.9, 0.3], [-0.6, 0, 0.8], [0, 0.9, -0.45]);
  const left = chest([-0.27, -0.24, -0.30], [-0.4, -0.8, 0.5]);
  return buildMove(body, null, [
    { t: 0, ...LOOSE, chest: [0, 0, 0], head: [0, 0, 0], curl: [0.4, 0.4] },
    { t: 0.18, handR: low, handL: left, chest: [6, 8, 0], curl: [0.6, FULL_CURL] },
    { t: 0.36, handR: high, chest: [-5, -8, -3], head: [-8, 0, 0] },
    { t: 0.60, handR: low, chest: [9, 8, 2], head: [4, 4, 0], curl: [0.8, FULL_CURL] },
    { t: 0.80, handR: high, chest: [-6, -10, -3], head: [-10, 0, 0] }, { t: 1.08, handR: high, chest: [-4, -8, -3], head: [-8, 0, 0], curl: [0.8, FULL_CURL] },
    { t: 1.45, ...LOOSE, chest: [0, 0, 0], head: [0, 0, 0], curl: [0.35, 0.35] },
  ], { seconds: 1.45 });
}

/** Down, up off both feet with a fist in the air, and down again. */
function leap(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], hips = standingHips(body)[1], off = 0.34, up = 2.7, rest = base + 0.05, air = 2 * up / G, land = off + air;
  const y = (t: number) => rest + up * (t - off) - G / 2 * (t - off) ** 2, l = foot(-0.17, 0), r = foot(0.17, 0), end = land + 0.62;
  const leg = (hip: number, knee: number, out: number): Swing => ({ hip, knee, out, point: 34 });
  const fist = (at: Vec3) => chest(at, [0.9, 0, 0.2], [-0.9, 0, 0.3], [0, 1, 0]);
  return travel(buildMove(body, null, [
    { t: 0, pelvis: [0, base - 0.02, hips], pelvisTurn: [2, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...HANG, curl: [0.4, 0.5], footL: l, footR: r },
    { t: 0.19, pelvis: [0, base - 0.25, hips + 0.03], pelvisTurn: [28, 0, 0], spine: [12, 0, 0], chest: [4, 0, 0], head: [-20, 0, 0], handL: chest([-0.32, -0.38, 0.14], [-0.4, -0.4, 0.9]), handR: chest([0.32, -0.38, 0.14], [0.4, -0.4, 0.9]), curl: [0.8, FULL_CURL], footL: l, footR: r },
    { t: off, pelvis: [0, rest, hips - 0.03], pelvisTurn: [4, 0, 0], spine: [-2, 0, 0], chest: [-4, -6, 0], head: [-14, 0, 0], handR: chest([0.32, 0.12, -0.42], [0.8, -0.6, 0.2], [-0.8, 0, 0.5], [0, 0.9, -0.4]), handL: chest([-0.40, -0.10, -0.24], [-0.7, -0.7, 0.3]), footL: { ...l, pitch: 52 }, footR: { ...r, pitch: 52 } },
    ...[0.25, 0.5, 0.75].map(u => ({ t: off + air * u, pelvis: [0, y(off + air * u), hips - 0.03] as Vec3 })),
    { t: off + air * 0.35, swingL: leg(8, 62, 6), swingR: leg(20, 84, 5) },
    { t: off + air * 0.5 + 1e-3, handR: fist([0.28, 0.72, -0.08]), handL: chest([-0.50, -0.02, -0.10], [-0.6, -0.7, 0.3]), chest: [-8, -12, -4], head: [-16, 4, 0], pelvisTurn: [-4, 0, 0] },
    { t: off + air * 0.72, swingL: leg(14, 40, 6), swingR: leg(18, 46, 5) },
    { t: land, pelvis: [0, rest, hips - 0.02], pelvisTurn: [6, 0, 0], handR: fist([0.34, 0.44, -0.28]), footL: { ...l, pitch: 34 }, footR: { ...r, pitch: 34 } },
    { t: land + 0.07, footL: l, footR: r },
    { t: land + 0.17, pelvis: [0, base - 0.21, hips + 0.03], pelvisTurn: [22, 0, 0], spine: [10, 0, 0], chest: [2, 0, 0], head: [-16, 0, 0], handR: chest([0.34, 0.10, -0.40], [0.6, -0.8, 0.2]), handL: chest([-0.36, -0.10, -0.32], [-0.6, -0.8, 0.2]) },
    { t: end, pelvis: [0, base - 0.02, hips], pelvisTurn: [2, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [-2, 0, 0], ...HANG, curl: [0.4, 0.4], footL: l, footR: r },
  ], { seconds: end }), { hips: standingHips(body) });
}

/** The chest hangs over the hips, so these are further forward from there. */
const SLUMPED = onHips(0.185, -0.315, -0.10);
/** Hands on the hips, chin on the chest, a slow shake of the head. */
function headDown(body: RigBody): Take {
  const end = 3.4;
  return buildMove(body, null, [
    { t: 0, ...LOOSE, spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], curl: [0.4, 0.4] },
    { t: 0.6, ...SLUMPED, spine: [5, 0, 0], chest: [6, 0, 0], head: [30, 0, 0], curl: [0.35, 0.35] },
    { t: 1.1, spine: [6, 0, 0], chest: [8, 0, 0], head: [34, 14, 0] }, { t: 1.6, head: [35, -14, 0] }, { t: 2.1, head: [34, 8, 0], chest: [6, 0, 0] },
    { t: 2.8, ...SLUMPED, spine: [4, 0, 0], chest: [5, 0, 0], head: [26, 0, 0] },
    { t: end, ...LOOSE, spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], curl: [0.4, 0.4] },
  ], { seconds: end });
}

/** Bent double, hands on the knees, getting breath back. */
function handsOnKnees(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], hips = standingHips(body)[1], end = 3.5, l = foot(-0.21, 0, { heading: -12 }), r = foot(0.21, 0, { heading: 12 });
  const knee = (s: number): Reach => ({ at: [s * 0.158, 0.655, -0.138], space: 'model', elbow: [s * 0.9, 0, -0.5], palm: [-s * 0.1, -0.55, 0.85], fingers: [-s * 0.5, -0.75, -0.35] });
  const bent = (t: number, breath: number, more: Partial<Key> = {}): Key => ({ t, pelvis: [0, base - 0.13 - breath * 0.006, hips + 0.13], pelvisTurn: [38, 0, 0], spine: [10 + breath * 3, 0, 0], chest: [6 - breath * 5, 0, 0], head: [14 + breath * 4, 0, 0], ...more });
  const up: Omit<Key, 't'> = { pelvis: [0, base - 0.02, hips], pelvisTurn: [2, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [2, 0, 0], ...HANG, curl: [0.4, 0.4], footL: l, footR: r };
  return travel(buildMove(body, null, [
    { t: 0, ...up }, bent(0.65, 0, { handL: knee(-1), handR: knee(1), curl: [0.3, 0.3] }), bent(1.05, 1), bent(1.45, 0), bent(1.85, 1), bent(2.25, 0, { head: [10, 6, 0] }), bent(2.7, 1, { handL: knee(-1), handR: knee(1) }), { t: end, ...up },
  ], { seconds: end }), { hips: standingHips(body) });
}

/** Ball in both hands: down at it, a long look at the posts, a breath, down again, once more up, and set. */
function routine(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], hips = standingHips(body)[1], end = 3.2, l = foot(-0.13, 0), r = foot(0.13, 0);
  const at = (t: number, sway: number, look: Vec3, up: number, more: Partial<Key> = {}): Key => ({ t, pelvis: [sway, base - 0.03, hips], pelvisTurn: [4, sway * 60, sway * 40], spine: [4, 0, -sway * 30], chest: [2 - up * 6, 0, 0], head: look, ...more });
  const ball = (y: number, z: number, tip = 24): Partial<Key> => ({ ...HOLD, ball: { at: [0.01, y, z], space: 'chest', turn: [tip, 0, 0] } });
  return travel(buildMove(body, null, [
    at(0, 0, [10, 0, 0], 0, { ...HOLD, footL: l, footR: r }),
    at(0.5, 0.03, [30, 0, 0], 0, ball(-0.16, -0.38, 20)), at(1.0, -0.02, [-16, 0, 0], 0, ball(-0.15, -0.39)),
    at(1.45, -0.035, [-17, 0, 0], 1, ball(-0.12, -0.40)), at(1.9, 0.03, [30, 0, 0], -0.4, ball(-0.17, -0.38, 18)), at(2.45, 0.01, [-15, 0, 0], 0.2, ball(-0.12, -0.42)),
    at(end, 0, [12, 0, 0], 0, { ...HOLD, footL: l, footR: r }),
  ], { seconds: end }), { hips: standingHips(body) });
}

export function moodMoves(body: RigBody): BuiltMove[] {
  return [
    { id: 'diveScore', part: 'full', arms: 3, blend: 'ball', marks: { ground: GROUND.dive }, take: dive(body) },
    { id: 'touchDown', part: 'full', arms: 3, blend: 'ball', marks: { ground: GROUND.easy }, take: touchDown(body) },
    { id: 'celebrate1', part: 'upper', blend: 'run', marks: {}, take: armsUp(body) },
    { id: 'celebrate2', part: 'upper', arms: 2, blend: 'run', marks: {}, take: punches(body) },
    { id: 'celebrate3', part: 'full', blend: 'run', marks: {}, take: leap(body) },
    { id: 'dejected1', part: 'upper', blend: 'run', marks: {}, take: headDown(body) },
    { id: 'dejected2', part: 'full', blend: 'run', marks: {}, take: handsOnKnees(body) },
    { id: 'kickerRoutine', part: 'full', arms: 3, blend: 'run', marks: {}, take: routine(body) },
  ];
}

/** Standing with hands on hips, over the loop of somebody who just stands. */
export function handsOnHips(body: RigBody, idle: Pick<Base, 'rot' | 'root'>): Pick<Base, 'rot' | 'root'> {
  const take = buildMove(body, idle, [{ t: 0, ...onHips(0.195, -0.315, -0.05), spine: [3, 0, 0], head: [6, 0, 0] }], { seconds: (idle.rot.length - 1) / MOVE_FPS, lag: 0 });
  return { rot: take.rot, root: take.root };
}
