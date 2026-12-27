/** Hands on the ground: they lie on the turf instead of going into it. */
import { hypot, qApply, qAxis, qBlend, qMul, type Floats } from '../core/math';
import { bendLimb, type Limb } from './reach';
import { BONE, BONES } from './skeleton';

/** Lowest that a wrist and the joints of the fingers go, metres, and below which height hands are looked at. */
const LOWEST = { wrist: 0.035, finger: 0.012, look: 0.24 };
/** Fingers under a ball press into the turf this far rather than let go of it, metres. */
const PRESSED = -0.015;
/** How much the way that a hand was turned out of the turf a frame ago counts against where the fingers point. */
const KEEP = 1;
const FINGERS = ['L', 'R'].map(s => BONES.map((_, i) => i).filter(i => i !== BONE.ballSocket && i !== BONE[`hand${s}`] && under(i, BONE[`hand${s}`])));
function under(bone: number, top: number): boolean { for (let b = bone; b >= 0; b = BONES[b].parent) if (b === top) return true; return false; }
/** Fastest that a hand turns back to where the movement has it once the turf is out of its way, radians a second. */
const BACK = 14;
/** What `layHand` remembers of a hand: which way its fingers went, x and z, and how the turf had it turned, a quaternion. */
export const PALM_SIZE = 6;
const t = new Float64Array(16);

/** Turns or lifts one hand out of the turf. `way` holds, from `o`, what the last frame did to this hand. `q` and `p` are world rotations and positions of the whole body. */
export function layHand(q: Floats, p: Floats, bind: Floats, limb: Limb, side: 0 | 1, onBall: boolean, way: Floats, o: number, dt: number): void {
  const hand = limb.end;
  t[8] = t[9] = t[10] = 0; t[11] = 1;
  raise(q, p, bind, limb, side, onBall, way, o);
  // The turf lifts a hand at once. Without the turf it sinks back.
  const w = o + 2, was = 2 * Math.acos(Math.min(1, Math.abs(way[w + 3]))), is = 2 * Math.acos(Math.min(1, Math.abs(t[11]))), most = was - BACK * dt;
  if (was > 0 && is < most) {
    for (let c = 0; c < 4; c++) t[12 + c] = way[w + c];
    // As much of the old turn as there would still be, in place of the new one.
    qBlend(t, 12, IDENTITY, 0, t, 12, most / was);
    t[8] = -t[8]; t[9] = -t[9]; t[10] = -t[10]; qMul(t, 0, t, 12, t, 8);
    turnHand(q, p, hand, FINGERS[side]);
    for (let c = 0; c < 4; c++) t[8 + c] = t[12 + c];
  }
  for (let c = 0; c < 4; c++) way[w + c] = t[8 + c];
}
const IDENTITY = Float64Array.of(0, 0, 0, 1);

/** Finds the turn that brings the fingers up, applies it, and leaves it in t[8..11]. */
function raise(q: Floats, p: Floats, bind: Floats, limb: Limb, side: 0 | 1, onBall: boolean, way: Floats, o: number): void {
  const hand = limb.end, h = hand * 3, fingers = FINGERS[side], lowest = onBall ? PRESSED : LOWEST.finger;
  const wayX = way[o], wayZ = way[o + 1];
  way[o] = way[o + 1] = 0;
  if (p[h + 1] > LOWEST.look) return;
  if (!onBall && p[h + 1] < LOWEST.wrist) {
    const x = p[h], y = p[h + 1], z = p[h + 2];
    bendLimb(q, p, bind, limb, x, LOWEST.wrist, z);
    for (const b of fingers) { p[b * 3] += p[h] - x; p[b * 3 + 1] += p[h + 1] - y; p[b * 3 + 2] += p[h + 2] - z; }
  }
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
