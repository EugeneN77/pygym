/** Passes from hand to hand, and those who step in between. */
import { handling, passes } from '../config/play';
import { rules } from '../config/rules';
import { timing } from '../config/timing';
import { hypot } from '../core/math';
import { gather } from './ball';
import { across, dir, emit, STEP, skillOf } from './flow';
import { drops } from './knockOn';
import { steer } from './movement';
import type { MatchState, Pass, PlayerState, Side } from './types';

export const flightTime = (metres: number): number => passes.flight + passes.perMetre * metres;

/** Who would get a pass to that side from whoever has the ball, or from `passer`: the nearest runner there who is level or behind, or the next one if it skips them. −1 for nobody. */
export function receiverOn(state: MatchState, side: Side, passer?: PlayerState, skip = false): number {
  const { players, ball } = state, from = passer ?? players[ball.holder >= 0 ? ball.holder : state.pass ? state.pass.to : ball.last]; let best = -1, next = -1, least: number = skip ? rules.skipReach : rules.passReach, second = least;
  if (!from) return -1;
  for (const p of players) {
    if (p.team !== from.team || p === from || p.mode !== 'free' || !p.onside) continue;
    const dx = (p.x - from.x) * across(from.team, side), dz = (p.z - from.z) * dir(from.team), far = hypot(dx, dz);
    if (!(dx > rules.passAcross && dz <= 0.05)) continue;
    if (far < least) { next = best; second = least; best = p.id; least = far; } else if (far < second) { next = p.id; second = far; }
  }
  return skip ? next : best;
}

/** The carrier begins to pass. False if there is nobody to pass to. */
export function pass(state: MatchState, side: Side, offload: boolean, skip = false): boolean {
  const { ball, players } = state, to = ball.holder < 0 || state.pass || state.kick ? -1 : receiverOn(state, side, undefined, skip);
  if (to < 0) return false;
  const p = players[ball.holder], q = players[to], far = hypot(q.x - p.x, q.z - p.z), long = skip || far >= passes.long, wait = long && !offload ? timing.passLong : timing.passShort;
  state.pass = { by: p.id, to, side, offload, wait, time: 0, flight: flightTime(far), fromX: p.x, fromY: handling.holdHeight, fromZ: p.z, toX: q.x, toZ: q.z };
  state.queued = null; state.power = 0;
  emit(state, { type: 'pass', player: p.id, to, side, long, offload, releaseIn: wait, flight: state.pass.flight });
  return true;
}

/** Where the receiver will be when the ball gets there. */
function aim(state: MatchState, pass: Pass, most: number): void {
  const q = state.players[pass.to], left = pass.flight - pass.time, x = q.x + q.vx * left - pass.toX, z = q.z + q.vz * left - pass.toZ, off = hypot(x, z), k = off > most ? most / off : 1;
  pass.toX += x * k; pass.toZ += z * k;
}

function release(state: MatchState, pass: Pass): void {
  const { ball, players } = state, p = players[pass.by], q = players[pass.to], s = state.stats;
  pass.fromX = ball.x; pass.fromY = ball.y; pass.fromZ = ball.z; pass.toX = q.x; pass.toZ = q.z;
  // The further they run meanwhile, the longer it takes.
  for (let i = 0; i < 3; i++) { aim(state, pass, Infinity); pass.flight = flightTime(hypot(pass.toX - pass.fromX, pass.toZ - pass.fromZ)); }
  ball.holder = -1; ball.state = 'pass'; ball.last = p.id; ball.bounces = 0;
  s.passes[p.team]++; if (pass.offload) s.offloads[p.team]++;
  emit(state, { type: 'catch', player: q.id, how: 'chest', in: pass.flight });
}

/** One step of a pass: the wind-up, the flight, and hands that are there or not. */
export function stepPass(state: MatchState): void {
  const { pass: thrown, ball, players } = state;
  if (!thrown) return;
  if (thrown.wait > 0) { thrown.wait -= STEP; if (thrown.wait <= STEP / 2) { thrown.wait = 0; release(state, thrown); } return; }
  const { x, y, z } = ball, q = players[thrown.to], next = state.queued, skip = state.queuedSkip;
  thrown.time += STEP; aim(state, thrown, passes.bends * STEP);
  const u = Math.min(1, thrown.time / thrown.flight), rise = passes.arc * thrown.flight * 4 * u * (1 - u);
  ball.x = thrown.fromX + (thrown.toX - thrown.fromX) * u; ball.z = thrown.fromZ + (thrown.toZ - thrown.fromZ) * u; ball.y = thrown.fromY + (handling.holdHeight + 0.1 - thrown.fromY) * u + rise;
  ball.vx = (ball.x - x) / STEP; ball.vy = (ball.y - y) / STEP; ball.vz = (ball.z - z) / STEP;
  if (stepIn(state, u) || u < 1) return;
  state.pass = null;
  if (q.mode === 'free' && hypot(ball.x - q.x, ball.z - q.z) <= passes.catchReach) {
    if (drops(state, q)) return;
    gather(state, q); state.caught = true;
    if (next) pass(state, next, false, skip);
  } else { ball.state = 'loose'; state.queued = null; }
}

/** Goes for a pass in the air. It takes a while, and longer until they can try again. */
export function tryIntercept(state: MatchState, p: PlayerState): void {
  if (p.mode !== 'free' || p.lock > 0 || !p.onside) return;
  p.mode = 'busy'; p.act = 'intercept'; p.busy = timing.intercept; p.lock = timing.interceptLock;
  emit(state, { type: 'intercept', player: p.id, in: handOn(state, p) });
}
const reachOf = (state: MatchState, p: PlayerState): number => (p.team === 0 && !state.setup.autoplay ? passes.interceptReach : skillOf(state, p.team).interceptReach);
/** Seconds until a pass comes within somebody's reach, or gets closest to them, if both go on as they are: they may still be turning to where they want to run. */
function handOn(state: MatchState, p: PlayerState): number {
  // The ball still flies on in the step in which this is asked.
  const { pass } = state, most = timing.intercept; if (!pass) return most / 2;
  const will = { ...p }; let least = Infinity, at = 0;
  for (let t = STEP; t <= most; t += STEP) {
    steer(will, p.wishX, p.wishZ, p.look, STEP); will.x += will.vx * STEP; will.z += will.vz * STEP;
    const u = (pass.time + t - pass.wait) / pass.flight; if (u < passes.openFrom) continue; if (u > passes.openTo) break;
    const far = hypot(pass.fromX + (pass.toX - pass.fromX) * u - will.x, pass.fromZ + (pass.toZ - pass.fromZ) * u - will.z); if (far <= reachOf(state, p)) return t - STEP;
    if (far < least) { least = far; at = t - STEP; }
  }
  return at;
}
/** Whether a hand gets to the ball in this step. */
function stepIn(state: MatchState, share: number): boolean {
  if (share < passes.openFrom || share > passes.openTo) return false;
  const { ball, players } = state; let best: PlayerState | null = null, least = Infinity;
  for (const p of players) {
    if (p.act !== 'intercept' || p.team === state.attacking) continue;
    const far = hypot(ball.x - p.x, ball.z - p.z), reach = reachOf(state, p);
    if (far <= reach && far < least) { best = p; least = far; }
  }
  if (!best) return false;
  state.pass = null; best.mode = 'free'; best.act = null; best.busy = 0;
  state.stats.interceptions[best.team]++; gather(state, best);
  return true;
}
