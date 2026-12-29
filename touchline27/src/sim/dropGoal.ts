/** Drop goals from open play: the pointer that runs while play goes on, the kick, and whether it goes over. */
import { drops } from '../config/play';
import { PITCH } from '../config/rules';
import { hypot } from '../core/math';
import { chance, dir, holderOf, lawsOf, STEP } from './flow';
import { canKick, startGoalKick } from './kicking';
import { isGood, meterOf, settle, wayTo } from './scoring';
import type { MatchState, PlayerState, Team } from './types';

/** Whether whoever has the ball is where a drop goal makes sense. */
export function canDrop(state: MatchState, team: Team): boolean {
  if (!lawsOf(state).full || !canKick(state, team)) return false;
  const p = holderOf(state)!, out = PITCH.halfLength - p.z * dir(team); return out > drops.closest && hypot(p.x, out) <= drops.furthest;
}
const meterFrom = (p: PlayerState, t: number): ReturnType<typeof meterOf> => meterOf(p.x, p.goal, t, p.z * dir(p.team));

/** The pointer starts. The carrier runs on, and can be tackled. */
export function startAim(state: MatchState): void { state.aiming = { player: state.ball.holder, left: drops.aims }; point(state); }
function point(state: MatchState): void {
  const { player, left } = state.aiming!, { error, spread } = meterFrom(state.players[player], drops.aims - left); state.meter = { x: error / spread, error, spread, secondsLeft: left };
}
/** Whether the carrier can begin the kick: they have the ball in their hands and nothing else to do. */
export const canShootDrop = (state: MatchState): boolean => state.aiming !== null && canKick(state, state.players[state.aiming.player].team);
/** Kicks with the pointer where it is now. */
export function shootDrop(state: MatchState): void {
  if (!canShootDrop(state)) return;
  drop(state, state.players[state.aiming!.player], state.meter!.error); state.aiming = null; state.meter = null;
}
/** Kicks at once, as well as somebody who is not the user does it: `slip` is how far from the right moment they are, seconds, most of the time. */
export function dropNow(state: MatchState, p: PlayerState, slip: number): void {
  const { speed, spread } = meterFrom(p, 0), off = Math.sqrt(-2 * Math.log(1 - chance(state, 'kick') * 0.999)) * Math.cos(2 * Math.PI * chance(state, 'kick')); drop(state, p, spread * Math.sin(off * slip * speed));
}
function drop(state: MatchState, p: PlayerState, error: number): void {
  const { runs } = drops; startGoalKick(state, p, 'dropKick', error, wayTo(p.team, p.x + p.vx * runs, p.z + p.vz * runs));
}

/** One step of the pointer, and of a ball on its way to the posts. */
export function stepAim(state: MatchState): void {
  const { aiming, kick, ball, phase } = state;
  if (aiming) {
    aiming.left -= STEP;
    if (phase !== 'open' || ball.holder !== aiming.player || kick || state.pass || aiming.left <= STEP / 2) { state.aiming = null; state.meter = null; } else point(state);
  }
  if (phase !== 'open' || !kick?.launched || kick.goal === null || ball.z * dir(state.players[kick.by].team) < PITCH.halfLength) return;
  const { team } = state.players[kick.by]; settle(state, { team, kicker: kick.by, x: kick.fromX, z: kick.fromZ, points: 3 }, isGood(kick.goal) ? 'good' : 'wide', 'dropGoal');
}
