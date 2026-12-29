/** The TMO. What really happened is decided when it happens. A review only shows it, and play goes on with what follows from it. */
import { errors } from '../config/play';
import { timing } from '../config/timing';
import { rules } from '../config/rules';
import { lengthOf, tmo, type Subject } from '../config/tmo';
import { SLIDE } from '../core/hits';
import { chance, emit, enter, lawsOf, STEP } from './flow';
import { award } from './penalty';
import { goOnWith, halt, nextAfter, scrumAt } from './restarts';
import { giveTry, putDown } from './scoring';
import type { Foul, Hold, MatchState, Next, Review, Ruck, Team } from './types';

/** Seconds from one review to the next. */
export const apartIn = ({ setup }: Pick<MatchState, 'setup'>): number => Math.max(tmo.apart, setup.minutes * 60 * tmo.share);
/** Whether the last review is long enough ago for another. */
const rested = (state: MatchState): boolean => !state.review && !state.foul && (state.reviewed < 0 ? state.time >= tmo.first : state.time - state.reviewed >= apartIn(state));

/** When the decision is told, in seconds after the whistle. */
const decides = ({ what }: Review): number => tmo.call + lengthOf(what);
/** The referee calls for the pictures, they are shown, and the decision is told. */
export const stageOf = (review: Review): 'call' | 'replay' | 'verdict' => (review.told ? 'verdict' : review.time < tmo.call ? 'call' : 'replay');
/** Seconds since the replay began, below nought before it. */
export const replayTime = (review: Review): number => review.time - tmo.call;

/** What the pictures show now: what and whom it is about, when it happened in the time of the match, and how many seconds they have run. */
export interface Showing { what: Subject; player: number; other: number; at: number; time: number }
const now: Showing = { what: 'try', player: 0, other: 0, at: 0, time: 0 };
/** Null while there are none. The next call writes over it. */
export function showing({ review, scored }: Pick<MatchState, 'review' | 'scored'>): Showing | null {
  if (review && stageOf(review) === 'replay') { now.what = review.what; now.player = review.player; now.other = review.other; now.at = review.at; now.time = replayTime(review); return now; }
  if (scored && scored.shown >= 0) { now.what = 'try'; now.player = scored.player; now.other = scored.by; now.at = scored.at; now.time = scored.shown; return now; }
  return null;
}

/** Play stops for a review, unless time is up and it would only take the ball from those who have it. `stopped` says that the whistle has gone already. */
function ask(state: MatchState, review: Omit<Review, 'time' | 'told'>, stopped = false): boolean {
  if (state.lastPlay && !review.upheld && review.what !== 'grounding') return false;
  if (!stopped) halt(state);
  state.review = { ...review, time: 0, told: false }; state.foul = null; state.restart = state.next = state.setPiece = null;
  enter(state, 'review'); emit(state, { type: 'review', what: review.what, player: review.player, other: review.other }); return true;
}

/** Somebody has the carrier around the chest. Whether that was high, and whether the referee saw something in it. */
export function wasHigh(state: MatchState, { carrier, tackler }: Hold, speed: number): boolean {
  if (speed < tmo.moving || !rested(state) || chance(state, 'review') >= tmo.suspects) return false;
  const high = chance(state, 'review') < tmo.high, { x, z } = state.players[carrier];
  state.foul = { tackler, carrier, high, at: state.time + tmo.meets, x, z, in: tmo.whistle }; return high;
}
/** The whistle for a tackle that may have been high. If play has stopped for something else, `next` is what it would go on with. */
export function callFoul(state: MatchState, foul: Foul, next: Next | null): boolean {
  const { tackler, carrier, high, at, x, z } = foul, { ball } = state; state.foul = null;
  // Somebody has let it slip meanwhile, and the whistle for that was still to come.
  const after = next ?? (state.dropped ? nextAfter(state, 'knockOn') : scrumAt(state.attacking, ball.x, ball.z));
  return ask(state, { what: 'highTackle', player: tackler, other: carrier, team: state.players[carrier].team, x, z, at, upheld: high, after }, next !== null);
}

/** Somebody is brought down over the line. True if the referee wants to know whether the ball was, and then the TMO tells what comes of it. */
export function inDoubt(state: MatchState, { carrier, tackler, time }: Hold): boolean {
  if (!rested(state) || chance(state, 'review') >= tmo.doubts) return false;
  const { x, z, team } = state.players[carrier], upheld = lawsOf(state).full ? chance(state, 'tackle') >= errors.heldUp : chance(state, 'review') >= tmo.heldUpSevens;
  return ask(state, { what: 'grounding', player: carrier, other: tackler, team, x, z, at: state.time + Math.max(0, timing.fallAfter + SLIDE / 2 - time) + (upheld ? tmo.down : -tmo.up), upheld, after: nextAfter(state, 'heldUp') });
}

/** Somebody on the ground has not let go, and `by` has their hands on the ball. True if the TMO is to look at it, and false if the penalty stands as it is. */
export function checked(state: MatchState, r: Ruck, by: number, team: Team): boolean {
  if (!rested(state) || chance(state, 'review') >= tmo.checks) return false;
  return ask(state, { what: 'holdingOn', player: r.tackled, other: by, team, x: r.x, z: r.z, at: state.time, upheld: chance(state, 'review') >= tmo.overturned, after: scrumAt(r.team, r.x, r.z) });
}

/** The user has seen enough. */
export function skipReview({ review, scored }: MatchState): void { if (review && !review.told) review.time = decides(review); else if (scored && scored.shown >= 0) scored.shown = lengthOf('try'); }
export const canSkip = ({ review, scored, phaseTime }: MatchState): boolean => (review ? !review.told && review.time >= tmo.settles : scored !== null && scored.shown >= 0 && phaseTime >= rules.tryPause + tmo.settles);

/** One step of a review, or of the moment between a tackle and the whistle for it. */
export function stepReview(state: MatchState): void {
  const { foul, review } = state;
  if (foul && (foul.in -= STEP) <= STEP / 2) callFoul(state, foul, null);
  if (!review) return;
  review.time += STEP;
  // It really is down: that is what the pictures are going to show.
  if (review.what === 'grounding' && review.upheld && state.ball.holder === review.player && state.time >= review.at - tmo.down) putDown(state, state.players[review.player]);
  if (!review.told) { if (review.time >= decides(review) - STEP / 2) tell(state, review); return; }
  if (review.time < decides(review) + tmo.verdict - STEP / 2) return;
  const { upheld, what, team, x, z, player, after } = review; over(state);
  if (upheld && what !== 'grounding') award(state, team, x, z, player, what, tmo.after); else goOnWith(state, { ...after, in: tmo.after });
}
function tell(state: MatchState, review: Review): void {
  const { what, upheld, team, player, after } = review; review.told = true; review.time = decides(review);
  emit(state, { type: 'verdict', what, upheld, team: upheld ? team : after.team, player });
  if (what !== 'grounding') return;
  // A try is given on the spot. Everything else goes on once it has been told.
  if (upheld) { over(state); giveTry(state, state.players[player], review.x, review.z); } else emit(state, { type: 'heldUp', player });
}
function over(state: MatchState): void { state.review = null; state.reviewed = state.time; }
