/** Penalties: who gets one, what the side makes of it, and the kick that finds touch. */
import { penalties } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { clamp, hypot } from '../core/math';
import { choiceOf } from './ai/kicker';
import { dir, emit, holderOf, other, shirt, STEP } from './flow';
import { kickOut } from './kicking';
import { goOnWith, halt, lineUp } from './restarts';
import type { MatchState, Offence, PlayerState, Team } from './types';

export type Choice = 'tap' | 'touch' | 'posts';
const KINDS = { tap: 'penaltyTap', touch: 'penaltyTouch', posts: 'shot' } as const;
const LONG = PITCH.halfLength - rules.fiveMetres;

/** The side `team` gets a penalty there, for what `player` of the other side has done. After a review play has stopped already. */
export function award(state: MatchState, team: Team, x: number, z: number, player: number, why: Offence, pause = penalties.pause): void {
  state.penalty = { team, x: clamp(x, 1 - PITCH.halfWidth, PITCH.halfWidth - 1), z: clamp(z, -LONG, LONG), left: penalties.time }; state.stats.conceded[other(team)]++;
  if (state.phase !== 'review') halt(state); emit(state, { type: 'penalty', team, why, player });
  goOnWith(state, { kind: 'penalty', team, x: state.penalty.x, z: state.penalty.z, in: pause });
}

/** Metres from the mark to the middle of the posts. */
export const toPosts = ({ penalty }: MatchState): number => hypot(penalty!.x, PITCH.halfLength - penalty!.z * dir(penalty!.team));
export function canChoose(state: MatchState, team: Team, choice: Choice): boolean {
  return state.phase === 'penalty' && !state.next && state.penalty?.team === team && (choice !== 'posts' || toPosts(state) <= penalties.posts);
}
/** The captain has decided. False if there is nothing to decide any more. */
export function choose(state: MatchState, choice: Choice): boolean {
  const { penalty } = state;
  if (!penalty || !canChoose(state, penalty.team, choice)) return false;
  lineUp(state, { kind: KINDS[choice], team: penalty.team, x: penalty.x, z: penalty.z, in: 0 }); return true;
}

/** Sends the ball over the nearer touchline, further on by what the kicker's boot is worth, but not closer to the goal line than a lineout can be. */
function findTouch(state: MatchState, p: PlayerState): void {
  const d = dir(p.team), { x, z } = state.penalty!, side = Math.sign(x || 1), share = clamp((p.punt - 55) / 44, 0, 1), to = Math.min(LONG, z * d + penalties.gain + share * penalties.gainMore) * d;
  const dx = side * PITCH.halfWidth - p.x, dz = to - p.z;
  kickOut(state, p, Math.atan2(dx, -dz), hypot(dx, dz) + penalties.beyond, 'penaltyTouch');
}

/** One step of a penalty until somebody has chosen, and of the kick to touch. */
export function stepPenalty(state: MatchState): void {
  const { penalty, phase, phaseTime, setup, restart } = state;
  if (!penalty || state.next) return;
  if (phase === 'restart') { const p = holderOf(state); if (restart?.kind === 'penaltyTouch' && !state.kick && p && phaseTime >= penalties.steadies) findTouch(state, p); return; }
  if (phase !== 'penalty') return;
  penalty.left -= STEP;
  if ((penalty.team === 1 || setup.autoplay) && phaseTime >= penalties.waits) choose(state, choiceOf(state, penalty.team));
  else if (penalty.left <= STEP / 2) choose(state, toPosts(state) <= penalties.postsAlone ? 'posts' : 'touch');
}
/** Whoever kicks at goal and into touch. */
export const kickerOf = (state: MatchState, team: Team): PlayerState => shirt(state, team, 10);
