/** What stands in the way of a camera: seats, posts and people. */
import { PITCH, POSTS } from '../config/rules';
import { clamp, hypot } from '../core/math';
import type { StadiumPlan } from '../world/stadiumPlan';

/** How far cameras keep from the seats, metres. */
export const FROM_SEATS = 1.5;

/** Puts a camera at x, z where there are no seats. `out` gets the two. */
export function clearOfSeats({ inner }: StadiumPlan, x: number, z: number, out: { x: number; z: number }): void {
  const wide = inner.x - FROM_SEATS, long = inner.z - FROM_SEATS, r = Math.max(1, inner.radius - FROM_SEATS);
  out.x = clamp(x, -wide, wide); out.z = clamp(z, -long, long);
  const dx = Math.abs(out.x) - (wide - r), dz = Math.abs(out.z) - (long - r), far = Math.sqrt(Math.max(0, dx) ** 2 + Math.max(0, dz) ** 2);
  if (dx > 0 && dz > 0 && far > r) { out.x = Math.sign(out.x) * (wide - r + dx * r / far); out.z = Math.sign(out.z) * (long - r + dz * r / far); }
}

/** How far a point is from the line between two others, metres. `along` says where on it, 0 to 1. */
export function fromLine(ax: number, ay: number, az: number, bx: number, by: number, bz: number, x: number, y: number, z: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, t = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1);
  return hypot(ax + ux * t - x, ay + uy * t - y, az + uz * t - z);
}
/** 0 for a clear view from one place on the pitch to another, past people who stand at `x`, `z`, and more for everybody in between, as they are seen from above. Whoever still runs counts where they will be `soon`, seconds from now. */
export function crowded(ax: number, az: number, bx: number, bz: number, people: readonly { x: number; z: number; vx?: number; vz?: number; mode?: string }[], soon = 0): number {
  let sum = 0;
  for (const p of people) {
    if (p.mode === 'down') continue;
    sum += clamp((1.7 - fromLine(ax, 0, az, bx, 0, bz, p.x + (p.vx ?? 0) * soon, 0, p.z + (p.vz ?? 0) * soon)) / 1.2, 0, 1);
  }
  return sum;
}
/** How much of a post is in between: they are all along the goal lines. */
export function posted(ax: number, az: number, bx: number, bz: number): number {
  let sum = 0; for (const x of [-1, 1]) for (const z of [-1, 1]) sum += clamp((0.45 - fromLine(ax, 0, az, bx, 0, bz, x * POSTS.gap / 2, 0, z * PITCH.halfLength)) / 0.2, 0, 1); return sum;
}
