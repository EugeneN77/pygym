/** Getting to somebody or something that moves. */
import { minds } from '../config/play';
import { hypot } from '../core/math';
import { holderOf } from './flow';
import { canRun, runTo } from './movement';
import type { MatchState, PlayerState } from './types';

/** Looks no further ahead than this, seconds. */
const LATEST = 6;
/** Seconds a player needs to get to something that moves on as it does now. Without `turns` it does not matter which way they run. */
export function timeTo(p: PlayerState, x: number, z: number, vx: number, vz: number, turns = true): number {
  // The first moment at which the distance to it is what the player can run by then.
  const dx = x - p.x, dz = z - p.z, pace = canRun(p), a = vx * vx + vz * vz - pace * pace, b = dx * vx + dz * vz, c = dx * dx + dz * dz, root = b * b - a * c;
  let t = LATEST;
  if (Math.abs(a) < 1e-3) { if (b < 0) t = -c / (2 * b); } else if (root >= 0 && (a < 0 || b < 0)) t = (-b - Math.sqrt(root)) / a;
  t = Math.min(LATEST, Math.max(0, t));
  if (!turns) return t;
  // Whoever runs the wrong way has to turn round first.
  const away = -(p.vx * dx + p.vz * dz) / (Math.sqrt(c) || 1);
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

/**
 * Runs to where the two of them meet. In front of somebody who comes at speed that means getting into their way and staying square,
 * not charging: nobody can turn at full speed when the other one veers off.
 */
export function chase(p: PlayerState, { x, z, vx, vz }: typeof mark): void {
  const speed = hypot(vx, vz), ahead = speed > 3 ? ((p.x - x) * vx + (p.z - z) * vz) / speed : 0;
  if (ahead > 1 && ahead < minds.square) {
    // How far their way passes from here, and how fast to go there to be in time.
    const wayX = x + vx / speed * ahead - p.x, wayZ = z + vz / speed * ahead - p.z, aside = hypot(wayX, wayZ), need = aside / ahead * speed * 1.25;
    if (need < canRun(p) * 0.85) {
      const k = aside > 0.05 ? need / aside : 0, on = aside < 1.5 ? minds.comesUp / speed : 0;
      p.wishX = wayX * k - vx * on; p.wishZ = wayZ * k - vz * on; p.look = Math.atan2(x - p.x, p.z - z);
      return;
    }
  }
  const t = timeTo(p, x, z, vx, vz), toX = x + vx * t, toZ = z + vz * t, still = vx === 0 && vz === 0;
  runTo(p, toX, toZ, Math.atan2(x - p.x, p.z - z));
  if (!still) { const far = hypot(toX - p.x, toZ - p.z) || 1, pace = canRun(p); p.wishX = (toX - p.x) / far * pace; p.wishZ = (toZ - p.z) / far * pace; }
}
