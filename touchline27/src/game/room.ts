/**
 * Keeps people out of each other in the picture. The rules know everybody as a spot on the turf, but whoever leans, bends or gets up
 * takes more room than that. So trunks and heads that meet push their players aside, a little and for as long as it takes.
 */
import type { AgentState, Animator } from '../anim/animator';
import { closest, shapeOf } from '../anim/bodyShape';
import { clamp, hypot } from '../core/math';

/** Head, chest and hips come first among the capsules of a body. */
const PARTS = 3, SIZE = PARTS * 6;
/** Bodies keep this far apart, and only give way back once there is that much more, metres. */
const CLEAR = 0.01, SPARE = 0.05;
/** Nobody is moved further from their place than this, metres, nor faster than this, m/s. */
const MOST = 0.36, SPEED = 1.8;
/** Share of an overlap that goes in a picture of 1/60 s, and seconds in which somebody comes back. */
const GIVES = 0.35, BACK = 0.35;
/** Seconds until somebody who has room again moves back in earnest. */
const WAITS = 0.5;
/** Players further apart than this never touch, metres. */
const NEAR = 2.2;

export class Room {
  /** How far each player is drawn from where they would be: x and z. */
  readonly aside: Float64Array;
  private readonly wish: Float64Array; private readonly loose: Float64Array;
  private readonly bodies: Float64Array; private readonly near = new Float64Array(6);
  constructor(private readonly animator: Animator) {
    const n = animator.count; this.aside = new Float64Array(n * 2); this.wish = new Float64Array(n * 2); this.loose = new Float64Array(n); this.bodies = new Float64Array(n * SIZE);
  }
  clear(): void { this.aside.fill(0); this.wish.fill(0); this.loose.fill(0); }

  /** Moves everybody to where there is room. Before the animator's update. */
  apply(agents: AgentState[], dt: number): void {
    const { aside, wish, loose } = this, most = SPEED * dt;
    for (let i = 0; i < agents.length; i++) {
      const k = i * 2, back = (1 - Math.exp(-dt / BACK)) * loose[i], x = clamp(wish[k], -most, most) - aside[k] * back, z = clamp(wish[k + 1], -most, most) - aside[k + 1] * back;
      aside[k] += x; aside[k + 1] += z; wish[k] = wish[k + 1] = 0;
      const far = hypot(aside[k], aside[k + 1]); if (far > MOST) { aside[k] *= MOST / far; aside[k + 1] *= MOST / far; }
      agents[i].x += aside[k]; agents[i].z += aside[k + 1];
    }
  }

  /** Looks who is in whose way, after the animator's update. `yields` says how readily somebody makes room, 0 for not at all. */
  look(agents: AgentState[], yields: Uint8Array, dt: number): void {
    const { animator, bodies, near, wish, loose } = this, { shapes } = animator, n = agents.length, gives = Math.min(1, GIVES * dt * 60);
    for (let i = 0; i < n; i++) { shapeOf(shapes, animator, i, bodies, PARTS, i * SIZE); loose[i] = Math.min(1, loose[i] + dt / WAITS); }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const sum = yields[i] + yields[j]; if (sum === 0 || hypot(agents[i].x - agents[j].x, agents[i].z - agents[j].z) > NEAR) continue;
      const a = shapes[animator.build(i)].radius, b = shapes[animator.build(j)].radius; let deep = -SPARE, x = 0, z = 0;
      for (let p = 0; p < PARTS; p++) for (let q = 0; q < PARTS; q++) {
        closest(bodies, i * SIZE + p * 6, bodies, j * SIZE + q * 6, near); const d = a[p] + b[q] + CLEAR - near[3];
        if (d > deep) { deep = d; x = near[0]; z = near[2]; }
      }
      if (deep <= -SPARE) continue;
      loose[i] = loose[j] = 0;
      if (deep <= 0) continue;
      // Somebody above or below somebody else goes to the side they are on already.
      let flat = hypot(x, z); if (flat < 0.3) { x = agents[i].x - agents[j].x; z = agents[i].z - agents[j].z; flat = hypot(x, z); if (flat < 1e-3) { x = 1; z = 0; flat = 1; } }
      const push = deep * gives / flat / sum;
      wish[i * 2] += x * push * yields[i]; wish[i * 2 + 1] += z * push * yields[i]; wish[j * 2] -= x * push * yields[j]; wish[j * 2 + 1] -= z * push * yields[j];
    }
  }
}
