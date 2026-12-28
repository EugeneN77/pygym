import { qApply, qAxis, qBetween, qBlend, qMul, smooth, wrapAngle, type Floats } from '../core/math';
import { COUNT, PART, placeShape, type BodyShapes } from './bodyShape';
import { fadeSeconds } from './inertia';
import { BONES } from './skeleton';

const N = BONES.length;
/** Seconds in which somebody who lies on a ball or another player comes down to the turf, and in which the movement takes over again. */
const DOWN = 0.25, OVER = 0.15;
/** Per player: the turn of the spine (4), the roll about it, how long both take, how high they lay. */
const STRIDE = 7;

/**
 * Takes a player from however they lie into a movement. Hips turn the way people roll over: the spine swings from one direction to
 * the other while the body rolls about it, so that no head or foot takes the short way through the ground. And while limbs and hips
 * are between two poses that both touch the turf, the whole body is moved so that it always does. Of the arms only the
 * shoulders count for that: nobody hangs on the rest.
 */
export class Rise {
  private readonly from: Float64Array;
  private readonly time: Float32Array;
  private readonly until: Float32Array;
  private readonly at = new Float64Array(COUNT * 6);
  private readonly t = new Float64Array(12);
  private body = 0;

  constructor(count: number, private readonly shapes: BodyShapes) {
    this.from = new Float64Array(count * STRIDE); this.time = new Float32Array(count); this.until = new Float32Array(count);
  }

  /**
   * `turns` and `joints` are how the player is drawn now. `hips` is how the pelvis is turned now and `next` how the movement has it,
   * both against the way the player faces. The rest of the body takes `seconds` to change over.
   */
  begin(i: number, build: number, seconds: number, turns: Floats, joints: Floats, hips: Floats, h: number, next: Floats, n: number, whole: number): void {
    const { from, t } = this, k = i * STRIDE;
    qApply(t, 0, next, n, 0, 1, 0); qApply(t, 3, hips, h, 0, 1, 0);
    qBetween(from, k, t[0], t[1], t[2], t[3], t[4], t[5]);
    qMul(t, 0, from, k, next, n);
    t[0] = -t[0]; t[1] = -t[1]; t[2] = -t[2]; qMul(t, 4, t, 0, hips, h);
    from[k + 4] = wrapAngle(2 * Math.atan2(t[5], t[7]));
    from[k + 5] = fadeSeconds(whole, Math.max(Math.abs(from[k + 4]), 2 * Math.acos(Math.min(1, Math.abs(from[k + 3])))));
    from[k + 6] = this.lowest(build, turns, joints, i * N);
    this.time[i] = 0; this.until[i] = Math.max(seconds, from[k + 5]);
  }

  /** Turns the hips of the movement, in `local` at `b`, towards how they were. */
  turn(i: number, dt: number, local: Floats, b: number): void {
    if (this.until[i] === 0) return;
    const { from, t } = this, k = i * STRIDE, now = this.time[i] += dt;
    if (now >= from[k + 5]) return;
    const share = 1 - smooth(now / from[k + 5]);
    t[0] = t[1] = t[2] = 0; t[3] = 1; qBlend(t, 4, t, 0, from, k, share); qAxis(t, 0, 0, 1, 0, from[k + 4] * share);
    qMul(local, b, t, 4, local, b); qMul(local, b, local, b, t, 0);
  }

  /** For when something else sees to the hips from here on. */
  letGo(i: number): void { this.from[i * STRIDE + 5] = 0; }

  stop(i: number): void { this.until[i] = 0; this.letGo(i); }

  /** Keeps the body on the turf. */
  ground(i: number, build: number, q: Floats, p: Floats): void {
    const { time, until, from } = this;
    if (until[i] === 0) return;
    const over = (time[i] - until[i]) / OVER;
    if (over >= 1) { until[i] = 0; return; }
    const low = this.lowest(build, q, p, 0) - from[i * STRIDE + 6] * (1 - smooth(time[i] / DOWN));
    // Feet that would go through the turf come up by bending the legs, which happens later. Only the rest lifts the body.
    const up = (low > 0 ? -low : Math.max(0, -this.body)) * (1 - smooth(over));
    for (let b = 1; b < N; b++) p[b * 3 + 1] += up;
  }

  /** How far a foot has to come up to clear the turf, metres. */
  dig(i: number, build: number, f: 0 | 1, q: Floats, p: Floats): number {
    if (this.until[i] === 0) return 0;
    const { at } = this, { radius } = this.shapes[build], foot = PART.footL + f, calf = PART.calfL + f * 2;
    placeShape(this.shapes[build], q, p, 0, at);
    return Math.max(0, radius[foot] - Math.min(at[foot * 6 + 1], at[foot * 6 + 4]), radius[calf] - at[calf * 6 + 4]);
  }

  /** Height of the lowest part. `body` gets that of the lowest one between head and knees. */
  private lowest(build: number, q: Floats, p: Floats, first: number): number {
    const { at } = this, { radius } = this.shapes[build];
    placeShape(this.shapes[build], q, p, first, at);
    let body = Infinity, feet = Infinity;
    for (let k = 0; k < COUNT; k++) {
      if (k === PART.foreArmL || k === PART.foreArmR) continue;
      const one = at[k * 6 + 1] - radius[k], other = at[k * 6 + 4] - radius[k];
      if (k >= PART.footL) feet = Math.min(feet, one, other);
      else if (k === PART.upperArmL || k === PART.upperArmR) body = Math.min(body, one);
      else if (k < PART.thighL) body = Math.min(body, one, other);
      // From hip or knee down. A thigh is thinner at the knee than its capsule, but there the calf has its own.
      else { body = Math.min(body, one); if (k === PART.calfL || k === PART.calfR) feet = Math.min(feet, other); }
    }
    this.body = body;
    return Math.min(body, feet);
  }
}
