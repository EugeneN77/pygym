import { hypot } from './math';
/** A size-five ball, metres. Its long axis is Y. */
export const BALL = { length: 0.29, width: 0.19 } as const;
const HALF = BALL.length / 2, WIDE = BALL.width / 2;

/** Radius of the ball this far along its long axis. */
export const ballRadius = (y: number): number => (Math.abs(y) >= HALF ? 0 : WIDE * (1 - (y / HALF) ** 2) ** 0.6);

/** How deep a point is inside the ball, metres. Negative outside. */
export function ballIn(x: number, y: number, z: number): number {
  const beyond = Math.abs(y) - HALF, out = hypot(x, z);
  return beyond > 0 ? -hypot(out, beyond) : ballRadius(y) - out;
}
