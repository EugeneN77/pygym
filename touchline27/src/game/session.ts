/** One match on screen: steps the rules evenly, however fast the phone draws. */
import { createMatch, STEP } from '../sim/match';
import type { Input, Match, MatchSetup, SimEvent } from '../sim/types';

/** Where everybody was one step ago. The ball's place is x, y and z. */
export interface Snapshot { x: Float64Array; z: Float64Array; facing: Float64Array; ball: Float64Array }
export interface Picture {
  /** Draws the match `blend` of the way from `before` to now. `dt` is the time in the match since the last picture, and `events` is all that happened in it. */
  frame(match: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]): void;
  dispose(): void;
}
export interface Session {
  readonly match: Match;
  readonly paused: boolean;
  /** Moves the match on by so many seconds of real time and draws it. While paused it only draws. */
  frame(dt: number): void;
  /** Draws the match where it stands, while the players breathe and look round for so many seconds. */
  wait(dt: number): void;
  /** Nothing moves until `resume`. A kick that is being held is called off, or it would go off as soon as the match goes on. */
  pause(): void;
  resume(): void;
  /** After the graphics were reset. The match itself does not notice. */
  replacePicture(p: Picture): void;
}

/** A phone that draws fewer than ten pictures a second slows the match down. */
const MOST = 6, NONE: readonly SimEvent[] = [];

export function createSession({ setup, input, picture }: { setup: MatchSetup; input: () => Input; picture: Picture }): Session {
  const match = createMatch(setup), { state } = match, n = state.players.length, events: SimEvent[] = [];
  const before: Snapshot = { x: new Float64Array(n), z: new Float64Array(n), facing: new Float64Array(n), ball: new Float64Array(3) };
  let shown = picture, paused = false, left = 0;
  const remember = (): void => {
    for (let i = 0; i < n; i++) { const p = state.players[i]; before.x[i] = p.x; before.z[i] = p.z; before.facing[i] = p.facing; }
    before.ball[0] = state.ball.x; before.ball[1] = state.ball.y; before.ball[2] = state.ball.z;
  };
  remember();
  return {
    match, get paused() { return paused; },
    frame(dt) {
      if (paused) { shown.frame(match, before, left / STEP, 0, NONE); return; }
      const was = left; left = Math.min(left + dt, MOST * STEP); const passed = left - was; events.length = 0;
      while (left >= STEP - 1e-9) {
        remember(); match.step(input()); left = Math.max(0, left - STEP);
        for (const e of match.events) { events.push(e); if (e.type === 'setPiece') remember(); }
      }
      shown.frame(match, before, left / STEP, passed, events);
    },
    wait(dt) { shown.frame(match, before, left / STEP, dt, NONE); },
    pause() { paused = true; state.power = 0; }, resume() { paused = false; },
    replacePicture(p) { shown.dispose(); shown = p; },
  };
}
