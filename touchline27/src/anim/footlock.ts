import { anim } from '../config/anim';
import { clamp, smooth, wrapAngle, hypot } from '../core/math';

/** How far a held foot may trail behind the animation before it has to let go, metres and radians. */
const LIMIT = { standing: 0.12, standingTurn: 0.5, moving: 0.45, movingTurn: 0.8 };
/** A foot plants once it is this close to its resting height, metres. */
const NEAR_GROUND = 0.045;

/** Average speed at which a released foot rejoins the animation, m/s. */
const CATCH_UP = 2;
/** How far the ball of a held foot may rise as it rolls onto the toes, metres. */
const TIPTOE = 0.06;

/** What one foot is asked to do this frame. Positions are of the ball of the foot, in the world. */
export interface FootWish {
  /** The stride says this foot should be on the ground. */
  contact: boolean;
  x: number; y: number; z: number;
  heading: number;
  /** Height of the ball of the foot when it rests on the turf. */
  ground: number;
  standing: boolean;
  /** A held foot rests on the turf, whatever `y` says. */
  flat: boolean;
  /** How far the leg had to swing out of somebody's way. A foot that lands does so where it is, not where the stride has it. */
  asideX: number; asideY: number; asideZ: number;
}

/**
 * Keeps planted feet still. A foot that lands is held at that spot and direction until the
 * stride lifts it. The difference to the animation then fades out during the swing, so
 * nothing pops. Standing players whose feet end up in the wrong place take a small step.
 */
export class FootLock {
  /** Two per player: 1 while the foot is held. */
  readonly planted: Uint8Array;
  private readonly lock: Float64Array; // x, z, heading
  private readonly left: Float64Array; // what is still to fade out: x, y, z, heading
  private readonly time: Float32Array;
  private readonly length: Float32Array;
  private readonly lift: Float32Array;
  private readonly height: Float32Array;
  /** Set when a foot was left too far behind: the foot stays loose until its next swing. */
  private readonly loose: Uint8Array;
  /** Where to put the foot: x, y, z, and how far to turn it from the player's heading. */
  readonly out = new Float64Array(4);

  constructor(count: number) {
    this.planted = new Uint8Array(count * 2); this.loose = new Uint8Array(count * 2);
    this.lock = new Float64Array(count * 6); this.left = new Float64Array(count * 8);
    this.time = new Float32Array(count * 2).fill(1); this.length = new Float32Array(count * 2).fill(0.01);
    this.lift = new Float32Array(count * 2); this.height = new Float32Array(count * 2);
  }

  reset(agent: number): void {
    for (const k of [agent * 2, agent * 2 + 1]) { this.planted[k] = 0; this.loose[k] = 0; this.time[k] = 1; this.lift[k] = 0; this.length[k] = 0.01; }
  }

  place(agent: number, foot: number, w: FootWish, dt: number): Float64Array {
    const k = agent * 2 + foot, l = k * 3, e = k * 4, { lock, left, out } = this;
    if (!w.contact) this.loose[k] = 0;
    if (this.planted[k]) {
      const off = hypot(lock[l] - w.x, lock[l + 1] - w.z), turn = Math.abs(wrapAngle(lock[l + 2] - w.heading));
      const far = w.standing ? off > LIMIT.standing || turn > LIMIT.standingTurn : off > LIMIT.moving || turn > LIMIT.movingTurn;
      if (!w.contact) this.release(k, w, anim.footRelease, 0);
      else if (far && !w.standing) this.letGo(agent, foot, w);
      else if (far && this.planted[agent * 2 + 1 - foot]) this.release(k, w, anim.stepTime, anim.stepHeight);
    }
    if (!this.planted[k]) {
      const t = Math.min(1, (this.time[k] += dt) / this.length[k]), rest = 1 - smooth(t);
      out[0] = w.x + left[e] * rest; out[2] = w.z + left[e + 2] * rest; out[3] = left[e + 3] * rest;
      out[1] = Math.max(w.ground, w.y + left[e + 1] * rest + this.lift[k] * Math.sin(Math.PI * t));
      const stepping = this.lift[k] > 0 && t < 1;
      if (!w.contact || this.loose[k] || stepping || out[1] > w.ground + NEAR_GROUND) return out;
      this.planted[k] = 1; this.height[k] = Math.max(w.ground, out[1] + w.asideY);
      lock[l] = out[0] + w.asideX; lock[l + 1] = out[2] + w.asideZ; lock[l + 2] = w.heading + out[3];
    }
    this.height[k] += ((w.flat ? w.ground : clamp(w.y, w.ground, w.ground + TIPTOE)) - this.height[k]) * (1 - Math.exp(-dt * 25));
    out[0] = lock[l]; out[1] = this.height[k]; out[2] = lock[l + 1]; out[3] = wrapAngle(lock[l + 2] - w.heading);
    return out;
  }

  /** Drops the hold rather than stretch the leg. The foot stays loose until its next swing. */
  letGo(agent: number, foot: number, w: FootWish): void {
    const k = agent * 2 + foot;
    if (this.planted[k]) this.release(k, w, anim.footRelease, 0);
    this.loose[k] = 1;
  }

  private release(k: number, w: FootWish, seconds: number, lift: number): void {
    const { lock, left } = this, l = k * 3, e = k * 4;
    this.planted[k] = 0; this.time[k] = 0; this.lift[k] = lift;
    left[e] = lock[l] - w.x; left[e + 1] = this.height[k] - w.y; left[e + 2] = lock[l + 1] - w.z;
    left[e + 3] = wrapAngle(lock[l + 2] - w.heading);
    // A foot left far behind takes longer to catch up, so it never whips forward.
    this.length[k] = Math.max(seconds, hypot(left[e], left[e + 2]) / CATCH_UP);
  }
}
