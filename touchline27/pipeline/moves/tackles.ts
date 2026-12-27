/**
 * Ten ways to be tackled, each for two players: the hit, a short drive, and the way down. Everybody is keyed in their own frame,
 * on the path that a carrier at 5 m/s takes. The game brings the bodies together exactly, see `src/anim/pairs.ts`.
 */
import { PART, type PartName } from '../../src/anim/bodyShape';
import { HOLD_SIZE, PAIRED } from '../../src/anim/pairs';
import type { MoveId } from '../../src/anim/moves';
import { bendLimb } from '../../src/anim/reach';
import { timing } from '../../src/config/timing';
import { HITS, paceAfterHit, type HitId } from '../../src/core/hits';
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import type { BuiltMove } from './pack';
import { buildMove, hangHand, type Key, type Reach, type Step, type Swing } from './poseKit';
import { ease, envelope, keep, mirrorTake, settle, shapeAt, type Take } from './take';

const SECONDS = 1.2, SPEED = 5;
/** Metres that the pair has come since the hit. */
const gone = (t: number) => { let d = 0; for (let s = 0; s < t; s += 0.005) d += paceAfterHit(SPEED, s) * Math.min(0.005, t - s); return d; };
/** That path as someone sees it who is turned to the right by `turn`. */
const pathFrom = (turn: number) => (t: number): [number, number] => { const d = gone(t); return [-d * Math.sin(turn), -d * Math.cos(turn)]; };

const chest = (at: Vec3, elbow?: Vec3): Reach => ({ at, space: 'chest', elbow });
const leg = (hip: number, knee: number, out = 4, point = 25, turn = 0): Swing => ({ hip, knee, out, point, turn, hips: true });
/** Flat on the turf with the head towards `way`, degrees to the right: on the front, back, left or right side. */
const lie = { front: (way = 0): Vec3 => [88, way, 0], back: (way = 0): Vec3 => [-86, way + 180, 0], left: (way = 0): Vec3 => [6, way + 80, -84], right: (way = 0): Vec3 => [6, way - 80, 84] };

type Keys = Key[];
type Way = (t: number) => [number, number];
const stepOn = (way: Way) => (t: number, x: number, ahead: number, more: Partial<Step> & { up?: number } = {}): Step => {
  const { up = 0, ...rest } = more, [px, pz] = way(t);
  return { at: [px + x, up, pz - ahead], heading: x < 0 ? -8 : 8, down: up === 0, ...rest };
};
/** Raises hands that would lie in the turf, by bending the elbow. */
function onTurf(t: Take, body: RigBody): void {
  (['L', 'R'] as const).forEach((side, k) => {
    const rise = envelope(t.rot.map((_, f) => Math.max(0, 0.004 - body.lowest(shapeAt(body, t, f), 'hands', side))), 2), limb = body.arms[k];
    rise.forEach((up, f) => {
      if (up < 1e-4) return;
      const shape = shapeAt(body, t, f), { q, p } = shape, w = limb.end * 3, hand = q.slice(limb.end * 4, limb.end * 4 + 4);
      // An elbow only folds so far: past that the hand slides out sideways.
      const o = limb.upper * 3, y = p[w + 1] + up - p[o + 1], x = p[w] - p[o], z = p[w + 2] - p[o + 2], near = 0.31 * body.armLength, out = Math.max(1, Math.sqrt(Math.max(0, near * near - y * y)) / Math.max(0.01, Math.hypot(x, z)));
      bendLimb(q, p, body.rig.bind, limb, p[o] + x * out, p[o + 1] + y, p[o + 2] + z * out);
      q.set(hand, limb.end * 4); hangHand(shape, body, limb.end);
      keep(t, f, shape);
    });
  });
}
const make = (body: RigBody, keys: Keys, way: Way, seconds = SECONDS): Take => { const t = buildMove(body, null, keys, { seconds, lag: 0.02, path: way }); settle(t, body, false); onTurf(t, body); return t; };

/** The carrier in full stride with the right foot down, as the hit arrives. */
const stride = (foot: ReturnType<typeof stepOn>): Keys => [
  { t: 0, pelvis: [0, 0.96, 0.02], pelvisTurn: [12, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], head: [-6, 0, 0], handL: chest([-0.26, -0.28, -0.26]), handR: chest([0.26, -0.28, -0.26]), curl: [0.3, 0.3], footR: foot(0.02, 0.11, 0.12), swingL: leg(21, 71, 3, 20) },
  { t: 0.07, footR: { ...foot(0.02, 0.11, 0.12), pitch: 14 } },
];
/** Hands go out to break the fall. */
const brace: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.36, 0.02, -0.34], [-0.7, -0.6, 0.3]), handR: chest([0.36, 0.02, -0.34], [0.7, -0.6, 0.3]) };
const flat: Pick<Key, 'handL' | 'handR'> = { handL: chest([-0.36, 0.16, -0.16], [-0.8, -0.4, 0.1]), handR: chest([0.36, 0.16, -0.16], [0.8, -0.4, 0.1]) };

