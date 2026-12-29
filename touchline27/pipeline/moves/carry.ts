/** How a player holds the ball: tucked under one arm, or in both hands in front of the chest. */
import { BALL, ballIn } from '../../src/core/ball';
import type { ClipSet } from '../../src/anim/clips';
import { BONE, BONES } from '../../src/anim/skeleton';
import { qinv, qmul, qrotate, type Quat, type Vec3 } from '../bvh';
import { MOTION_BUILD, type RigBody, type Shape } from './body';
import type { BuiltMove } from './pack';
import { buildMove, hands, type Reach } from './poseKit';
import { mirrorTake, shapeAt, type Take } from './take';

const WIDE = BALL.width / 2, TUCK: Vec3 = [0.24, -0.09, -0.2];
/** How far the ball may press into a shirt, metres. */
const PRESS = 0.006;
/** Which way fingers lie on the ball, as the ball sees it. */
const FINGERS: Vec3 = [0, 0.42, -0.907];

/**
 * How the ball is turned when both hands grip it with the right one on its `right` side and fingers pointing along
 * `fingers`: pitch, yaw and roll for a key.
 */
export function gripTurn(right: Vec3, fingers: Vec3): Vec3 {
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a: Vec3): Vec3 => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
  const x = unit(right), side = unit(cross(x, fingers)), along = cross(side, x);
  // Ball axes: x is the hands' axis, fingers lie along FINGERS, and the third is square to both.
  const third = cross([1, 0, 0], FINGERS), at = (row: number, axis: Vec3) => x[row] * axis[0] + along[row] * (FINGERS[0] * axis[0] + FINGERS[1] * axis[1] + FINGERS[2] * axis[2]) + side[row] * (third[0] * axis[0] + third[1] * axis[1] + third[2] * axis[2]);
  const Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], deg = -180 / Math.PI;
  return [Math.asin(Math.max(-1, Math.min(1, -at(1, Z)))) * deg, Math.atan2(at(0, Z), at(2, Z)) * deg, Math.atan2(at(1, [1, 0, 0]), at(1, Y)) * deg];
}

/** Both palms on the sides of the ball, forearms pointing forwards. */
export const GRIP: { handL: Reach; handR: Reach } = (() => {
  const a = -0.1, side = (s: number): Reach => ({
    at: [s * WIDE * Math.cos(a), 0, WIDE * Math.sin(a)], space: 'ball', palm: [-s * Math.cos(a), 0, -Math.sin(a)], fingers: FINGERS, elbow: [s * 0.5, -1, 0.15],
  });
  return { handL: side(-1), handR: side(1) };
})();

/** The ball in both hands in front of the chest. Catches end here and passes start here. */
export const HOLD = { ...GRIP, ball: { at: [0.02, -0.13, -0.4] as Vec3, space: 'chest' as const, turn: [24, 0, 0] as Vec3 }, curl: [0.32, 0.32] as [number, number] };

/** Holding poses, and where the ball sits in each hand: tucked left, tucked right, left palm, right palm. Seven numbers each. */
export function carries(bodies: readonly RigBody[], clips: ClipSet): { moves: BuiltMove[]; grips: Float32Array; clear: Float32Array } {
  const body = bodies[MOTION_BUILD];
  const both = buildMove(body, null, [{ t: 0, ...HOLD }], { seconds: 0.05 });
  // High and tight: the point rests in the hand, the side against the ribs, the forearm along the outside. Found by
  // searching for the hold that stays clear of the trunk through every stride with the straightest wrist.
  const right = buildMove(body, null, [{
    t: 0, ball: { at: TUCK, space: 'chest', turn: [85, 0, 0] }, curl: [0.3, 0.6],
    handR: { at: [0.061, 0.074, 0.051], space: 'ball', palm: [-0.70, -0.41, -0.59], fingers: [-1.34, 0.50, -0.79], elbow: [0.50, -1.10, 0.73] },
  }], { seconds: 0.05 });
  const left = mirrorTake(right);
  const add = (id: BuiltMove['id'], take: Take): BuiltMove => ({ id, part: 'upper', blend: 'run', marks: {}, take });
  return {
    moves: [add('carryL', left), add('carryR', right), add('carryBoth', both)],
    grips: Float32Array.from([held(body, left, 0), held(body, right, 1), held(body, both, 0), held(body, both, 1)].flat()),
    clear: Float32Array.from(bodies.flatMap(b => [clearance(b, left, held(body, left, 0), 0, clips), clearance(b, right, held(body, right, 1), 1, clips)].flat())),
  };
}

/** Where the ball is and how it is turned, as the hand sees it. */
function held(body: RigBody, take: Take, side: 0 | 1): number[] {
  const { q, p } = shapeAt(body, take, 0), bone = hands(body)[side].bone, ball = take.ball![0];
  const turn = qinv([...q.subarray(bone * 4, bone * 4 + 4)] as Quat);
  return [...qrotate(turn, [0, 1, 2].map(c => ball.at[c] - p[bone * 3 + c]) as Vec3), ...qmul(turn, ball.turn)];
}

/**
 * How much further out this build must hold a tucked ball for it to stay clear of their trunk, standing or in any stride.
 * Metres, as the chest sees it.
 */
function clearance(body: RigBody, take: Take, [x, y, z, ...turn]: number[], side: 0 | 1, clips: ClipSet): Vec3 {
  const N = BONES.length, S = BONE.spine4, bone = hands(body)[side].bone, out = side ? 1 : -1;
  const spin = (s: Shape, i: number) => [...s.q.subarray(i * 4, i * 4 + 4)] as Quat, seen = (s: Shape, v: ArrayLike<number>) =>
    qrotate(qinv(spin(s, S)), [0, 1, 2].map(c => v[c] - s.p[S * 3 + c]) as Vec3);
  // The ball in this build's hand.
  const holder = shapeAt(body, take, 0), inHand = qrotate(spin(holder, bone), [x, y, z]);
  const at = seen(holder, inHand.map((v, c) => v + holder.p[bone * 3 + c])), unturn = qinv(qmul(qinv(spin(holder, S)), qmul(spin(holder, bone), turn as Quat)));
  // Their trunk through standing and every stride.
  const skin: Vec3[] = [];
  for (const loop of clips.loops) for (let f = 0; f < loop.frames; f += Math.ceil(loop.frames / 8)) {
    const s = body.stand(loop.rot.subarray(f * N * 4, (f + 1) * N * 4), loop.root.subarray(f * 3, f * 3 + 3)), points = body.points(s, 'trunk');
    for (let i = 0; i < points.length; i += 3) { const v = seen(s, points.subarray(i, i + 3)); if (Math.hypot(v[0] - at[0], v[1] - at[1], v[2] - at[2]) < 0.3) skin.push(v); }
  }
  let move = 0;
  const way: Vec3 = [out * 0.8, 0, -0.6], deep = () => skin.reduce((worst, v) => Math.max(worst, ballIn(...qrotate(unturn, [0, 1, 2].map(c => v[c] - at[c] - way[c] * move) as Vec3))), 0);
  while (deep() > PRESS && move < 0.12) move += 0.004;
  return [way[0] * move, 0, way[2] * move];
}
