/** Getting to somebody or something that moves. */
import { hypot } from '../core/math';
import { holderOf } from './flow';
import { canRun, runTo } from './movement';
import type { MatchState, PlayerState } from './types';

/** Seconds a player needs to get to something that moves on as it does now. */
export function timeTo(p: PlayerState, x: number, z: number, vx: number, vz: number): number {
  const pace = canRun(p); let t = hypot(x - p.x, z - p.z) / pace;
  for (let i = 0; i < 3; i++) t = Math.min(6, hypot(x + vx * t - p.x, z + vz * t - p.z) / pace);
  // Whoever runs the wrong way has to turn round first.
  const far = hypot(x - p.x, z - p.z) || 1, away = -(p.vx * (x - p.x) + p.vz * (z - p.z)) / far;
  return t + Math.max(0, away) * 0.15;
}

/** Where the ball is or is about to be, and how it moves. */
export const mark = { x: 0, z: 0, vx: 0, vz: 0 };
export function markBall(state: MatchState): typeof mark {
  const { ball, pass, landing, ruck, take } = state, c = holderOf(state); mark.vx = mark.vz = 0;
  if (ruck) { mark.x = ruck.x; mark.z = ruck.z; }
  else if (take) { mark.x = take.x; mark.z = take.z; }
  else if (c) { mark.x = c.x; mark.z = c.z; mark.vx = c.vx; mark.vz = c.vz; }
  else if (pass) { mark.x = pass.toX; mark.z = pass.toZ; }
  else if (landing) {
    // Hands meet it a little before it lands.
    mark.x = landing.x - ball.vx * 0.12; mark.z = landing.z - ball.vz * 0.12;
  } else { mark.x = ball.x; mark.z = ball.z; mark.vx = ball.vx * 0.6; mark.vz = ball.vz * 0.6; }
  return mark;
}

/** Runs to where the two of them meet. */
export function chase(p: PlayerState, { x, z, vx, vz }: typeof mark): void {
  const t = timeTo(p, x, z, vx, vz), toX = x + vx * t, toZ = z + vz * t, still = vx === 0 && vz === 0;
  runTo(p, toX, toZ, Math.atan2(x - p.x, p.z - z));
  if (!still) { const far = hypot(toX - p.x, toZ - p.z) || 1, pace = canRun(p); p.wishX = (toX - p.x) / far * pace; p.wishZ = (toZ - p.z) / far * pace; }
}