const carriers: Record<'frontLegs' | 'frontWaist' | 'frontChest' | 'leftLegs' | 'leftWaist' | 'behindLegs' | 'behindWaist' | 'behindChest', (body: RigBody) => Take> = {
  /** Legs are stopped, the trunk carries on over the tackler. */
  frontLegs: body => { const way = pathFrom(0), foot = stepOn(way); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.90, 0.06], pelvisTurn: [26, -2, -2], spine: [8, 0, 0], chest: [6, 0, 0], head: [-14, 0, 0], swingL: leg(-6, 46), swingR: leg(6, 30) },
    { t: 0.35, pelvis: [-0.05, 0.82, 0.02], pelvisTurn: [36, -4, -6], spine: [8, 0, 0], chest: [6, 0, 0], head: [-26, 0, 0], ...brace, swingL: leg(-6, 30, 0), swingR: leg(0, 24, 0) },
    { t: 0.60, pelvis: [-0.12, 0.42, -0.26], pelvisTurn: [70, -6, -4], spine: [0, 0, 0], chest: [-2, 0, 0], head: [-36, 0, 0], swingL: leg(-8, 24, 2), swingR: leg(-4, 20, 2) },
    { t: 0.80, pelvis: [-0.11, 0.13, -0.42], pelvisTurn: lie.front(-6), spine: [-8, 0, 0], chest: [-8, 0, 0], head: [-22, 0, 0], ...flat, swingL: leg(-6, 20, 6, 50), swingR: leg(-4, 16, 6, 50) },
    { t: 1.2, pelvis: [-0.11, 0.13, -0.42], pelvisTurn: lie.front(-6), spine: [-6, 0, 0], chest: [-6, 0, 0], head: [-6, 20, 0], swingL: leg(-6, 12, 6, 55), swingR: leg(-4, 10, 6, 55) },
  ], way); },
  /** Folded over the shoulder, then down on the left side with the tackler in front. */
  frontWaist: body => { const way = pathFrom(0), foot = stepOn(way); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.92, 0.10], pelvisTurn: [16, 0, 0], spine: [10, 0, -2], chest: [8, 0, -2], head: [4, 0, 0], swingL: leg(-2, 40), swingR: leg(14, 26) },
    { t: 0.35, pelvis: [-0.04, 0.84, 0.10], pelvisTurn: [20, 2, -8], spine: [12, 0, -4], chest: [10, 0, -4], head: [-4, 0, 0], swingL: leg(8, 44), swingR: leg(24, 40) },
    { t: 0.58, pelvis: [-0.12, 0.42, -0.02], pelvisTurn: [30, 42, -56], spine: [16, 0, 0], chest: [10, 0, 0], head: [-10, 0, 14], swingL: leg(20, 44), swingR: leg(30, 52) },
    { t: 0.80, pelvis: [-0.16, 0.17, -0.06], pelvisTurn: lie.left(), spine: [10, 0, 0], chest: [6, 0, 0], head: [-4, 0, 10], swingL: leg(18, 40, 0, 35), swingR: leg(34, 62, -4, 35) },
    { t: 1.2, pelvis: [-0.16, 0.17, -0.06], pelvisTurn: lie.left(), spine: [8, 0, 0], chest: [4, 0, 0], head: [-2, 0, 14], swingL: leg(14, 34, 0, 40), swingR: leg(32, 60, -4, 40) },
  ], way); },
  /** Stood up, wrapped, and pulled over to the left. */
  frontChest: body => { const way = pathFrom(0), foot = stepOn(way), prop = foot(0.24, -0.16, 0.10); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.96, 0.06], pelvisTurn: [4, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], head: [6, 0, 0], footR: foot(0.14, 0.13, -0.16, { up: 0.12, pitch: 34 }), footL: foot(0.14, -0.13, 0.02, { up: 0.12, pitch: 14 }) },
    { t: 0.22, footL: prop },
    { t: 0.34, footL: { ...prop, pitch: 16 } },
    { t: 0.35, pelvis: [-0.06, 0.90, 0.03], pelvisTurn: [2, 4, -16], spine: [2, 0, -4], chest: [4, 0, -4], head: [2, 0, 6], swingR: leg(10, 34, 10) },
    { t: 0.45, swingL: leg(10, 34, 4) },
    { t: 0.58, pelvis: [-0.26, 0.50, 0.02], pelvisTurn: [4, 6, -54], spine: [6, 0, -4], chest: [6, 0, -2], head: [4, 0, 20], swingL: leg(26, 54, 2), swingR: leg(24, 44, 6) },
    { t: 0.80, pelvis: [-0.42, 0.17, 0.02], pelvisTurn: [4, 6, -84], spine: [8, 0, 2], chest: [6, 0, 2], head: [2, 0, 14], swingL: leg(28, 50, 0, 35), swingR: leg(22, 40, -2, 35) },
    { t: 1.2, pelvis: [-0.42, 0.17, 0.02], pelvisTurn: [4, 6, -86], spine: [6, 0, 2], chest: [4, 0, 2], head: [0, 0, 14], swingL: leg(26, 46, 0, 40), swingR: leg(20, 36, -2, 40) },
  ], way); },
  /** Legs swept to the right, down on the right hip and shoulder. */
  leftLegs: body => { const way = pathFrom(0), foot = stepOn(way); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0.05, 0.90, 0.02], pelvisTurn: [18, -4, -6], spine: [6, 0, -4], chest: [4, 0, -4], head: [-8, 0, 0], swingL: leg(0, 40, -2), swingR: leg(-2, 34, 6) },
    { t: 0.35, pelvis: [0.16, 0.74, -0.04], pelvisTurn: [36, -12, 12], spine: [10, 0, -8], chest: [6, 0, -4], head: [-20, 0, -6], ...brace, swingL: leg(6, 40, 0), swingR: leg(4, 36, 4) },
    { t: 0.58, pelvis: [0.24, 0.38, -0.18], pelvisTurn: [36, -42, 52], spine: [4, 0, 0], chest: [2, 0, 0], head: [-16, 0, -10], handR: chest([0.26, 0.04, -0.42], [0.7, -0.6, 0.3]), swingL: leg(12, 40, 2), swingR: leg(10, 34, 0) },
    { t: 0.80, pelvis: [0.28, 0.17, -0.26], pelvisTurn: lie.right(4), spine: [4, 0, 0], chest: [2, 0, 0], head: [-6, 0, -14], ...flat, handR: chest([0.16, 0.06, -0.46], [0.6, -0.7, 0.2]), swingL: leg(16, 38, 0, 40), swingR: leg(8, 26, 0, 40) },
    { t: 1.2, pelvis: [0.28, 0.17, -0.26], pelvisTurn: lie.right(4), spine: [4, 0, 0], chest: [2, 0, 0], head: [-2, 0, -14], swingL: leg(14, 34, 0, 45), swingR: leg(6, 22, 0, 45) },
  ], way); },
  /** Bent round the shoulder, driven sideways, down on the right side. */
  leftWaist: body => { const way = pathFrom(0), foot = stepOn(way), prop = foot(0.24, 0.24, 0.10); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0.05, 0.94, 0.02], pelvisTurn: [12, -2, 6], spine: [6, 0, -14], chest: [4, 0, -10], head: [-4, 0, -8], swingL: leg(6, 40, 6), footR: foot(0.14, 0.18, -0.12, { up: 0.12, pitch: 36 }) },
    { t: 0.22, footR: prop },
    { t: 0.33, footR: { ...prop, pitch: 18 } },
    { t: 0.35, pelvis: [0.16, 0.86, -0.02], pelvisTurn: [18, -8, 20], spine: [10, 0, -14], chest: [6, 0, -10], head: [-8, 0, -4], swingL: leg(14, 44, 6) },
    { t: 0.45, swingR: leg(4, 30, 2) },
    { t: 0.58, pelvis: [0.30, 0.46, -0.10], pelvisTurn: [22, -34, 58], spine: [8, 0, -4], chest: [6, 0, -2], head: [-8, 0, -14], swingL: leg(22, 46, 4), swingR: leg(16, 40, 0) },
    { t: 0.80, pelvis: [0.38, 0.17, -0.14], pelvisTurn: lie.right(14), spine: [8, 0, 0], chest: [4, 0, 0], head: [-4, 0, -14], ...flat, swingL: leg(26, 48, 0, 40), swingR: leg(16, 36, 0, 40) },
    { t: 1.2, pelvis: [0.38, 0.17, -0.14], pelvisTurn: lie.right(14), spine: [6, 0, 0], chest: [4, 0, 0], head: [-2, 0, -14], swingL: leg(24, 44, 0, 45), swingR: leg(14, 32, 0, 45) },
  ], way); },
  /** Clipped from behind and flat on the front. */
  behindLegs: body => { const way = pathFrom(0), foot = stepOn(way); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.90, -0.02], pelvisTurn: [22, 2, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-14, 0, 0], swingL: leg(-8, 34, 0), swingR: leg(0, 28, -2) },
    { t: 0.35, pelvis: [-0.04, 0.78, -0.12], pelvisTurn: [36, 2, 0], spine: [4, 0, 0], chest: [0, 0, 0], head: [-28, 0, 0], ...brace, swingL: leg(-6, 24, -2), swingR: leg(-2, 22, -3) },
    { t: 0.60, pelvis: [-0.08, 0.40, -0.36], pelvisTurn: [70, 4, 0], spine: [-4, 0, 0], chest: [-6, 0, 0], head: [-34, 0, 0], swingL: leg(-6, 18, 0), swingR: leg(-4, 16, -2) },
    { t: 0.80, pelvis: [-0.08, 0.13, -0.50], pelvisTurn: lie.front(6), spine: [-8, 0, 0], chest: [-8, 0, 0], head: [-20, 0, 0], ...flat, swingL: leg(-5, 18, 3, 55), swingR: leg(-4, 16, 3, 55) },
    { t: 1.2, pelvis: [-0.08, 0.13, -0.50], pelvisTurn: lie.front(6), spine: [-6, 0, 0], chest: [-6, 0, 0], head: [-6, -20, 0], swingL: leg(-5, 10, 3, 58), swingR: leg(-4, 9, 3, 58) },
  ], way); },
  /** Dragged back at the hips, knees first, then the front. */
  behindWaist: body => { const way = pathFrom(0), foot = stepOn(way); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.90, 0.02], pelvisTurn: [14, 0, 0], spine: [8, 0, 0], chest: [6, 0, 0], head: [-6, 0, 0], swingL: leg(14, 60, 3), swingR: leg(0, 38, 3, 18) },
    { t: 0.35, pelvis: [-0.04, 0.72, -0.04], pelvisTurn: [28, 4, -4], spine: [14, 0, 0], chest: [10, 0, 0], head: [-20, 0, 0], ...brace, swingL: leg(22, 74, 3), swingR: leg(12, 66, 3) },
    { t: 0.58, pelvis: [-0.10, 0.38, -0.20], pelvisTurn: [62, 6, -6], spine: [6, 0, 0], chest: [4, 0, 0], head: [-32, 0, 0], swingL: leg(16, 60, 4), swingR: leg(8, 50, 4) },
    { t: 0.80, pelvis: [-0.14, 0.14, -0.34], pelvisTurn: lie.front(-4), spine: [-4, 0, 0], chest: [-4, 0, 0], head: [-22, 0, 0], ...flat, swingL: leg(-3, 26, 6, 50), swingR: leg(-4, 18, 5, 55) },
    { t: 1.2, pelvis: [-0.14, 0.13, -0.34], pelvisTurn: lie.front(-4), spine: [-5, 0, 0], chest: [-5, 0, 0], head: [-6, 18, 0], swingL: leg(-5, 14, 6, 55), swingR: leg(-4, 10, 5, 58) },
  ], way); },
  /** Held round the arms and turned over to the right. */
  behindChest: body => { const way = pathFrom(0), foot = stepOn(way), prop = foot(0.24, 0.18, 0.14); return make(body, [...stride(foot),
    { t: 0.14, pelvis: [0, 0.95, -0.02], pelvisTurn: [4, 0, 2], spine: [-2, 0, 0], chest: [-4, 0, 0], head: [2, 0, 0], swingL: leg(18, 50, 4), footR: foot(0.14, 0.14, -0.10, { up: 0.12, pitch: 34 }) },
    { t: 0.22, footR: prop },
    { t: 0.33, footR: { ...prop, pitch: 16 } },
    { t: 0.35, pelvis: [0.08, 0.88, -0.04], pelvisTurn: [2, -4, 18], spine: [0, 0, 4], chest: [0, 0, 2], head: [2, 0, -8], swingL: leg(26, 46, 8) },
    { t: 0.45, swingR: leg(12, 34, 2) },
    { t: 0.58, pelvis: [0.28, 0.48, -0.04], pelvisTurn: [4, -8, 56], spine: [4, 0, 4], chest: [4, 0, 2], head: [2, 0, -18], swingL: leg(26, 50, 4), swingR: leg(24, 48, 0) },
    { t: 0.80, pelvis: [0.44, 0.17, -0.04], pelvisTurn: [6, -8, 84], spine: [6, 0, 0], chest: [4, 0, 0], head: [0, 0, -14], ...flat, swingL: leg(24, 44, 0, 38), swingR: leg(28, 50, 0, 38) },
    { t: 1.2, pelvis: [0.44, 0.17, -0.04], pelvisTurn: [6, -8, 86], spine: [6, 0, 0], chest: [4, 0, 0], head: [0, 0, -14], swingL: leg(22, 40, 0, 42), swingR: leg(26, 46, 0, 42) },
  ], way); },
};

