/** What the user's thumbs do: which button means what right now, and what happens when it is pressed. */
import { running } from '../config/play';
import { hypot } from '../core/math';
import { canRun } from './movement';
import { pass, receiverOn, tryIntercept } from './passing';
import { canCommit, commit } from './ruck';
import { attemptTackle } from './tackling';
import type { ButtonId, Buttons, Input, MatchState, Press, Slot } from './types';

const PRESSES: readonly Press[] = ['main', 'left', 'right', 'read'];
const slot = (id: ButtonId, enabled = true): Slot => ({ id, enabled });

/** The buttons as they are now. Null where there is none. */
export function buttonsOf(state: MatchState): Buttons {
  const none: Buttons = { main: null, left: null, right: null, read: null }, ours = state.attacking === 0, { ball } = state;
  if (state.phase === 'tackle' && ours && state.hold) {
    const can = !state.hold.offloaded && !state.pass;
    return { ...none, left: slot('offloadL', can && receiverOn(state, 'L') >= 0), right: slot('offloadR', can && receiverOn(state, 'R') >= 0) };
  }
  if (state.phase === 'ruck' && state.ruck) return { ...none, main: slot(state.ruck.team === 0 ? 'secure' : 'steal', canCommit(state.ruck, 0)) };
  if (state.phase !== 'open') return none;
  if (state.pass && ours) return { ...none, left: slot('passL', receiverOn(state, 'L') >= 0), right: slot('passR', receiverOn(state, 'R') >= 0) };
  if (ball.holder >= 0 && ours) return { ...none, left: slot('passL', receiverOn(state, 'L') >= 0), right: slot('passR', receiverOn(state, 'R') >= 0) };
  if (!ours) return { ...none, main: slot('tackle'), read: slot('intercept') };
  return none;
}

function press(state: MatchState, id: ButtonId): void {
  switch (id) {
    case 'passL': case 'passR': {
      const side = id === 'passL' ? 'L' : 'R';
      if (state.pass) state.queued ??= side; else pass(state, side, false);
      return;
    }
    case 'offloadL': case 'offloadR': if (pass(state, id === 'offloadL' ? 'L' : 'R', true)) state.hold!.offloaded = true; return;
    case 'secure': case 'steal': commit(state, 0); return;
    case 'tackle': attemptTackle(state, state.players[state.selected], true); return;
    case 'intercept': tryIntercept(state, state.players[state.selected]); return;
  }
}

/** A button acts when it goes down, and only for what it means at that moment. */
export function useButtons(state: MatchState, input: Input): void {
  for (const name of PRESSES) {
    const down = input[name], fresh = down && !state.pressed[name];
    state.pressed[name] = down;
    if (!fresh) continue;
    const now = buttonsOf(state)[name];
    if (now?.enabled) press(state, now.id);
  }
}

/** The stick tells the player the user controls where to run. Its speed follows how far it is pushed. */
export function useStick(state: MatchState, input: Input): void {
  state.stickX = input.x;
  const p = state.players[state.selected], pushed = hypot(input.x, input.y), share = pushed < running.deadZone ? 0 : Math.min(1, pushed) / pushed, pace = canRun(p) * share;
  p.wishX = input.x * pace; p.wishZ = -input.y * pace; p.look = null;
}
