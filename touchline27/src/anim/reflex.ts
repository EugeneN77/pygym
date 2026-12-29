/**
 * What a player who goes to ground does of their own accord, however they land: the neck keeps the head off the turf, arms hug
 * the ball, and hands without one get ready to push up. All of it is told as the chest sees it.
 */
import { hypot, qApply, qAxis, qBetween, qBlend, qMul, smooth, type Floats } from '../core/math';
import { armLimbs, bendLimb, swingLimb, type Limb } from './reach';
import { BONE, BONES } from './skeleton';

const N = BONES.length;
/** Furthest that the neck lifts the head towards the sky: backwards, forwards and to a side, radians. */
const LIFT = { back: 0.98, front: 0.72, side: 0.56 };
/** Share of the chest's tilt that the neck makes up for, and how far from upright the head is held at most as long as the neck can do it, radians. */
const LEVEL = { share: 0.4, most: 0.75 };
/** Where the wrist and the elbow of the right arm go in front of the chest, metres from its middle. */
const GUARD = { hand: [0.12, -0.04, -0.27], elbow: [0.6, -0.8, 0.1] };
/** Where hands with nothing to hold go, metres from the shoulder: out and ahead of the chest, and how high the wrist is then. Ready to push up. */
const PUSH = { out: 0.17, ahead: 0.24, wrist: 0.05 };
/** A hand is torn off what it holds when that is this many times as far away as the arm is long. */
const REACHES = 1.1;
/** The elbow points out, towards the feet, and up. */
const ELBOW = [0.6, -0.5, 0.5];
/** Where a ball in both hands is hugged, and where the wrist of a free arm goes that closes over a ball under the other one, from the ball, metres. */
const HUG = [0, -0.17, -0.235], OVER = [0.10, 0.07, -0.09];
/** How far the back arches, and how far above level the chest should point then, radians. From where on a body counts as lying on its front: 0 is on a side, 1 flat. */
const ARCH = { most: 0.42, above: 0.12 }, PRONE = { from: 0.2, over: 0.4 };
/** Heights of the chest between which arms stop doing what they did and get ready for the turf, metres, and how far the chest has to face the sky for hands to stay in front of it. */
const LOW = { from: 0.62, over: 0.3 }, SKY = { from: 0.15, over: 0.4 };

/** A way to hold both arms: the turns of upper arm and forearm as the chest sees them. Two arms, two quaternions each. */
export type ArmPose = Float64Array;
/** What the reflexes need to know of a body. */
export interface Frame { bind: Floats; arms: readonly [Limb, Limb]; guard: ArmPose }

const q = new Float64Array(N * 4), p = new Float64Array(N * 3), t = new Float64Array(24);

/** Bends an arm until its wrist is at (x, y, z) and its elbow points towards (ex, ey, ez), all as the chest sees them, and writes its two turns. */
function bendTo(bind: Floats, limb: Limb, x: number, y: number, z: number, ex: number, ey: number, ez: number, out: Floats, o: number): void {
  const chest = BONE.spine4 * 3, { upper, lower, end } = limb;
  for (let n = 0; n < 3; n++) {
    const b = n === 0 ? upper : n === 1 ? lower : end;
    q[b * 4] = q[b * 4 + 1] = q[b * 4 + 2] = 0; q[b * 4 + 3] = 1;
    for (let c = 0; c < 3; c++) p[b * 3 + c] = bind[b * 3 + c] - bind[chest + c];
  }
  bendLimb(q, p, bind, limb, x, y, z, 0.97); swingLimb(q, p, bind, limb, ex, ey, ez); bendLimb(q, p, bind, limb, x, y, z, 0.97);
  for (let c = 0; c < 4; c++) { out[o + c] = q[upper * 4 + c]; out[o + 4 + c] = q[lower * 4 + c]; }
}