type Arms = Pick<Key, 'handL' | 'handR'>;
/** Arms wide and low on the way in. */
const open = (low: number): Arms => ({ handL: chest([-0.40, low, -0.34], [-0.8, -0.5, 0.2]), handR: chest([0.40, low, -0.34], [0.8, -0.5, 0.2]) });
/** Arms as running has them. */
const ready: Arms = { handL: chest([-0.31, -0.20, -0.32], [-0.6, -0.75, 0.3]), handR: chest([0.31, -0.20, -0.32], [0.6, -0.75, 0.3]) };
/** Arms round the carrier. `reach` is how far ahead the hands meet. The elbow on the side of the shoulder that hits stays out wide. */
const wrap = (hits: 'L' | 'R' | '', reach: number, wide = 0.16, low = 0): Arms => ({ handL: chest([-wide, low, -reach], hits === 'L' ? [-1, 0, 0.1] : [-0.6, -0.75, 0.25]), handR: chest([wide, low, -reach], hits === 'R' ? [1, 0, 0.1] : [0.6, -0.75, 0.25]) });

/** A hand that has let go, out of the way beside the head. */
const aside = { L: chest([-0.38, 0.14, -0.26], [-0.8, -0.5, 0.2]), R: chest([0.38, 0.14, -0.26], [0.8, -0.5, 0.2]) };
/** Or folded in front of the player's own chest. */
const tucked = { L: chest([-0.20, -0.10, -0.22], [-0.8, -0.5, 0.2]), R: chest([0.20, -0.10, -0.22], [0.8, -0.5, 0.2]) };

