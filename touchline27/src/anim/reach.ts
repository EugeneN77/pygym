import { clamp, qApply, qAxis, qBetween, qMul, type Floats } from '../core/math';
import { BONE } from './skeleton';

/** Two bones that end in a hand or foot, and the axis their middle joint folds about, in the upper bone's own frame. */
export interface Limb { upper: number; lower: number; end: number; hinge: readonly [number, number, number] }

/** Knees fold about the body's left-right axis. */
export const LEG_LIMBS: readonly [Limb, Limb] = ['L', 'R'].map(s =>
  ({ upper: BONE[`thigh${s}`], lower: BONE[`calf${s}`], end: BONE[`foot${s}`], hinge: [-1, 0, 0] })) as unknown as [Limb, Limb];

/** Elbows fold about an axis square to the arm and to straight ahead. */
export function armLimbs(bind: Floats): [Limb, Limb] {
  return ['L', 'R'].map(s => {
    const upper = BONE[`upperArm${s}`], lower = BONE[`foreArm${s}`];
    const x = bind[lower * 3] - bind[upper * 3], y = bind[lower * 3 + 1] - bind[upper * 3 + 1], n = Math.hypot(x, y);
    return { upper, lower, end: BONE[`hand${s}`], hinge: [-y / n, x / n, 0] };
  }) as unknown as [Limb, Limb];
}

const t = new Float64Array(12);
const off = (bind: Floats, a: number, b: number, c: number) => bind[b * 3 + c] - bind[a * 3 + c];

/**
 * Bends the middle joint for the distance, then swings the whole limb so that its end lands on (x, y, z).
 * `q` and `p` are world rotations and positions of the whole body. The end bone keeps its own rotation.
 */
export function bendLimb(q: Floats, p: Floats, bind: Floats, limb: Limb, x: number, y: number, z: number, reach = 0.9995): void {
  const { upper, lower, end, hinge } = limb, h = upper * 3, k = lower * 3, n = end * 3;
  const upperLength = Math.hypot(off(bind, upper, lower, 0), off(bind, upper, lower, 1), off(bind, upper, lower, 2));
  const lowerLength = Math.hypot(off(bind, lower, end, 0), off(bind, lower, end, 1), off(bind, lower, end, 2));
  const dx = x - p[h], dy = y - p[h + 1], dz = z - p[h + 2];
  const d = clamp(Math.sqrt(dx * dx + dy * dy + dz * dz), Math.abs(upperLength - lowerLength) + 0.02, (upperLength + lowerLength) * reach);

  qApply(t, 0, q, upper * 4, hinge[0], hinge[1], hinge[2]);
  const ux = p[k] - p[h], uy = p[k + 1] - p[h + 1], uz = p[k + 2] - p[h + 2];
  let wx = p[n] - p[k], wy = p[n + 1] - p[k + 1], wz = p[n + 2] - p[k + 2];
  const wn = wx * t[0] + wy * t[1] + wz * t[2], un = ux * t[0] + uy * t[1] + uz * t[2];
  // Parts of the two bones square to the hinge, and the angle between them now and as needed.
  const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
  const now = Math.atan2(cx * t[0] + cy * t[1] + cz * t[2], ux * wx + uy * wy + uz * wz - un * wn);
  const flatU = Math.sqrt(Math.max(1e-9, upperLength * upperLength - un * un)), flatW = Math.sqrt(Math.max(1e-9, lowerLength * lowerLength - wn * wn));
  const dot = (d * d - upperLength * upperLength - lowerLength * lowerLength) / 2 - un * wn;
  const wanted = Math.acos(clamp(dot / (flatU * flatW), -1, 0.99999));

  qAxis(t, 4, t[0], t[1], t[2], wanted - now);
  qMul(q, lower * 4, t, 4, q, lower * 4);
  qApply(t, 8, q, lower * 4, off(bind, lower, end, 0), off(bind, lower, end, 1), off(bind, lower, end, 2));
  wx = ux + t[8]; wy = uy + t[9]; wz = uz + t[10];
  qBetween(t, 4, wx, wy, wz, dx, dy, dz);
  qMul(q, upper * 4, t, 4, q, upper * 4); qMul(q, lower * 4, t, 4, q, lower * 4);
  settle(q, p, bind, limb);
}

/** Turns the limb about the line from its root to its end until the middle joint points as near as it can to (x, y, z), a direction. */
export function swingLimb(q: Floats, p: Floats, bind: Floats, limb: Limb, x: number, y: number, z: number, share = 1): void {
  const { upper, lower, end } = limb, h = upper * 3, k = lower * 3, n = end * 3;
  let ax = p[n] - p[h], ay = p[n + 1] - p[h + 1], az = p[n + 2] - p[h + 2];
  const l = Math.sqrt(ax * ax + ay * ay + az * az);
  if (l < 1e-6) return;
  ax /= l; ay /= l; az /= l;
  let mx = p[k] - p[h], my = p[k + 1] - p[h + 1], mz = p[k + 2] - p[h + 2];
  const m = mx * ax + my * ay + mz * az, w = x * ax + y * ay + z * az;
  mx -= m * ax; my -= m * ay; mz -= m * az;
  const vx = x - w * ax, vy = y - w * ay, vz = z - w * az;
  if (mx * mx + my * my + mz * mz < 1e-8 || vx * vx + vy * vy + vz * vz < 1e-8) return;
  const cx = my * vz - mz * vy, cy = mz * vx - mx * vz, cz = mx * vy - my * vx;
  const angle = Math.atan2(cx * ax + cy * ay + cz * az, mx * vx + my * vy + mz * vz);
  qAxis(t, 4, ax, ay, az, angle * share);
  qMul(q, upper * 4, t, 4, q, upper * 4); qMul(q, lower * 4, t, 4, q, lower * 4);
  settle(q, p, bind, limb);
}

/** Works out where the middle and end joints are after their bones turned. */
function settle(q: Floats, p: Floats, bind: Floats, { upper, lower, end }: Limb): void {
  const h = upper * 3, k = lower * 3, n = end * 3;
  qApply(p, k, q, upper * 4, off(bind, upper, lower, 0), off(bind, upper, lower, 1), off(bind, upper, lower, 2));
  for (let c = 0; c < 3; c++) p[k + c] += p[h + c];
  qApply(p, n, q, lower * 4, off(bind, lower, end, 0), off(bind, lower, end, 1), off(bind, lower, end, 2));
  for (let c = 0; c < 3; c++) p[n + c] += p[k + c];
}
