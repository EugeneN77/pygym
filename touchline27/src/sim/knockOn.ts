/** Hands that fail: in Fifteens a ball taken with an opponent close by may go to ground, and play stops soon after. */
import { errors } from '../config/play';
import { hypot } from '../core/math';
import { chance, dir, emit, lawsOf, STEP } from './flow';
import { stoppage } from './restarts';
import type { MatchState, PlayerState } from './types';

/** The ball arrives at somebody's hands. True if it slips through them, forwards. */
export function drops(state: MatchState, p: PlayerState): boolean {
  if (!lawsOf(state).full) return false;
  let pressed = false; for (const q of state.players) if (q.team !== p.team && q.mode !== 'down' && hypot(q.x - p.x, q.z - p.z) < errors.near) pressed = true;
  if (!pressed || chance(state, 'pass') >= errors.drops) return false;
  const { ball } = state;
  Object.assign(ball, { holder: -1, last: p.id, state: 'loose', bounces: 0, vx: p.vx * 0.5, vy: errors.up, vz: p.vz * 0.5 + dir(p.team) * errors.ahead });
  state.pass = null; state.kick = null; state.take = null; state.landing = null; state.queued = null; state.dropped = { player: p.id, left: errors.falls, x: p.x, z: p.z };
  emit(state, { type: 'knockOn', player: p.id }); return true;
}
/** One step until the whistle. */
export function stepDropped(state: MatchState): void {
  if (state.dropped && (state.dropped.left -= STEP) <= STEP / 2) stoppage(state, 'knockOn');
}