const tacklers: Record<keyof typeof carriers, (body: RigBody) => Take> = {
  /** Right shoulder into the thighs, head outside them, driven back and down beside the legs. */
  frontLegs: body => { const way = pathFrom(Math.PI), foot = stepOn(way), first = foot(0.02, 0.14, -0.10), next = foot(0.23, -0.16, -0.22); return make(body, [
    { t: 0, pelvis: [0, 0.80, 0.02], pelvisTurn: [30, 0, 0], spine: [12, 0, 0], chest: [6, 0, 0], head: [-34, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, footL: foot(0, -0.14, -0.42, { up: 0.06, pitch: 46 }) },
    { t: 0.08, ...open(-0.1) },
    { t: 0.10, footR: { ...first, pitch: 0 } },
    { t: 0.14, pelvis: [-0.044, 0.555, -0.387], pelvisTurn: [42, -6, 0], spine: [14, -4, 0], chest: [4, -6, 0], head: [-26, 4, -16], ...wrap('R', 0.42), curl: [0.5, 0.5], footL: foot(0.14, -0.16, -0.30, { up: 0.10, pitch: 40 }) },
    { t: 0.22, footL: next, footR: foot(0.22, 0.14, -0.10, { up: 0.08, pitch: 30 }) },
    { t: 0.33, footL: { ...next, pitch: 10 } },
    { t: 0.35, pelvis: [-0.131, 0.57, -0.374], pelvisTurn: [50, 0, -4], spine: [12, -4, 0], chest: [2, -6, 0], head: [-26, 2, -18], ...wrap('R', 0.40), curl: [0.42, 0.42], swingR: leg(24, 44, 4) },
    { t: 0.45, swingL: leg(40, 70, 6) },
    { t: 0.58, pelvis: [-0.172, 0.306, -0.16], pelvisTurn: [58, 30, -34], spine: [8, 0, 0], chest: [4, 0, 0], head: [-16, -6, 0], ...wrap('R', 0.38), swingL: leg(32, 62, 4), swingR: leg(26, 50, 2) },
    { t: 0.80, pelvis: [-0.33, 0.165, -0.11], pelvisTurn: [26, 62, -70], spine: [10, 0, 0], chest: [6, 0, 0], head: [-10, 0, 10], ...wrap('R', 0.36), swingL: leg(26, 48, 2, 40), swingR: leg(36, 58, -4, 40) },
    { t: 1.2, pelvis: [-0.33, 0.165, -0.11], pelvisTurn: [22, 66, -74], spine: [10, 0, 0], chest: [6, 0, 0], head: [-6, 0, 12], swingL: leg(24, 44, 2, 45), swingR: leg(34, 56, -4, 45) },
  ], way); },
  /** Right shoulder into the stomach, head under the armpit, back two steps and down facing the carrier. */
  frontWaist: body => { const way = pathFrom(Math.PI), foot = stepOn(way), first = foot(0.02, 0.15, -0.12), next = foot(0.23, -0.16, -0.24); return make(body, [
    { t: 0, pelvis: [0, 0.88, 0.02], pelvisTurn: [24, 0, 0], spine: [10, 0, 0], chest: [6, 0, 0], head: [-28, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, footL: foot(0, -0.14, -0.42, { up: 0.06, pitch: 46 }) },
    { t: 0.08, ...open(-0.06) },
    { t: 0.10, footR: { ...first, pitch: 0 } },
    { t: 0.14, pelvis: [-0.001, 0.64, -0.295], pelvisTurn: [32, -6, 0], spine: [12, -4, 0], chest: [4, -6, 0], head: [-22, 4, -16], ...wrap('R', 0.42), curl: [0.5, 0.5], footL: foot(0.14, -0.16, -0.32, { up: 0.10, pitch: 40 }) },
    { t: 0.22, footL: next, footR: foot(0.22, 0.15, -0.10, { up: 0.08, pitch: 30 }) },
    { t: 0.33, footL: { ...next, pitch: 10 } },
    { t: 0.35, pelvis: [-0.29, 0.514, -0.12], pelvisTurn: [36, 0, -8], spine: [12, -4, 0], chest: [4, -6, 0], head: [-20, 2, -18], ...wrap('R', 0.40), curl: [0.42, 0.42], swingR: leg(20, 50, 4) },
    { t: 0.45, swingL: leg(40, 76, 6) },
    { t: 0.58, pelvis: [-0.17, 0.389, 0.06], pelvisTurn: [38, 38, -46], spine: [12, 0, 0], chest: [6, 0, 0], head: [-10, 0, -4], ...wrap('R', 0.38), handR: tucked.R, swingL: leg(40, 72, 4), swingR: leg(30, 60, 2) },
    { t: 0.80, pelvis: [-0.295, 0.204, 0.029], pelvisTurn: lie.left(), spine: [12, 0, 0], chest: [6, 0, 0], head: [-6, 0, 10], ...wrap('R', 0.36), handR: tucked.R, swingL: leg(30, 56, 2, 40), swingR: leg(42, 66, -4, 40) },
    { t: 1.2, pelvis: [-0.295, 0.204, 0.029], pelvisTurn: lie.left(), spine: [12, 0, 0], chest: [6, 0, 0], head: [-4, 0, 12], swingL: leg(28, 52, 2, 45), swingR: leg(40, 64, -4, 45) },
  ], way); },
  /** Chest to chest, arms round the carrier's arms, and over to the right. */
  frontChest: body => { const way = pathFrom(Math.PI), foot = stepOn(way), first = foot(0.02, 0.15, -0.10), next = foot(0.23, -0.17, -0.24); return make(body, [
    { t: 0, pelvis: [0, 0.94, 0.03], pelvisTurn: [16, 0, 0], spine: [4, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, footL: foot(0, -0.14, -0.40, { up: 0.06, pitch: 44 }) },
    { t: 0.08, ...open(0.02) },
    { t: 0.10, footR: { ...first, pitch: 0 } },
    { t: 0.14, pelvis: [0.027, 0.875, 0.003], pelvisTurn: [16, 0, 0], spine: [6, 0, 0], chest: [6, 0, 0], head: [-12, 0, -12], ...wrap('', 0.40, 0.26), curl: [0.5, 0.5], footL: foot(0.14, -0.16, -0.32, { up: 0.10, pitch: 40 }) },
    { t: 0.22, footL: next, footR: foot(0.22, 0.15, -0.10, { up: 0.08, pitch: 30 }) },
    { t: 0.33, footL: { ...next, pitch: 10 } },
    { t: 0.35, pelvis: [0.093, 0.955, -0.116], pelvisTurn: [14, -4, 14], spine: [6, 0, 4], chest: [6, 0, 4], head: [-10, 0, -16], ...wrap('', 0.38, 0.26), curl: [0.42, 0.42], swingR: leg(16, 46, 4) },
    { t: 0.45, swingL: leg(24, 50, 8) },
    { t: 0.58, pelvis: [0.197, 0.522, 0.049], pelvisTurn: [10, -6, 54], spine: [6, 0, 2], chest: [6, 0, 2], head: [-6, 0, -22], ...wrap('', 0.36, 0.26), swingL: leg(28, 50, 4), swingR: leg(30, 60, 0) },
    { t: 0.80, pelvis: [0.403, 0.162, 0.119], pelvisTurn: [8, -6, 84], spine: [8, 0, 0], chest: [6, 0, 0], head: [-4, 0, -14], ...wrap('', 0.36, 0.24), swingL: leg(26, 46, 0, 38), swingR: leg(30, 54, 0, 38) },
    { t: 1.2, pelvis: [0.403, 0.162, 0.119], pelvisTurn: [8, -6, 86], spine: [8, 0, 0], chest: [6, 0, 0], head: [-2, 0, -14], swingL: leg(24, 42, 0, 42), swingR: leg(28, 50, 0, 42) },
  ], way); },
  /** Left shoulder into the side of the thigh, head behind the legs, sliding along on the front. */
  leftLegs: body => { const way = pathFrom(Math.PI / 2), foot = stepOn(way), first = foot(0.02, -0.10, 0.04); return make(body, [
    { t: 0, pelvis: [0, 0.78, 0.0], pelvisTurn: [32, 0, 0], spine: [12, 0, 0], chest: [4, 0, 0], head: [-34, 0, 0], ...ready, curl: [0.58, 0.58], footL: first, footR: foot(0, 0.16, -0.42, { up: 0.08, pitch: 50 }) },
    { t: 0.05, footL: { ...first, pitch: 24 } },
    { t: 0.08, ...open(-0.1) },
    { t: 0.14, pelvis: [0.062, 0.553, -0.228], pelvisTurn: [44, 6, 0], spine: [14, 4, 0], chest: [4, 6, 0], head: [-26, -4, 16], ...wrap('L', 0.42), curl: [0.5, 0.5] },
    { t: 0.19, swingL: leg(26, 50, 4), swingR: leg(14, 40, 4) },
    { t: 0.35, pelvis: [0.026, 0.383, -0.255], pelvisTurn: [56, 4, 0], spine: [10, 4, 0], chest: [2, 6, 0], head: [-26, -4, 16], ...wrap('L', 0.42), curl: [0.42, 0.42], swingL: leg(26, 54, 6), swingR: leg(14, 44, 6) },
    { t: 0.58, pelvis: [0.072, 0.222, -0.209], pelvisTurn: [84, -4, 0], spine: [0, 0, 0], chest: [-2, 0, 0], head: [-20, 8, 8], ...wrap('L', 0.42), handR: aside.R, swingL: leg(10, 34, 6, 45), swingR: leg(4, 26, 6, 45) },
    { t: 0.80, pelvis: [0.072, 0.137, -0.021], pelvisTurn: lie.front(-4), spine: [-4, 0, 0], chest: [-4, 0, 0], head: [-18, 10, 4], ...wrap('L', 0.42), handR: aside.R, swingL: leg(-2, 20, 6, 52), swingR: leg(-4, 14, 6, 52) },
    { t: 1.2, pelvis: [0.072, 0.137, -0.021], pelvisTurn: lie.front(-4), spine: [-5, 0, 0], chest: [-5, 0, 0], head: [-10, 16, 0], swingL: leg(-4, 12, 6, 56), swingR: leg(-5, 9, 6, 56) },
  ], way); },
  /** Left shoulder into the ribs, head behind the back, driving through and down. */
  leftWaist: body => { const way = pathFrom(Math.PI / 2), foot = stepOn(way), first = foot(0.02, -0.10, 0.02); return make(body, [
    { t: 0, pelvis: [0, 0.86, 0.02], pelvisTurn: [26, 0, 0], spine: [10, 0, 0], chest: [4, 0, 0], head: [-28, 0, 0], ...ready, curl: [0.58, 0.58], footL: first, footR: foot(0, 0.16, -0.44, { up: 0.08, pitch: 48 }) },
    { t: 0.05, footL: { ...first, pitch: 20 } },
    { t: 0.08, ...open(-0.06) },
    { t: 0.14, pelvis: [0.036, 0.711, -0.184], pelvisTurn: [34, 6, 0], spine: [12, 4, 0], chest: [4, 6, 0], head: [-22, -4, 16], ...wrap('L', 0.42), curl: [0.5, 0.5] },
    { t: 0.19, swingL: leg(22, 50, 4), swingR: leg(24, 44, 6) },
    { t: 0.35, pelvis: [-0.05, 0.626, -0.267], pelvisTurn: [44, 4, 0], spine: [12, 4, 0], chest: [2, 6, 0], head: [-22, -4, 16], ...wrap('L', 0.42), curl: [0.42, 0.42], swingL: leg(28, 60, 6), swingR: leg(20, 50, 6) },
    { t: 0.58, pelvis: [0.053, 0.408, -0.153], pelvisTurn: [76, -4, 0], spine: [6, 0, 0], chest: [0, 0, 0], head: [-22, 6, 10], ...wrap('L', 0.42), handR: aside.R, swingL: leg(22, 52, 6), swingR: leg(12, 40, 6) },
    { t: 0.80, pelvis: [0.038, 0.094, 0.084], pelvisTurn: lie.front(-4), spine: [-2, 0, 0], chest: [-4, 0, 0], head: [-18, 10, 4], ...wrap('L', 0.42), handR: aside.R, swingL: leg(0, 24, 6, 50), swingR: leg(-3, 16, 6, 52) },
    { t: 1.2, pelvis: [0.038, 0.084, 0.084], pelvisTurn: lie.front(-4), spine: [-5, 0, 0], chest: [-5, 0, 0], head: [-10, 16, 0], swingL: leg(-4, 14, 6, 55), swingR: leg(-5, 10, 6, 56) },
  ], way); },
  /** A dive at the legs from behind: left shoulder on the thighs, sliding down to the shins. */
  behindLegs: body => { const way = pathFrom(0), foot = stepOn(way), first = foot(0.02, 0.10, -0.06); return make(body, [
    { t: 0, pelvis: [0, 0.80, 0.0], pelvisTurn: [34, 0, 0], spine: [10, 0, 0], chest: [2, 0, 0], head: [-34, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, swingL: leg(35, 82, 3, 20) },
    { t: 0.05, footR: { ...first, pitch: 28 } },
    { t: 0.08, ...open(-0.08) },
    { t: 0.14, pelvis: [0.021, 0.595, -0.17], pelvisTurn: [46, 6, 0], spine: [14, 4, 0], chest: [2, 6, 0], head: [-28, -4, 16], ...wrap('L', 0.42), curl: [0.5, 0.5] },
    { t: 0.19, swingL: leg(6, 34, 3), swingR: leg(0, 30, 3) },
    { t: 0.35, pelvis: [-0.005, 0.307, -0.115], pelvisTurn: [62, 2, 0], spine: [8, 4, 0], chest: [0, 4, 0], head: [-28, -4, 16], ...wrap('L', 0.42), curl: [0.42, 0.42], swingL: leg(8, 34, 4), swingR: leg(4, 28, 4) },
    { t: 0.58, pelvis: [0.172, 0.186, -0.023], pelvisTurn: [86, -8, 0], spine: [-2, 0, 0], chest: [-6, 0, 0], head: [-24, 6, 8], ...wrap('L', 0.44), handL: aside.L, swingL: leg(2, 24, 5, 48), swingR: leg(-2, 20, 5, 48) },
    { t: 0.80, pelvis: [0.236, 0.096, 0.122], pelvisTurn: lie.front(-10), spine: [-6, 0, 0], chest: [-6, 0, 0], head: [-20, 6, 4], ...wrap('L', 0.46), handL: aside.L, swingL: leg(-4, 14, 6, 54), swingR: leg(-5, 12, 6, 54) },
    { t: 1.2, pelvis: [0.236, 0.096, 0.122], pelvisTurn: lie.front(-10), spine: [-5, 0, 0], chest: [-5, 0, 0], head: [-10, 14, 0], swingL: leg(-5, 9, 6, 57), swingR: leg(-5, 8, 6, 57) },
  ], way); },
  /** Left shoulder on the hip from behind, hanging on, down on the right side at the carrier's flank. */
  behindWaist: body => { const way = pathFrom(0), foot = stepOn(way), first = foot(0.02, 0.10, 0.0); return make(body, [
    { t: 0, pelvis: [0, 0.88, 0.02], pelvisTurn: [26, 0, 0], spine: [8, 0, 0], chest: [4, 0, 0], head: [-26, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, swingL: leg(29, 74, 3, 20) },
    { t: 0.05, footR: { ...first, pitch: 30 } },
    { t: 0.08, ...open(-0.04) },
    { t: 0.14, pelvis: [0.005, 0.904, -0.014], pelvisTurn: [32, 6, 0], spine: [12, 4, 0], chest: [4, 6, 0], head: [-20, -4, 16], ...wrap('L', 0.42), curl: [0.5, 0.5] },
    { t: 0.19, swingL: leg(26, 44, 3), swingR: leg(6, 40, 3) },
    { t: 0.35, pelvis: [0.14, 0.556, -0.166], pelvisTurn: [42, 0, 8], spine: [12, 4, 0], chest: [4, 6, 0], head: [-20, -4, 16], ...wrap('L', 0.42), curl: [0.42, 0.42], swingL: leg(20, 54, 4), swingR: leg(14, 50, 4) },
    { t: 0.58, pelvis: [0.208, 0.352, -0.104], pelvisTurn: [46, -36, 40], spine: [8, 0, 0], chest: [4, 0, 0], head: [-14, 0, 4], ...wrap('L', 0.40), swingL: leg(26, 54, 3), swingR: leg(18, 44, 3) },
    { t: 0.80, pelvis: [0.28, 0.188, -0.003], pelvisTurn: [22, -66, 74], spine: [8, 0, 0], chest: [4, 0, 0], head: [-8, 0, -10], ...wrap('L', 0.38), swingL: leg(34, 56, -2, 40), swingR: leg(20, 40, 2, 42) },
    { t: 1.2, pelvis: [0.28, 0.188, -0.003], pelvisTurn: [18, -70, 78], spine: [8, 0, 0], chest: [4, 0, 0], head: [-6, 0, -12], swingL: leg(32, 54, -2, 45), swingR: leg(18, 36, 2, 46) },
  ], way); },
  /** Arms round the arms from behind, turned over to the right with the carrier. */
  behindChest: body => { const way = pathFrom(0), foot = stepOn(way), first = foot(0.02, 0.12, 0.06), prop = foot(0.24, 0.18, 0.10); return make(body, [
    { t: 0, pelvis: [0, 0.95, 0.02], pelvisTurn: [16, 0, 0], spine: [4, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0], ...ready, curl: [0.58, 0.58], footR: first, swingL: leg(20, 64, 3, 20) },
    { t: 0.08, footR: { ...first, pitch: 24 } },
    { t: 0.08, ...open(0.04) },
    { t: 0.14, pelvis: [0.067, 0.948, -0.163], pelvisTurn: [14, 0, 2], spine: [4, 0, 0], chest: [6, 0, 0], head: [-10, 0, 12], ...wrap('', 0.36, 0.28), curl: [0.5, 0.5], swingL: leg(18, 44, 4), footR: foot(0.14, 0.14, -0.16, { up: 0.10, pitch: 34 }) },
    { t: 0.22, footR: prop },
    { t: 0.33, footR: { ...prop, pitch: 20 } },
    { t: 0.35, pelvis: [0.08, 0.855, -0.087], pelvisTurn: [12, -4, 16], spine: [6, 0, 4], chest: [6, 0, 2], head: [-10, 0, 8], ...wrap('', 0.36, 0.28), curl: [0.42, 0.42], swingL: leg(26, 48, 8) },
    { t: 0.45, swingR: leg(16, 40, 2) },
    { t: 0.58, pelvis: [0.287, 0.482, -0.144], pelvisTurn: [10, -8, 56], spine: [8, 0, 2], chest: [6, 0, 0], head: [-6, 0, -12], ...wrap('', 0.36, 0.26), swingL: leg(28, 52, 4), swingR: leg(26, 52, 0) },
    { t: 0.80, pelvis: [0.458, 0.133, 0.007], pelvisTurn: [8, -8, 84], spine: [8, 0, 0], chest: [6, 0, 0], head: [-4, 0, -14], ...wrap('', 0.36, 0.24), swingL: leg(26, 46, 0, 38), swingR: leg(30, 52, 0, 38) },
    { t: 1.2, pelvis: [0.458, 0.133, 0.027], pelvisTurn: [8, -8, 86], spine: [8, 0, 0], chest: [6, 0, 0], head: [-2, 0, -14], swingL: leg(24, 42, 0, 42), swingR: leg(28, 48, 0, 42) },
  ], way); },
};

/** Low, long and too late: the arms close on air, a hand saves the fall, and up again. */
function miss(body: RigBody): Take {
  const pace = (t: number) => 5.5 - 3.3 * ease(t / 0.7), way: Way = t => { let d = 0; for (let s = 0; s < t; s += 0.005) d += pace(s) * Math.min(0.005, t - s); return [0, -d]; }, foot = stepOn(way), grab = timing.tackle;
  const a = foot(0.02, 0.12, 0.14), b = foot(0.30, -0.15, 0.46), c = foot(0.68, 0.15, 0.36), d = foot(0.96, -0.12, 0.30);
  return buildMove(body, null, [
    { t: 0, pelvis: [0, 0.94, 0.03], pelvisTurn: [16, 0, 0], spine: [4, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0], handL: chest([-0.27, -0.30, -0.27]), handR: chest([0.27, -0.30, -0.27]), curl: [0.3, 0.3], footR: a, footL: foot(0, -0.10, -0.36, { up: 0.14, pitch: 46 }) },
    { t: 0.13, footR: { ...a, pitch: 34 } },
    { t: 0.17, footL: foot(0.17, -0.14, 0.12, { up: 0.16, pitch: 20 }), footR: { ...a, pitch: 48 } },
    { t: 0.20, pelvis: [0, 0.78, 0.0], pelvisTurn: [42, 0, 0], spine: [12, 0, 0], chest: [4, 0, 0], head: [-34, 0, 0], ...open(-0.04), curl: [0.05, 0.05] },
    { t: 0.30, footL: b, footR: foot(0.30, 0.14, -0.66, { up: 0.16, pitch: 64 }) },
    { t: 0.36, pelvis: [0, 0.62, -0.02], pelvisTurn: [64, 0, 0], spine: [14, 0, 0], chest: [2, 0, 0], head: [-46, 0, 0], ...open(0.12) },
    { t: 0.43, footL: { ...b, pitch: 28 } }, { t: 0.48, footL: { ...b, pitch: 50 } },
    { t: grab, exact: true, pelvis: [0, 0.60, 0.0], pelvisTurn: [66, 0, 0], spine: [16, 0, 0], chest: [4, 0, 0], head: [-46, 0, 0], ...wrap('', 0.38, 0.10, 0.12), curl: [0.6, 0.6], footR: foot(grab, 0.16, -0.20, { up: 0.2, pitch: 44 }) },
    { t: 0.60, footL: foot(0.60, -0.15, -0.40, { up: 0.18, pitch: 60 }) },
    { t: 0.68, footR: c, pelvis: [0, 0.70, 0.02], pelvisTurn: [54, 0, 0], spine: [10, 0, 0], chest: [4, 0, 0], head: [-38, 0, 0], handL: chest([-0.36, -0.10, -0.32]), handR: chest([0.36, -0.10, -0.32]), curl: [0.3, 0.3] },
    { t: 0.82, footL: foot(0.82, -0.14, 0.02, { up: 0.2, pitch: 34 }), footR: { ...c, pitch: 24 } },
    { t: 0.90, footR: { ...c, pitch: 46 } },
    { t: 0.96, footL: d, pelvis: [0, 0.90, 0.03], pelvisTurn: [24, 0, 0], spine: [4, 0, 0], chest: [4, 0, 0], head: [-18, 0, 0] },
    { t: timing.tackleLock, footL: { ...d, pitch: 6 }, footR: foot(timing.tackleLock, 0.12, -0.14, { up: 0.2, pitch: 44 }), pelvis: [0, 0.95, 0.03], pelvisTurn: [16, 0, 0], spine: [2, 0, 0], chest: [4, 0, 0], head: [-10, 0, 0], handL: chest([-0.27, -0.30, -0.27]), handR: chest([0.27, -0.30, -0.27]) },
  ], { seconds: timing.tackleLock, path: way });
}

const HELD = 1.6;
/** Neither goes down: the carrier twists and strains, the tackler clings on. Both keep their feet. */
function held(body: RigBody, tackler: boolean): Take {
  const way: Way = () => [0, 0], foot = stepOn(way), s = tackler ? -1 : 1, spots = { footL: foot(0, -0.19, tackler ? -0.26 : 0.10), footR: foot(0, 0.19, tackler ? 0.02 : -0.24, { heading: 14 }) };
  const lean = tackler ? 20 : 8, arms = tackler ? wrap('', 0.38, 0.26) : { handL: chest([-0.24, -0.26, -0.26]), handR: chest([0.24, -0.26, -0.26]) };
  const at = (t: number, sway: number, down: number, twist: number): Key => ({ t, pelvis: [sway * s, 0.92 - down, 0.02], pelvisTurn: [lean, twist * s, sway * 60 * s], spine: [4, twist * 0.4 * s, 0], chest: [6, twist * 0.5 * s, 0], head: [tackler ? -12 : -4, 0, tackler ? -12 : 0], ...arms, curl: [0.3, 0.3], ...spots });
  return buildMove(body, null, [at(0, 0, 0, 0), at(0.35, 0.03, 0.04, 6), at(0.75, -0.04, 0.02, -8), at(1.15, 0.04, 0.05, 7), at(HELD, 0, 0.02, 0)], { seconds: HELD });
}

const NAMES = Object.keys(carriers) as (keyof typeof carriers)[];
const idOf = (name: string) => `hit${name[0].toUpperCase()}${name.slice(1)}` as HitId;
export function tackleMoves(body: RigBody): BuiltMove[] {
  const out: BuiltMove[] = [], full = { part: 'full', blend: 'contact' } as const, marks = { fall: timing.fallAfter };
  // Tacklers go into it of their own accord, so more gently than whoever is hit.
  for (const name of NAMES) {
    const id = idOf(name), self = carriers[name](body), partner = tacklers[name](body);
    out.push({ id, ...full, marks, take: self }, { id, track: 'partner', ...full, blend: 'ball', marks, take: partner });
    if (HITS[id].side === 'left') { const other = id.replace('Left', 'Right') as HitId; out.push({ id: other, ...full, marks, take: mirrorTake(self) }, { id: other, track: 'partner', ...full, blend: 'ball', marks, take: mirrorTake(partner) }); }
  }
  out.push({ id: 'tackleMiss', part: 'full', blend: 'run', marks: { grab: timing.tackle }, take: miss(body) });
  out.push({ id: 'heldUp', ...full, marks: {}, take: held(body, false) }, { id: 'heldUp', track: 'partner', ...full, marks: {}, take: held(body, true) });
  return out;
}

/** One hand's hold: the part, how far along it, which way out of it the palm lies as the carrier's trunk sees it, and when it lets go. */
type Grab = [part: PartName, along: number, right: number, up: number, back: number, until: number];
/** Which part of the tackler presses on which part of the carrier, then the left hand, then the right. */
const HOLDS: Record<keyof typeof carriers, [PartName, PartName, Grab, Grab]> = {
  frontLegs: ['upperArmR', 'thighR', ['thighR', 0.227, 1.892, 0.000, -0.212, 0.396], ['thighR', 0.625, -1.056, 0.000, -1.222, 0.360]],
  frontWaist: ['upperArmR', 'pelvis', ['thighR', 0.600, 0.935, 0.000, -0.720, 0.360], ['thighR', 0.901, -2.840, 0.000, -3.940, 0.372]],
  frontChest: ['chest', 'chest', ['foreArmR', 0.634, 1.241, 0.000, -0.102, 0.495], ['upperArmL', 0.970, -3.472, 0.000, -0.853, 1.032]],
  leftLegs: ['upperArmL', 'thighL', ['thighL', 0.831, -0.413, 0.000, -1.936, 0.397], ['calfL', 0.878, 0.855, 0.000, 2.225, 0.480]],
  leftWaist: ['upperArmL', 'pelvis', ['pelvis', 0.288, -0.076, -0.052, -0.446, 0.421], ['thighL', 0.433, 2.107, 0.000, 2.734, 0.481]],
  behindLegs: ['upperArmL', 'thighR', ['thighR', 1.000, -1.660, 0.000, -2.014, 0.445], ['calfR', 0.210, 1.368, 0.000, -0.215, 0.432]],
  behindWaist: ['upperArmL', 'pelvis', ['thighR', 0.223, -0.078, 0.000, 0.997, 0.617], ['thighR', 0.598, 1.087, 0.000, -0.376, 0.497]],
  behindChest: ['chest', 'chest', ['upperArmL', 0.795, 0.186, 0.000, 1.227, 1.063], ['upperArmR', 1.000, 1.905, 0.000, -0.274, 0.360]],
};
const swap = (name: PartName): PartName => (name.endsWith('L') ? name.replace(/L$/, 'R') : name.replace(/R$/, 'L')) as PartName;
const mirrored = ([part, along, right, up, back, until]: Grab): Grab => [swap(part), PART[part] <= PART.pelvis ? 1 - along : along, -right, up, back, until];

/** One line for each paired move. */
export const holds = Float32Array.from(PAIRED.flatMap((id: MoveId) => {
  const name = NAMES.find(n => idOf(n) === id), other = NAMES.find(n => idOf(n).replace('Left', 'Right') === id);
  const [a, b, l, r]: [PartName, PartName, Grab, Grab] = name ? HOLDS[name] : other ? (([x, y, m, n]) => [swap(x), swap(y), mirrored(n), mirrored(m)] as [PartName, PartName, Grab, Grab])(HOLDS[other]) : HOLDS.frontChest;
  const line = [PART[a], PART[b], ...[l, r].flatMap(([part, ...rest]) => [PART[part], ...rest])];
  if (id === 'heldUp') line[7] = line[13] = HELD;
  if (line.length !== HOLD_SIZE) throw new Error(`the hold of ${id} is ${line.length} long`);
  return line;
}));
