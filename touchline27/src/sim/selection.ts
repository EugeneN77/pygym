/** Who the user controls. */
import { control } from '../config/play';
import { holderOf } from './flow';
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

/** Hands control on when somebody else has the ball, or can get to it much sooner. */
export function select(state: MatchState): void {
  const { phase, players } = state;
  if (phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') return;
  const has = withBall(state);
  if (has >= 0) { state.selected = has; return; }
  const { x, z, vx, vz } = markBall(state), now = players[state.selected]; let best: PlayerState | null = null, least = Infinity;
  for (const p of players) if (p.team === 0 && useful(p)) { const t = timeTo(p, x, z, vx, vz); if (t < least) { best = p; least = t; } }
  if (!best || best === now) return;
  if (now.team !== 0 || !useful(now) || timeTo(now, x, z, vx, vz) > least + control.gain) state.selected = best.id;
}