export function frameOf(bind: Floats): Frame {
  const arms = armLimbs(bind), guard = new Float64Array(16), { hand, elbow } = GUARD;
  arms.forEach((limb, k) => { const s = k ? 1 : -1; bendTo(bind, limb, hand[0] * s, hand[1], hand[2], elbow[0] * s, elbow[1], elbow[2], guard, k * 8); });
  return { bind, arms, guard };
}

/** A point of the world as the chest sees it, into t[o]. `chest` is its place and turn. */
function seen(chest: Floats, x: number, y: number, z: number, o: number): void {
  t[20] = -chest[3]; t[21] = -chest[4]; t[22] = -chest[5]; t[23] = chest[6]; qApply(t, o, t, 20, x - chest[0], y - chest[1], z - chest[2]);
}

/**
 * How both arms hug the ball. `chest` is the chest's place and turn, `wrists` both wrists, all in the world, and `main` the hand
 * that has the ball. Both hands bring it in to the chest. A free hand closes over a ball under the other arm, which stays as it is.
 */
export function hugOf({ bind, arms }: Frame, chest: Floats, wrists: Floats, ball: ArrayLike<number>, hands: number, main: 0 | 1, out: ArmPose): void {
  seen(chest, ball[0], ball[1], ball[2], 0);
  arms.forEach((limb, k) => {
    const s = k ? 1 : -1, { elbow } = GUARD;
    if (hands > 1) {
      seen(chest, wrists[k * 3], wrists[k * 3 + 1], wrists[k * 3 + 2], 3);
      bendTo(bind, limb, HUG[0] + t[3] - t[0], HUG[1] + t[4] - t[1], HUG[2] + t[5] - t[2], elbow[0] * s, elbow[1], elbow[2], out, k * 8);
    } else if (k !== main) bendTo(bind, limb, t[0] + OVER[0] * s, t[1] + OVER[1], t[2] + OVER[2], elbow[0] * s, elbow[1], elbow[2], out, k * 8);
  });
}

/** The head as the chest sees it, lifted towards the sky as far as a neck does that. `chest` is the chest's turn at `C`. */
export function liftHead(chest: Floats, C: number, out: Floats, o: number): void {
  t[8] = -chest[C]; t[9] = -chest[C + 1]; t[10] = -chest[C + 2]; t[11] = chest[C + 3];
  qApply(t, 0, t, 8, 0, 1, 0);
  const flat = hypot(t[0], t[2]), away = Math.atan2(flat, t[1]);
  if (flat < 1e-6) { out[o] = out[o + 1] = out[o + 2] = 0; out[o + 3] = 1; return; }
  const x = t[0] / flat, z = t[2] / flat, most = 1 / hypot(x / LIFT.side, z / (z > 0 ? LIFT.back : LIFT.front)), lift = Math.min(Math.max(away * LEVEL.share, away - LEVEL.most), most);
  qBetween(out, o, 0, 1, 0, x * Math.sin(lift), Math.cos(lift), z * Math.sin(lift));
}

/**
 * The chest as the pelvis sees it, for somebody who lies on their front: a straight back, arched as far as it takes to keep the
 * chest from hanging down. `hips` is the turn of the pelvis at `P`. Returns how much that counts, 0–1: on the back or a side it does not.
 */
export function straightBack(hips: Floats, P: number, out: Floats, o: number): number {
  t[8] = -hips[P]; t[9] = -hips[P + 1]; t[10] = -hips[P + 2]; t[11] = hips[P + 3];
  qApply(t, 0, t, 8, 0, 1, 0);
  // Which way the sky is: behind the back.
  const dips = Math.asin(Math.max(-1, Math.min(1, -t[1]))), arch = Math.max(0, Math.min(ARCH.most, dips + ARCH.above));
  qAxis(out, o, 1, 0, 0, arch);
  return smooth((t[2] - PRONE.from) / PRONE.over);
}

/** How far a player is on the way from falling to lying, 0–1, by the height of the chest. */
export const lowness = (height: number): number => smooth((LOW.from - height) / LOW.over);

