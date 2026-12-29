/** Hands on the ground: they lie on the turf instead of going into it. */
import { hypot, qApply, qAxis, qBlend, qMul, smooth, wrapAngle, type Floats } from '../core/math';
import { bendLimb, type Limb } from './reach';
import { BONE, BONES } from './skeleton';

/** Lowest that a wrist and the joints of the fingers go, metres, and below which height hands are looked at. */
const LOWEST = { wrist: 0.035, finger: 0.012, look: 0.24 };
/** A hand that would be this deep in the turf stays this far from its shoulder, metres. Closer to it the elbow would swing round at the least movement. */
const FOLDED = { from: 0.21, deep: 0.08 };
/** Fastest that a hand on the turf goes round its shoulder, radians a second. One that slides past underneath would change sides at once. */
const ROUND = 12;
/** Fingers under a ball press into the turf this far rather than let go of it, metres. */
const PRESSED = -0.015;
/** Somebody who falls opens the hand before it lands: fingers hang down at most this share of the way to the turf, from this height of the wrist on, metres. */
const LANDS = { hang: 0.5, from: 0.4 };
/** How much the way that a hand was turned out of the turf a frame ago counts against where the fingers point. */
const KEEP = 1;
/** Fastest that the turf lifts fingers which are above it, m/s, such as those that have just let go of a ball. */
const LIFTS = 2;
const FINGERS = ['L', 'R'].map(s => BONES.map((_, i) => i).filter(i => i !== BONE.ballSocket && i !== BONE[`hand${s}`] && under(i, BONE[`hand${s}`])));
function under(bone: number, top: number): boolean { for (let b = bone; b >= 0; b = BONES[b].parent) if (b === top) return true; return false; }
/** Fastest that a hand turns back to where the movement has it once the turf is out of its way, radians a second. */
const BACK = 14;
/** What `layHand` remembers of a hand: which way its fingers went, x and z, on which side of the shoulder it was, 0 for off the turf, how the turf had it turned, a quaternion, and how high its lowest finger was. */
export const PALM_SIZE = 8;
/** Added to the side, so that none is 0. */
const SIDE = 10;
const t = new Float64Array(16);

/** Turns or lifts one hand out of the turf, before it gets there if the player `lands`. `way` holds, from `o`, what the last frame did to this hand. `q` and `p` are world rotations and positions of the whole body. */
export function layHand(q: Floats, p: Floats, bind: Floats, limb: Limb, side: 0 | 1, onBall: boolean, lands: boolean, way: Floats, o: number, dt: number): void {
  const w = o + 3, was = 2 * Math.acos(Math.min(1, Math.abs(way[w + 3])));
  t[8] = t[9] = t[10] = 0; t[11] = 1;
  // What the turf did to the hand wears off bit by bit, and from there the turf lifts it again at once if it has to.
  if (was > BACK * dt) {
    qBlend(t, 8, IDENTITY, 0, way, w, 1 - BACK * dt / was);
    for (let c = 0; c < 4; c++) t[c] = t[8 + c];
    turnHand(q, p, limb.end, FINGERS[side]);
  }
  raise(q, p, bind, limb, side, onBall, lands && !onBall, way, o, dt);
  for (let c = 0; c < 4; c++) way[w + c] = t[8 + c];
  let low = Infinity;
  for (const b of FINGERS[side]) low = Math.min(low, p[b * 3 + 1]);
  way[o + 7] = low;
}
const IDENTITY = Float64Array.of(0, 0, 0, 1);

