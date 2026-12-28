/** When the computer kicks out of the hand, and where to. */
import { drops, minds, penalties, shapes } from '../../config/play';
import { PITCH, rules } from '../../config/rules';
import { timing } from '../../config/timing';
import type { Skill } from '../../config/skill';
import { hypot } from '../../core/math';
import { roll, type Stream } from '../../core/rng';
import { chance, dir, inOwn22, lawsOf, other } from '../flow';
import { canDrop, dropNow } from '../dropGoal';
import { ready, startKick } from '../kicking';
import { canRun } from '../movement';
import { meterOf } from '../scoring';
import { canChoose, toPosts, type Choice } from '../penalty';
import type { MatchState, PlayerState, Team } from '../types';

/** With time up, somebody kicks the ball into touch, from near enough to it: when their side leads, before half-time when they are far from a try, and in the end when it is a draw. */
export function endIt(state: MatchState, p: PlayerState): boolean {
  const ahead = state.score[p.team] - state.score[other(p.team)];
  if (!state.lastPlay || !(ahead > 0 || state.half === 1 && p.z * dir(p.team) <= minds.lastTry || ahead === 0 && state.late > minds.settles)) return false;
  const side = Math.sign(p.x || 1);
  if (Math.abs(p.x) > minds.outFrom && ready(state)) startKick(state, 'punt', side, 1);
  else { const pace = canRun(p); p.go.vx = side * pace * 0.9; p.go.vz = -dir(p.team) * pace * 0.3; }
  return true;
}

/** Whether three points win the match near its end, and the ball is where they can be had. */
export function wantsDrop(state: MatchState, team: Team): boolean {
  if (!lawsOf(state).full || state.half === 1 || state.clock >= drops.late) return false;
  const { ruck, ball } = state, ahead = state.score[team] - state.score[other(team)], { x, z } = ruck ?? ball;
  return ahead <= 0 && ahead > -rules.penaltyPoints && hypot(x, PITCH.halfLength - z * dir(team)) < drops.furthest - drops.pocketBack;
}
/** A drop goal by the computer: when three points win it near the end, and now and then when nothing else works. `time` is how soon somebody will have them. */
export function dropAway(state: MatchState, p: PlayerState, time: number, skill: Skill, rng: Stream): boolean {
  // A forward carries it into the next ruck, and has it from there to somebody who can kick.
  if (p.shirt < 9 || !canDrop(state, p.team) || meterOf(p.x, p.goal, 0, p.z * dir(p.team)).green < drops.green) return false;
  const wants = wantsDrop(state, p.team);
  if (!ready(state)) { if (wants) { p.go.vx = p.go.vz = 0; p.thinks = Math.min(p.thinks, timing.upright - state.heldFor + 0.001); } return wants; }
  // For the win they try it even with somebody on their way to them.
  if (time < timing.dropKick * (wants ? 0.4 : 1) || !wants && (state.phaseCount <= drops.after || roll(rng) >= drops.likes)) return false;
  dropNow(state, p, skill.goalKickError); return true;
}

/** Kicks if they are stuck: long out of the own 22, and now and then a chip over the line in front of them. `time` is how soon somebody will have them. */
export function kickAway(state: MatchState, p: PlayerState, time: number, rng: Stream): void {
  const d = dir(p.team), deep = inOwn22(p.team, p.z);
  // In Fifteens a back who gets nowhere in the own half has it kicked long before that.
  const ground = !deep && lawsOf(state).full && p.shirt >= 9 && p.z * d < 0 && state.phaseCount > shapes.patience;
  if (time > minds.caughtIn * 1.4 && !ground || time < 0.35 || PITCH.halfLength - p.z * d < minds.noKick) return;
  if (!ready(state) || roll(rng) >= (deep ? minds.kicksDeep : ground ? shapes.kicksGround : minds.chips)) return;
  // Long ones go towards the nearer touchline, to come down in the field.
  if (deep || ground) startKick(state, 'punt', Math.sign(p.x || 1) * (0.2 + 0.4 * roll(rng)) * (Math.abs(p.x) > 22 ? 0.2 : 1), 0.7 + 0.3 * roll(rng));
  else startKick(state, 'chip', (roll(rng) - 0.5) * 0.8, 0.05 + 0.15 * roll(rng));
}

/** What a side makes of its penalty. Late in the match the score decides, before that how near the posts and the line are. */
export function choiceOf(state: MatchState, team: Team): Choice {
  const ahead = state.score[team] - state.score[other(team)], posts = canChoose(state, team, 'posts'), left = PITCH.halfLength - state.penalty!.z * dir(team), last = state.half === 2 && state.clock < penalties.late;
  // With a lead and no time left they only have to put it out.
  if (last && state.lastPlay && ahead > 0) return 'tap';
  if (last && ahead <= 0) return posts && ahead >= -rules.penaltyPoints ? 'posts' : 'touch';
  if (posts && toPosts(state) <= penalties.reach && chance(state, 'kick') < penalties.likes) return 'posts';
  return left <= penalties.tapsFrom && chance(state, 'kick') < penalties.taps ? 'tap' : 'touch';
}
