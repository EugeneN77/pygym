/** Who the user controls. */
import { control, running } from '../config/play';
import { hypot } from '../core/math';
import { holderOf, STEP } from './flow';
import { markBall, timeTo } from './chase';
import type { MatchState, PlayerState } from './types';

/** Whether it makes sense to control somebody just now. Whoever dived past a carrier is out of it. */
const useful = (p: PlayerState): boolean => p.onside && (p.mode === 'free' || p.mode === 'busy' && p.act !== 'tackle' && p.act !== 'stagger');

/** Whoever of the user's team has the ball or is about to, −1 if nobody is. */
function withBall(state: MatchState): number {
  const { pass, ruck, take, players } = state, c = holderOf(state);
  if (ruck) return (ruck.winner ?? ruck.team) === 0 ? ruck.digger : -1;
  if (take) return players[take.player].team === 0 ? take.player : -1;
  if (c) return c.team === 0 ? c.id : -1;
  return pass && players[pass.to].team === 0 ? pass.to : -1;
}

/** Whether somebody can be under a kick by the time it comes down. The way they run now does not count. */
export function inTime(state: MatchState, p: PlayerState): boolean {
  if (!state.landing) return false;
  const { x, z } = markBall(state); return timeTo(p, x, z, 0, 0, false) <= state.landing.in + control.late;
}

/** Whom Switch gives the user: of those who can still play the closest to the ball carrier, or the next closest if that one has been theirs for a moment. −1 if there is nobody else. */
export function nextChaser(state: MatchState): number {
  const { x, z } = markBall(state); let first = -1, second = -1, least = Infinity, next = Infinity;
  for (const p of state.players) if (p.team === 0 && useful(p)) {
    const far = hypot(p.x - x, p.z - z);
    if (far < least) { second = first; next = least; first = p.id; least = far; } else if (far < next) { second = p.id; next = far; }
  }
  return first !== state.selected ? first : second < 0 ? -1 : state.chosenFor < control.again ? first : second;
}
/** The user takes that one, and keeps them for a while. */
export function takeOver(state: MatchState): void {
  const id = nextChaser(state); if (id < 0) return;
  if (id !== state.selected) { state.selected = id; state.chosenFor = 0; } state.kept = control.keeps;
}

/** Hands control on when somebody else has the ball, or can get to it much sooner. */
export function select(state: MatchState): void {
  const was = state.selected; choose(state); state.chosenFor = state.selected === was ? state.chosenFor + STEP : 0;
}
function choose(state: MatchState): void {
  const { phase, players } = state; state.kept = Math.max(0, state.kept - STEP);
  if (phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') { state.kept = 0; return; }
  const has = withBall(state);
  if (has >= 0) { state.selected = has; state.kept = 0; return; }
  if (state.kept > 0) { if (!state.landing && useful(players[state.selected])) return; state.kept = 0; }
  const { x, z, vx, vz } = markBall(state), now = players[state.selected]; let best: PlayerState | null = null, least = Infinity;
  for (const p of players) if (p.team === 0 && useful(p)) { const t = timeTo(p, x, z, vx, vz); if (t < least) { best = p; least = t; } }
  if (!best || best === now) return;
  // Steering somebody who will be too late for a kick is no use to anyone.
  if (state.landing && inTime(state, best) && !inTime(state, now)) { state.selected = best.id; return; }
  // Whoever is being steered somewhere stays the user's for longer, and longer still if they have only just been given to them. The way they run is the user's doing and does not count.
  const pushed = hypot(state.stickX, state.stickY) >= running.deadZone, gain = control.gain + (pushed ? control.steered + control.settling * Math.max(0, 1 - state.chosenFor / control.settled) : 0);
  if (now.team !== 0 || !useful(now) || timeTo(now, x, z, vx, vz, false) > least + gain) state.selected = best.id;
}
