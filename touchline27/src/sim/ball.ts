/** The ball in free flight, bouncing, rolling and in the hands of a carrier. */
import { handling } from '../config/play';
import { rules } from '../config/rules';
import { ballInKick } from '../core/kickPath';
import { hypot } from '../core/math';
import { roll } from '../core/rng';
import { emit, dir, inOwn22, STEP } from './flow';
import type { BallState, MatchState, PlayerState } from './types';

const { gravity: G, lies } = handling, spot = new Float64Array(3);

/** Sends the ball off to come down at a place, `height` metres up at its highest. Returns the seconds until it lands. */
export function launch(ball: BallState, from: readonly [number, number, number], toX: number, toZ: number, height: number): number {
  const top = Math.max(height, from[1] + 0.01, lies + 0.01), up = Math.sqrt(2 * G * (top - from[1])), seconds = up / G + Math.sqrt(2 * (top - lies) / G);
  [ball.x, ball.y, ball.z] = from; ball.vx = (toX - from[0]) / seconds; ball.vz = (toZ - from[2]) / seconds; ball.vy = up;
  ball.holder = -1; ball.bounces = 0;
  return seconds;
}

/** How high a ball has to go to be in the air for so long, from a height. */
export function heightFor(seconds: number, from: number): number {
  const up = (lies - from + G / 2 * seconds * seconds) / seconds;
  return from + up * up / (2 * G);
}

/** One step of a ball that nobody holds. */
export function stepBall(ball: BallState, dt: number): void {
  if (ball.y <= lies + 1e-9 && ball.vy === 0) {
    const speed = hypot(ball.vx, ball.vz), k = speed > handling.rolls * dt ? 1 - handling.rolls * dt / speed : 0;
    ball.vx *= k; ball.vz *= k; ball.x += ball.vx * dt; ball.z += ball.vz * dt; ball.y = lies;
    return;
  }
  // The exact moment at which it meets the ground, so that it lands where it was aimed whatever the step.
  const height = ball.y - lies, meets = (ball.vy + Math.sqrt(Math.max(0, ball.vy * ball.vy + 2 * G * height))) / G;
  if (meets > dt) { fall(ball, dt); return; }
  fall(ball, meets); ball.y = lies;
  const up = -ball.vy * handling.bounceUp, first = ball.bounces++ === 0;
  ball.vx *= handling.bounceOn; ball.vz *= handling.bounceOn;
  if (!first) {
    const aside = (roll(ball.odd) - 0.5) * 2 * handling.hop, { vx, vz } = ball;
    ball.vx = vx - vz * aside; ball.vz = vz + vx * aside;
  }
  ball.vy = up < handling.settles ? 0 : up;
  if (ball.vy > 0) fall(ball, dt - meets); else { ball.x += ball.vx * (dt - meets); ball.z += ball.vz * (dt - meets); }
}
function fall(ball: BallState, dt: number): void {
  ball.x += ball.vx * dt; ball.z += ball.vz * dt; ball.y += ball.vy * dt - G / 2 * dt * dt; ball.vy -= G * dt;
}

/** Keeps the ball in its carrier's arm. Somebody on the ground lays it back for their own side. */
export function carryBall(state: MatchState): void {
  const { ball, ruck, kick } = state;
  if (ruck && ruck.tackled === ball.holder) {
    const dx = ruck.ballX - ball.x, dy = lies - ball.y, dz = ruck.ballZ - ball.z, off = hypot(dx, dy, dz), k = off > handling.lays * STEP ? handling.lays * STEP / off : 1;
    ball.x += dx * k; ball.y += dy * k; ball.z += dz * k; ball.vx = ball.vy = ball.vz = 0;
    return;
  }
  const p = state.players[ball.holder], s = Math.sin(p.facing), c = Math.cos(p.facing), { holdAhead: a, holdRight: r } = handling;
  if (kick && !kick.launched && kick.by === p.id && ballInKick(kick.kind, kick.time, spot)) {
    ball.vx = (p.x + c * spot[0] - s * spot[2] - ball.x) / STEP; ball.vz = (p.z + s * spot[0] + c * spot[2] - ball.z) / STEP; ball.vy = (spot[1] - ball.y) / STEP;
    ball.x += ball.vx * STEP; ball.z += ball.vz * STEP; ball.y = spot[1];
    return;
  }
  const dx = p.x + s * a + c * r - ball.x, dz = p.z - c * a + s * r - ball.z, dy = (p.mode === 'down' ? 0.25 : handling.holdHeight) - ball.y, off = hypot(dx, dy, dz), most = (handling.brings + hypot(p.vx, p.vz)) * STEP;
  // Taken off the turf or out of the air, it comes up in the arms.
  const k = off > most && off < 2 ? most / off : 1;
  ball.x += dx * k; ball.y += dy * k; ball.z += dz * k;
  ball.vx = p.vx; ball.vz = p.vz; ball.vy = 0;
}

/** Whether somebody could take hold of a free ball right now. */
export function reachable(state: MatchState, p: PlayerState): boolean {
  const { ball } = state;
  return ball.holder < 0 && ball.state !== 'dead' && ball.state !== 'tee' && p.mode === 'free' && p.onside && ball.y <= handling.high && hypot(ball.x - p.x, ball.z - p.z) <= handling.reach;
}

/** The ball is theirs from now on. If it was the other side's, they are the attack. */
export function gather(state: MatchState, p: PlayerState): void {
  const { ball } = state;
  const { kick } = state, theirs = kick !== null && kick.launched && state.players[kick.by].team !== p.team;
  ball.holder = p.id; ball.last = p.id; ball.state = 'held'; ball.bounces = 0; state.heldFor = 0; state.caught = false; state.landing = null; state.queued = null; state.kick = null; state.take = null;
  if (kick?.launched || state.attacking !== p.team) { state.brought = !inOwn22(p.team, p.z); state.broughtHalf = p.z * dir(p.team) > 0; }
  if (state.attacking !== p.team && p.team === 0 && !kick?.launched) state.turnedFor = 0;
  if (state.attacking !== p.team) { state.attacking = p.team; state.phaseCount = 1; emit(state, { type: 'turnover', team: p.team }); }
  // Whoever was ahead of the kicker stays out of it until somebody has run with the ball.
  if (theirs) state.onsideIn = rules.onsideRun; else for (const q of state.players) q.onside = true;
  carryBall(state);
}

/** One step of the ball, whoever has it. */
export function moveBall(state: MatchState, dt: number): void {
  const { ball } = state;
  if (state.setPiece && !state.next) return;
  if (ball.holder >= 0) carryBall(state);
  else if (ball.state !== 'pass' && ball.state !== 'held' && ball.state !== 'tee') stepBall(ball, dt);
}
