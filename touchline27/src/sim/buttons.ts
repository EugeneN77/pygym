/** What the user's thumbs do. */
import { running } from '../config/play';
import { hypot } from '../core/math';
import { canRun } from './movement';
import type { Input, MatchState } from './types';

/** The stick tells the player the user controls where to run. Its speed follows how far it is pushed. */
export function useStick(state: MatchState, input: Input): void {
  const p = state.players[state.selected], pushed = hypot(input.x, input.y), share = pushed < running.deadZone ? 0 : Math.min(1, pushed) / pushed, pace = canRun(p) * share;
  p.wishX = input.x * pace; p.wishZ = -input.y * pace; p.look = null;
}
