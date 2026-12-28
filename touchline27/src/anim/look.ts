import { clamp, hypot, qApply, qBetween, qBlend, qMul, wrapAngle, type Floats } from '../core/math';
import { BONE } from './skeleton';

/** Furthest a head turns and tips against the chest, radians. */
const MOST = { side: 1.31, up: 0.8, down: 0.9 };
/** Seconds the head takes to follow, and its top speed in radians per second. */
const FOLLOW = 0.09, FASTEST = 7;
/** Share of the turn made by the lower neck, the upper neck and the head itself. */
const SHARES: readonly [number, number, number] = [0.35, 0.3, 0.35];

/** Turns heads towards what players watch, as far and as fast as a neck allows. */
export class Look {
  private readonly target: Float64Array; // x, y, z, weight
  private readonly now: Float64Array; // side, up, weight as shown
  private readonly t = new Float64Array(24);

  constructor(count: number) {
    this.target = new Float64Array(count * 4); this.now = new Float64Array(count * 3);
  }

  set(agent: number, x: number, y: number, z: number, weight: number): void {
    const k = agent * 4, { target } = this;
    target[k] = x; target[k + 1] = y; target[k + 2] = z; target[k + 3] = weight;
  }

  clear(agent: number): void { this.target.fill(0, agent * 4, agent * 4 + 4); this.now.fill(0, agent * 3, agent * 3 + 3); }

  /** Works out this frame's turn from the chest, before the neck is placed. False when the head follows the animation. */
  aim(agent: number, dt: number, q: Floats, p: Floats, local: Floats): boolean {
    const k = agent * 4, n = agent * 3, { target, now, t } = this, follow = 1 - Math.exp(-dt / FOLLOW);
    now[n + 2] += (target[k + 3] - now[n + 2]) * follow;
    if (now[n + 2] < 0.002) { now[n] = now[n + 1] = 0; if (target[k + 3] === 0) return false; }
    const neck = BONE.neck1 * 3, dx = target[k] - p[neck], dy = target[k + 1] - p[neck + 1] - 0.15, dz = target[k + 2] - p[neck + 2];
    qApply(t, 0, q, BONE.spine4 * 4, 0, 0, -1);
    const chest = Math.atan2(t[0], -t[2]), flat = hypot(dx, dz);
    let side = wrapAngle(Math.atan2(dx, -dz) - chest);
    // Straight behind, stay on the side the head is already turned to.
    if (Math.abs(side) > 2.4 && side * now[n] < 0) side = -side;
    side = clamp(side, -MOST.side, MOST.side);
    const up = clamp(Math.atan2(dy, Math.max(0.2, flat)), -MOST.down, MOST.up);
    now[n] += clamp((side - now[n]) * follow, -FASTEST * dt, FASTEST * dt);
    now[n + 1] += clamp((up - now[n + 1]) * follow, -FASTEST * dt, FASTEST * dt);

    // Where the animation has the face, and where it should be.
    qMul(t, 4, q, BONE.spine4 * 4, local, BONE.neck1 * 4); qMul(t, 4, t, 4, local, BONE.neck2 * 4); qMul(t, 4, t, 4, local, BONE.head * 4);
    qApply(t, 8, t, 4, 0, 0, -1);
    const yaw = chest + now[n], c = Math.cos(now[n + 1]);
    qBetween(t, 0, t[8], t[9], t[10], Math.sin(yaw) * c, Math.sin(now[n + 1]), -Math.cos(yaw) * c);
    t[8] = 0; t[9] = 0; t[10] = 0; t[11] = 1;
    // A player lying down watches with less of their neck.
    const weight = now[n + 2] * clamp(2 - 2 * Math.abs(this.steep(q)), 0, 1);
    for (let s = 0; s < 3; s++) qBlend(t, 12 + s * 4, t, 8, t, 0, SHARES[s] * weight);
    return true;
  }

  /** How far the chest faces the sky or the ground. */
  private steep(q: Floats): number {
    const b = BONE.spine4 * 4;
    return 2 * (q[b + 1] * q[b + 2] - q[b + 3] * q[b]);
  }

  /** Turns the neck and head bones as they are placed. */
  turn(q: Floats, bone: number): void {
    const s = bone === BONE.neck1 ? 0 : bone === BONE.neck2 ? 1 : 2;
    qMul(q, bone * 4, this.t, 12 + s * 4, q, bone * 4);
  }
}
