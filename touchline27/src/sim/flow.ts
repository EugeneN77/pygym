/** Phases, the end of play and the small things that every part of the rules needs. */
import { LAWS, type Laws } from '../config/laws';
import { PITCH } from '../config/rules';
import { MATES, SKILL, type Skill } from '../config/skill';
import { roll } from '../core/rng';
import type { MatchSetup, MatchState, Phase, PlayerState, SimEvent, Side, StreamName, Team } from './types';

/** Seconds that one step takes. */
export const STEP = 1 / 60;

/** Seconds until somebody thinks again who is to leave things as they are. */
export const NEVER = 1e6;

/** The way a team attacks: −1 is up the screen. */
export const dir = (team: Team): -1 | 1 => (team === 0 ? -1 : 1);
export const other = (team: Team): Team => (team === 0 ? 1 : 0);
/** Which way across the pitch a side is for a team that faces the way it attacks. */
export const across = (team: Team, side: Side): -1 | 1 => ((side === 'L') === (team === 0) ? -1 : 1);
/** Whether a place is behind the team's own 22 m line. */
export const inOwn22 = (team: Team, z: number): boolean => -z * dir(team) >= PITCH.twentyTwo;
/** Whether a place is in the team's own in-goal. */
export const inOwnGoal = (team: Team, z: number): boolean => -z * dir(team) > PITCH.halfLength;
/** Heading of a player who looks where their team attacks. */
export const onward = (team: Team): number => (team === 0 ? 0 : Math.PI);

export const lawsOf = ({ setup }: { readonly setup: MatchSetup }): Laws => LAWS[setup.format ?? 'sevens'];
/** How well a side plays. The level of difficulty is only about opponents of the user. */
export const skillOf = ({ setup }: { readonly setup: MatchSetup }, team: Team): Readonly<Skill> => (team === 0 || setup.autoplay ? MATES : SKILL[setup.difficulty]);
/** Whoever wears a shirt: 9 to 15 in Sevens, 1 to 15 in Fifteens. */
export function shirt(state: MatchState, team: Team, n: number): PlayerState { const { perSide } = lawsOf(state); return state.players[team * perSide + n - 16 + perSide]; }

export const emit = (state: MatchState, event: SimEvent): void => { state.events.push(event); if (event.type === 'setPiece') state.placed = state.time; };
/** A seeded number from 0 to 1. */
export const chance = (state: MatchState, of: StreamName): number => roll(state.dice[of]);
export const between = (state: MatchState, of: StreamName, min: number, max: number): number => min + (max - min) * chance(state, of);
export const holderOf = (state: MatchState): PlayerState | null => (state.ball.holder < 0 ? null : state.players[state.ball.holder]);

/** The only way from one phase to the next. */
export function enter(state: MatchState, phase: Phase): void { state.phase = phase; state.phaseTime = 0; }

/** Minutes in a period of extra time. */
export const extraMinutes = (setup: MatchSetup): number => { const { minutes, of } = lawsOf({ setup }).extra; return Math.max(1, setup.minutes * minutes / of); };
/** Whether the next points of any kind win the match. */
export const sudden = (state: MatchState): boolean => state.half > 2 + lawsOf(state).extra.before;
/** Whether the match is over at the end of this period if one side is ahead. */
export const ends = (state: MatchState): boolean => state.half === 2 || state.half >= 2 + lawsOf(state).extra.before && state.half > 2;
/** The points that decide a match in which the next ones win. */
export function decide(state: MatchState): void { state.lastPlay = true; state.penalty = null; endPlay(state); }

/** Play has come to a stop. Ends the half if time is up, and nothing else does. A penalty is always taken, with the lineout or the kick at goal that comes of it. */
export function endPlay(state: MatchState): void {
  if (!state.lastPlay || state.penalty) return;
  state.restart = state.next = state.setPiece = null; state.aiming = null; state.meter = null; state.landing = null; state.queued = null; state.power = 0;
  const done = ends(state) && (!state.setup.decides || state.score[0] !== state.score[1]);
  enter(state, done ? 'fullTime' : 'halfTime'); emit(state, { type: 'whistle', why: done ? 'fullTime' : state.half === 1 ? 'halfTime' : 'extraTime' });
}