/**
 * An arm that has nothing to hold: its hand goes to the turf by the shoulder, ready to push up. On the back it stays in front of
 * the chest. `chest` is the chest's place and turn.
 */
export function readyArm({ bind, arms, guard }: Frame, chest: Floats, k: 0 | 1, out: Floats, o: number): void {
  const s = k ? 1 : -1, limb = arms[k], spine = BONE.spine4 * 3, u = limb.upper * 3;
  qApply(t, 0, chest, 3, 0, 0, -1); qApply(t, 3, chest, 3, s, 0, 0);
  const sky = smooth((t[1] - SKY.from) / SKY.over);
  qApply(t, 6, chest, 3, bind[u] - bind[spine], bind[u + 1] - bind[spine + 1], bind[u + 2] - bind[spine + 2]);
  const x = chest[0] + t[6] + t[0] * PUSH.ahead + t[3] * PUSH.out, z = chest[2] + t[8] + t[2] * PUSH.ahead + t[5] * PUSH.out;
  seen(chest, x, PUSH.wrist, z, 9); seen(chest, chest[0], chest[1] + ELBOW[2], chest[2], 12);
  bendTo(bind, limb, t[9], t[10], t[11], t[12] + ELBOW[0] * s, t[13] + ELBOW[1], t[14], out, o);
  for (let c = 0; c < 8; c += 4) qBlend(out, o + c, out, o + c, guard, k * 8 + c, sky);
}

/**
 * An arm that hangs on to something: its wrist stays at `wrist`, in the world, and its elbow on the side where it is, which is
 * `upper`, the way from shoulder to elbow. False when that is out of reach.
 */
export function holdArm({ bind, arms }: Frame, chest: Floats, k: 0 | 1, wrist: Floats, upper: Floats, out: Floats, o: number): boolean {
  const limb = arms[k], spine = BONE.spine4 * 3, u = limb.upper * 3, l = limb.lower * 3, e = limb.end * 3;
  seen(chest, wrist[0], wrist[1], wrist[2], 9); seen(chest, chest[0] + upper[0], chest[1] + upper[1], chest[2] + upper[2], 12);
  const far = hypot(t[9] - bind[u] + bind[spine], t[10] - bind[u + 1] + bind[spine + 1], t[11] - bind[u + 2] + bind[spine + 2]);
  const long = hypot(bind[l] - bind[u], bind[l + 1] - bind[u + 1], bind[l + 2] - bind[u + 2]) + hypot(bind[e] - bind[l], bind[e + 1] - bind[l + 1], bind[e + 2] - bind[l + 2]);
  bendTo(bind, limb, t[9], t[10], t[11], t[12], t[13], t[14], out, o);
  return far < long * REACHES;
}

/** A leg that would point up at the sky by more than this is held down to it, the sine of the angle. */
const RISES = 0.35;
/**
 * Keeps a thigh or a shin on the turf when the body tips over it. `held` at `h` is how the move has it, as the part above sees
 * it, and `above` at `A` is how that part is turned in the world. The answer is told the way `held` is.
 */
export function legDown(held: Floats, h: number, above: Floats, A: number, out: Floats, o: number): void {
  qMul(t, 0, above, A, held, h); qApply(t, 4, t, 0, 0, -1, 0);
  const over = t[5] - RISES;
  if (over <= 0) { for (let c = 0; c < 4; c++) out[o + c] = held[h + c]; return; }
  const flat = Math.max(0.05, hypot(t[4], t[6])), fit = Math.sqrt(1 - RISES * RISES) / flat;
  qBetween(t, 8, t[4], t[5], t[6], t[4] * fit, RISES, t[6] * fit); qMul(t, 0, t, 8, t, 0);
  t[12] = -above[A]; t[13] = -above[A + 1]; t[14] = -above[A + 2]; t[15] = above[A + 3];
  qMul(out, o, t, 12, t, 0);
}
