import { hypot, qAxis, qMul, qMulInv, type Floats } from '../core/math';
import { BONES } from './skeleton';

const N = BONES.length;
/** Per bone: axis (3), then the quintic coefficients below, then how long this bone takes. */
const STRIDE = 3 + 6 + 1;
/** A fade takes the time asked for up to this turn, radians, and proportionally longer beyond. */
const FULL_TURN = 1.05;
export const fadeSeconds = (seconds: number, turn: number, full = FULL_TURN) => seconds * Math.max(1, turn / full);
const tmp = new Float64Array(8);

/**
 * Fades from whatever the body was doing into a new movement without a pop.
 *
 * At a switch, each bone's remaining turn and speed are recorded, then both run
 * down to zero along a quintic. Only the new movement needs to be played.
 */
export class Inertia {
  private readonly data: Float32Array;
  private readonly time: Float32Array;
  private readonly length: Float32Array;

  constructor(count: number) {
    this.data = new Float32Array(count * N * STRIDE);
    this.time = new Float32Array(count).fill(1);
    this.length = new Float32Array(count);
  }

  /**
   * `shown` and `shownBefore` are the last two poses on screen, `dt` apart. `next` and
   * `nextNow` are the new movement at the time of `shown` and one step later.
   */
  start(agent: number, seconds: number, bones: readonly number[], shown: Floats, so: number, shownBefore: Floats, bo: number,
    next: Floats, nextNow: Floats, dt: number): void {
    this.time[agent] = 0; let longest = seconds;
    for (let k = 0; k < bones.length; k++) {
      const i = bones[k], q = i * 4, d = (agent * N + i) * STRIDE, { data } = this;
      qMulInv(tmp, 0, shown, so + q, next, q);
      const sign = tmp[3] < 0 ? -1 : 1, s = hypot(tmp[0], tmp[1], tmp[2]);
      let x0 = 2 * Math.atan2(s, tmp[3] * sign);
      if (s > 1e-6) for (let c = 0; c < 3; c++) data[d + c] = tmp[c] * sign / s;
      else { data[d] = 1; data[d + 1] = data[d + 2] = 0; x0 = 0; }
      // Speed of the old movement minus the new one, along the same axis.
      let v0 = this.along(d, shown, so + q, shownBefore, bo + q, dt) - this.along(d, nextNow, q, next, q, dt);
      let t1 = fadeSeconds(seconds, x0);
      if (v0 > 0) v0 = 0; // never swing further away first
      if (v0 < 0) t1 = Math.min(t1, -5 * x0 / v0);
      if (t1 < 1e-4) { for (let c = 3; c < STRIDE; c++) data[d + c] = 0; continue; }
      const a0 = Math.max(0, (-8 * v0 * t1 - 20 * x0) / (t1 * t1));
      data[d + 3] = -(a0 * t1 * t1 + 6 * v0 * t1 + 12 * x0) / (2 * t1 ** 5);
      data[d + 4] = (3 * a0 * t1 * t1 + 16 * v0 * t1 + 30 * x0) / (2 * t1 ** 4);
      data[d + 5] = -(3 * a0 * t1 * t1 + 12 * v0 * t1 + 20 * x0) / (2 * t1 ** 3);
      data[d + 6] = a0 / 2; data[d + 7] = v0; data[d + 8] = x0; data[d + 9] = t1;
      longest = Math.max(longest, t1);
    }
    this.length[agent] = longest;
  }

  private along(axis: number, now: Floats, i: number, before: Floats, j: number, dt: number): number {
    qMulInv(tmp, 4, now, i, before, j);
    const s = tmp[7] < 0 ? -2 : 2;
    return s * (tmp[4] * this.data[axis] + tmp[5] * this.data[axis + 1] + tmp[6] * this.data[axis + 2]) / dt;
  }

  stop(agent: number): void { this.time[agent] = this.length[agent] = 0; }

  /** Seconds that the last fade takes from its start. */
  lasts(agent: number): number { return this.length[agent]; }

  /** Adds what is left of the old movement onto `pose`. */
  apply(agent: number, dt: number, bones: readonly number[], pose: Floats): void {
    if (this.time[agent] >= this.length[agent]) return;
    const t = this.time[agent] += dt, { data } = this;
    for (let k = 0; k < bones.length; k++) {
      const i = bones[k], d = (agent * N + i) * STRIDE;
      if (t >= data[d + 9]) continue;
      const x = ((((data[d + 3] * t + data[d + 4]) * t + data[d + 5]) * t + data[d + 6]) * t + data[d + 7]) * t + data[d + 8];
      qAxis(tmp, 0, data[d], data[d + 1], data[d + 2], x);
      qMul(pose, i * 4, tmp, 0, pose, i * 4);
    }
  }
}