/** Finds the turn that brings the fingers up, applies it, and leaves it in t[8..11]. */
function raise(q: Floats, p: Floats, bind: Floats, limb: Limb, side: 0 | 1, onBall: boolean, lands: boolean, way: Floats, o: number, dt: number): void {
  const hand = limb.end, h = hand * 3, fingers = FINGERS[side], turf = onBall ? PRESSED : LOWEST.finger;
  const wayX = way[o], wayZ = way[o + 1];
  way[o] = way[o + 1] = 0;
  if (onBall || p[h + 1] > LOWEST.look) way[o + 2] = 0; else place(q, p, bind, limb, fingers, way, o + 2, dt);
  if (p[h + 1] > (lands ? LANDS.from : LOWEST.look)) return;
  const lowest = lands ? Math.max(turf, Math.min(way[o + 7] + LIFTS * dt, p[h + 1] - (p[h + 1] - turf) * LANDS.hang)) : turf;
  // The deepest joint comes up first. Turning the hand for it may leave another one below.
  for (let round = 0; round < 3; round++) {
    let low = -1;
    for (const b of fingers) if (low < 0 || p[b * 3 + 1] < p[low * 3 + 1]) low = b;
    if (p[low * 3 + 1] >= lowest - 1e-4) return;
    const x = p[low * 3] - p[h], y = p[low * 3 + 1] - p[h + 1], z = p[low * 3 + 2] - p[h + 2], long = hypot(x, y, z);
    // Fingers that point straight down could go either way. They keep to the one they took.
    let ux = x / long + wayX * KEEP, uz = z / long + wayZ * KEEP; const n = Math.max(1e-6, hypot(ux, uz)); ux /= n; uz /= n;
    if (round === 0) { way[o] = ux; way[o + 1] = uz; }
    const ahead = x * ux + z * uz, reach = Math.max(1e-6, hypot(ahead, y)), angle = Math.asin(Math.min(1, Math.max(-1, (lowest - p[h + 1]) / reach))) - Math.atan2(y, ahead);
    qAxis(t, 0, -uz, 0, ux, angle);
    qMul(t, 8, t, 0, t, 8);
    turnHand(q, p, hand, fingers);
  }
}

/** Keeps a wrist on top of the turf, and not too close to its shoulder. `way[o]` is the side of the shoulder on which it was. */
function place(q: Floats, p: Floats, bind: Floats, limb: Limb, fingers: readonly number[], way: Floats, o: number, dt: number): void {
  const h = limb.end * 3, u = limb.upper * 3, x = p[h], y = p[h + 1], z = p[h + 2], high = Math.max(y, LOWEST.wrist), flat = hypot(x - p[u], z - p[u + 2]), now = Math.atan2(x - p[u], z - p[u + 2]);
  const late = way[o] === 0 ? 0 : wrapAngle(way[o] - SIDE - now), left = Math.sign(late) * Math.max(0, Math.abs(late) - ROUND * dt);
  if (y >= LOWEST.wrist && left === 0) { way[o] = 0; return; }
  const room = Math.sqrt(Math.max(0, FOLDED.from ** 2 - (p[u + 1] - high) ** 2)), out = flat + Math.max(0, room - flat) * Math.max(smooth((LOWEST.wrist - y) / FOLDED.deep), smooth(Math.abs(left) / 0.5)), side = wrapAngle(now + left);
  way[o] = side + SIDE;
  bendLimb(q, p, bind, limb, p[u] + Math.sin(side) * out, high, p[u + 2] + Math.cos(side) * out);
  for (const b of fingers) { p[b * 3] += p[h] - x; p[b * 3 + 1] += p[h + 1] - y; p[b * 3 + 2] += p[h + 2] - z; }
}

/** Turns a hand with its fingers about the wrist by t[0..3]. */
function turnHand(q: Floats, p: Floats, hand: number, fingers: readonly number[]): void {
  const h = hand * 3;
  qMul(q, hand * 4, t, 0, q, hand * 4);
  for (const b of fingers) {
    qApply(t, 4, t, 0, p[b * 3] - p[h], p[b * 3 + 1] - p[h + 1], p[b * 3 + 2] - p[h + 2]);
    for (let c = 0; c < 3; c++) p[b * 3 + c] = p[h + c] + t[4 + c];
    qMul(q, b * 4, t, 0, q, b * 4);
  }
}
