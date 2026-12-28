/** Who wins the ball in a scrum of eight or a lineout of seven, and the one tap with which the user can change that. */
import { fullPieces as full } from '../config/play';
import type { Difficulty } from '../config/skill';
import { clamp } from '../core/math';
import { chance, emit, other } from './flow';
import type { MatchState, SetPiece, Team } from './types';

/** Half the width of the green band, where 1 is the way of the pointer from the edge to the middle. */
export const GREEN = full.green / full.centre;
/** Where the pointer is: −1 when everybody is in place, 0 in the middle of the green band. */
export const pointerOf = ({ time }: Pick<SetPiece, 'time'>): number => clamp(time / full.centre - 1, -1, 1);

const LEVEL: Readonly<Record<Difficulty, number>> = { easy: -1, medium: 0, hard: 1, expert: 2 };
export type Timing = 'well' | 'badly' | 'none';
/** Chance that the user's side gets the ball, whoever feeds or throws in. */
export function winChance(kind: SetPiece['kind'], own: boolean, timing: Timing, difficulty: Difficulty): number {
  const base = kind === 'scrum' ? full.feedWins : full.throwWins, tap = timing === 'well' ? (own ? full.keeps : full.steals) : timing === 'badly' && own ? -full.spoils : 0;
  return clamp((own ? base : 1 - base) + tap - full.byLevel * LEVEL[difficulty], 0.02, 0.98);
}

/** Whether a tap would count now. */
export function canTap({ setPiece, setup, next }: MatchState): boolean {
  const c = setPiece?.contest; return !!c && !next && !setup.autoplay && c.at < 0 && !c.decided && setPiece.time >= full.opens;
}
export function tapContest(state: MatchState): boolean {
  if (!canTap(state)) return false;
  const { setPiece: piece } = state, c = piece!.contest!; c.at = piece!.time; c.well = Math.abs(c.at - full.centre) <= full.green;
  emit(state, { type: 'contest', team: 0, well: c.well }); return true;
}
/** Says who gets the ball, once. */
export function decide(state: MatchState, piece: SetPiece): Team {
  const c = piece.contest!; if (c.decided) return piece.winner!;
  c.decided = true; const { setup } = state, dice = chance(state, 'setPiece'), base = piece.kind === 'scrum' ? full.feedWins : full.throwWins;
  if (setup.autoplay) return (piece.winner = dice < base ? piece.team : other(piece.team));
  return (piece.winner = dice < winChance(piece.kind, piece.team === 0, c.at < 0 ? 'none' : c.well ? 'well' : 'badly', setup.difficulty) ? 0 : 1);
}
