/** Measures kicks: the boot, the ball and the swing between them. */
import { ballIn } from '../../../src/core/ball';
import { ballInKick, kickerAt, launchPoint, type KickKind } from '../../../src/core/kickPath';
import { RigBody } from '../../../pipeline/moves/body';
import { qinv, qmul, qrotate, type Quat } from '../../../pipeline/bvh';
import type { Move } from '../../../src/anim/moves';
import { follow, gap3, placed } from './act';
import { bone, get, players, shape, type V } from './human';
import { Run } from './run';

const bodies = players.builds.map((_, b) => new RigBody(players, b));
/** Runs on until `at` seconds into the kick, holding the ball in both hands until the drop. */
export function kicking(id: KickKind, build: number, at: number): { r: Run; held: Float64Array } {
  const m = get(id), r = new Run({ build, speed: 0 }, 1), held = new Float64Array(7);
  r.animator.carry(0, 'both'); r.go(0.5);
  r.a.x = 0; r.a.z = 0; r.animator.play(0, id);
  for (let t = 0; t < at - 1e-9;) {
    const dt = Math.min(1 / 60, at - t);
    if (t >= (m.marks.drop ?? 0)) r.animator.carry(0, 'none');
    follow(m, t, t + dt, r.a); t += dt; r.animator.update(dt, [r.a]);
  }
  r.animator.ball(0, held);
  return { r, held };
}
/** The ball of a kick as the pitch sees it, for a kicker standing at the spot and facing straight ahead. */
export function ballNow(id: KickKind, t: number, a: { x: number; z: number }): { at: V; turn: Quat } {
  const o = new Float64Array(7);
  if (!ballInKick(id, t, o)) throw new Error(`${id} still holds the ball at ${t}`);
  return { at: [a.x + o[0], o[1], a.z + o[2]], turn: [o[3], o[4], o[5], o[6]] };
}
/** Distance between boot and ball at contact, metres. A boot pushed into the ball counts as much as one that misses. */
export function bootToBall(id: KickKind, build: number): number {
  const at = get(id).marks.contact, { r } = kicking(id, build, at), ball = ballNow(id, at, r.a), un = qinv(ball.turn);
  const skin = bodies[build].points(placed(r), 'feet');
  let deep = -9;
  for (let i = 0; i < skin.length; i += 3) deep = Math.max(deep, ballIn(...qrotate(un, [skin[i] - ball.at[0], skin[i + 1] - ball.at[1], skin[i + 2] - ball.at[2]])));
  return Math.abs(deep);
}
/** How far the ball jumps when it leaves the hands: metres, and degrees between its long axes. */
export function dropJump(id: KickKind, build: number): { metres: number; degrees: number } {
  const at = get(id).marks.drop, { r, held } = kicking(id, build, at), ball = ballNow(id, at, r.a);
  const d = qmul(qinv(ball.turn), [held[3], held[4], held[5], held[6]]), up = qrotate(d, [0, 1, 0]);
  return { metres: gap3([held[0], held[1], held[2]], ball.at), degrees: Math.acos(Math.min(1, Math.abs(up[1]))) * 180 / Math.PI };
}
export const footSpeed = (m: Move, t: number): number => {
  const h = 1 / 120, a = bone(shape(m, t - h), 'toeR'), b = bone(shape(m, t + h), 'toeR');
  return gap3(a, b) / (2 * h);
};
/** When the joint at the top of each bone moves fastest, seconds: hip for the thigh, knee for the shin, ankle for the foot. */
export function peakTimes(m: Move, bones: string[]): Record<string, number> {
  const best = Object.fromEntries(bones.map(b => [b, [0, 0]])), c = m.marks.contact, h = 1 / 120;
  for (let t = c - 0.2; t <= c + 0.08; t += 1 / 240) {
    const a = shape(m, t - h), b = shape(m, t + h);
    for (const n of bones) { const speed = gap3(bone(a, n), bone(b, n)); if (speed > best[n][0]) best[n] = [speed, t]; }
  }
  return Object.fromEntries(bones.map(b => [b, best[b][1]]));
}
/** The ball's path over the pitch every 5 ms from the drop to contact, for a kicker who starts at 0 and runs along −z. */
export function ballPath(id: KickKind): { t: number; at: V }[] {
  const out: { t: number; at: V }[] = [], p = new Float64Array(3), k = new Float64Array(2), end = get(id).marks.contact;
  for (let t = 0; t <= end; t += 0.005) if (ballInKick(id, t, p)) { kickerAt(id, t, k); out.push({ t, at: [p[0] + k[0], p[1], p[2] + k[1]] }); }
  return out;
}
/** Acceleration along each axis, m/s², when it is the same all the way. Throws when it is not. */
export function accelerationOf(path: { t: number; at: V }[]): V {
  const at = (i: number, c: number) => (path[i + 1].at[c] - 2 * path[i].at[c] + path[i - 1].at[c]) / 0.005 ** 2, n = path.length;
  return [0, 1, 2].map(c => {
    const all = Array.from({ length: n - 2 }, (_, i) => at(i + 1, c)), mean = all.reduce((s, x) => s + x, 0) / all.length;
    if (all.some(x => Math.abs(x - mean) > 0.01)) throw new Error(`axis ${c} does not accelerate evenly`);
    return mean;
  }) as V;
}
export function lowestTime(height: (t: number) => number, from: number, to: number): number {
  let best = from;
  for (let t = from; t <= to; t += 0.001) if (height(t) < height(best)) best = t;
  return best;
}
export { launchPoint };
