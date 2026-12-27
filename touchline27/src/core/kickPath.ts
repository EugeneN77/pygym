/**
 * What happens between hand and boot: where the kicker runs and where the ball is until it is struck. The movement is
 * built on these numbers and the rules launch the ball from them, so boot and ball always meet.
 */
import { timing } from '../config/timing';

export type KickKind = 'chip' | 'punt' | 'dropKick' | 'placeKick';
type V3 = [number, number, number];
/** Speed over time: seconds, metres a second ahead, and to the right. Even changes in between. */
export type Pace = [t: number, ahead: number, right: number][];

interface Kick {
  /** Speed of the kicker. */
  pace: Pace;
  contact: number;
  /** When the hands let go. A placed ball has none. */
  drop?: number;
  /** Middle of the ball as it is let go, from the kicker's spot: right, height, ahead. */
  from: V3;
  /** Speed at which the hands send it down, m/s. */
  down: number;
  /** Seconds before contact at which it bounces. */
  bounce?: number;
  /** Where it is struck, from the kicker's spot: right and ahead. Its height follows from the fall. */
  to: [number, number];
  /** Degrees its top tips forwards, when let go and when struck. */
  tip: [number, number];
}
const G = 9.81;
/** A ball that comes down on its point, and how much of its speed comes back up. */
const POINT = 0.143, BOUNCE = 0.42;
/** Middle of a ball on the tee. */
const TEE = 0.19;

const KICKS: Record<KickKind, Kick> = {
  punt: { pace: [[0, 3.6, 0], [0.1, 3.6, 0], [0.8, 0.5, 0], [1.1, 0.4, 0]], contact: timing.punt, drop: 0.144, from: [0.13, 1.03, 0.42], down: 0.8, to: [0.18, 0.74], tip: [62, 70] },
  chip: { pace: [[0, 4.2, 0], [0.1, 4.2, 0], [0.6, 2.8, 0], [1, 3, 0]], contact: timing.punt, drop: 0.12, from: [0.13, 0.98, 0.42], down: 0.7, to: [0.18, 0.6], tip: [40, 40] },
  dropKick: { pace: [[0, 3.2, 0], [0.25, 3.2, 0], [1.05, 0.5, 0], [1.3, 0.4, 0]], contact: timing.dropKick, drop: 0.235, from: [0.13, 1.0, 0.42], down: 0.5, bounce: 0.045, to: [0.19, 0.52], tip: [-8, -8] },
  placeKick: { pace: [[0, 0, 0], [0.15, 0.1, 0.05], [0.5, 1.7, 0.8], [0.95, 2.9, 1.2], [1.2, 3.4, 0.7], [1.45, 1.8, 0], [1.75, 0.6, 0], [2.3, 0.4, 0]], contact: 1.45, from: [0, TEE, 0], down: 0, to: [0.19, 0.52], tip: [-6, -6] },
};

/** How far a kicker has come since the kick began: x to the right and z backwards, metres. Always facing ahead. */
export function kickerAt(kind: KickKind, t: number, out: Float64Array): void { covered(KICKS[kind].pace, t, out); }
/** The ground covered by `t`: x to the right and z backwards, metres. */
export function covered(pace: Pace, t: number, out: Float64Array): void {
  let ahead = 0, right = 0;
  for (let i = 0; i + 1 < pace.length && pace[i][0] < t; i++) {
    const [a, va, ra] = pace[i], [b, vb, rb] = pace[i + 1], u = Math.min(t, b) - a, k = u / (b - a) / 2;
    ahead += u * (va + (vb - va) * k); right += u * (ra + (rb - ra) * k);
  }
  const last = pace[pace.length - 1];
  if (t > last[0]) { ahead += (t - last[0]) * last[1]; right += (t - last[0]) * last[2]; }
  out[0] = right; out[1] = -ahead;
}

function height({ from, down, drop = 0, contact, bounce }: Kick, t: number): number {
  const fall = (u: number) => from[1] - down * u - G / 2 * u * u;
  if (bounce === undefined || t <= contact - bounce) return bounce === undefined ? fall(t - drop) : Math.max(POINT, fall(t - drop));
  const up = BOUNCE * (down + G * (contact - bounce - drop)), u = t - (contact - bounce);
  return POINT + up * u - G / 2 * u * u;
}

const k0 = new Float64Array(2), k1 = new Float64Array(2), k2 = new Float64Array(2);
/**
 * Middle of the ball, and if `out` has room for seven its rotation, from the kicker's spot as they face (+x right, −z ahead).
 * False while it is still in the hands, and after it has been struck.
 */
export function ballInKick(kind: KickKind, t: number, out: Float64Array): boolean {
  const kick = KICKS[kind], { drop, contact, from, to, tip } = kick;
  if (t < (drop ?? 0) - 1e-9 || t > contact + 1e-9) return false;
  kickerAt(kind, t, k1); kickerAt(kind, contact, k2);
  if (drop === undefined) { out[0] = to[0] + k2[0] - k1[0]; out[1] = from[1]; out[2] = -to[1] + k2[1] - k1[1]; }
  else {
    // It keeps the speed it had in the hands, while the kicker slows down behind it.
    kickerAt(kind, drop, k0);
    const u = (t - drop) / (contact - drop), x0 = from[0] + k0[0], z0 = -from[2] + k0[1];
    out[0] = x0 + (to[0] + k2[0] - x0) * u - k1[0]; out[1] = height(kick, t); out[2] = z0 + (-to[1] + k2[1] - z0) * u - k1[1];
  }
  const share = drop === undefined ? 1 : (t - drop) / (contact - drop), half = -(tip[0] + (tip[1] - tip[0]) * share) * Math.PI / 360;
  if (out.length >= 7) { out[3] = Math.sin(half); out[4] = 0; out[5] = 0; out[6] = Math.cos(half); }
  return true;
}

/** Middle of the ball at contact, from the kicker's spot as they face. */
export function launchPoint(kind: KickKind): V3 {
  const kick = KICKS[kind];
  return [kick.to[0], kick.drop === undefined ? TEE : height(kick, kick.contact), -kick.to[1]];
}
/** When the hands let go and when the boot meets the ball, seconds from the start. */
export const kickTimes = (kind: KickKind): { drop?: number; contact: number } => ({ drop: KICKS[kind].drop, contact: KICKS[kind].contact });
