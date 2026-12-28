/** Plays matches through the director, as the phone does. */
import { Animator } from '../../../src/anim/animator';
import { BONE } from '../../../src/anim/skeleton';
import { bootsOf } from '../../../pipeline/moves/body';
import { Judged, judgeMatch, SETUP, type Kit, type Verdict } from '../../../src/dev/judge';
import { createDirector } from '../../../src/game/director';
import { hypot } from '../../../src/core/math';
import { STEP } from '../../../src/sim/match';
import type { MatchSetup, Side } from '../../../src/sim/types';
import { falls } from './fall';
import { shapes } from './pair';
import { clips, moves, players } from './run';
import { match as openPlay } from '../sim/drive';

const o = new Float64Array(7);
export const kit: Kit = { clips, moves, players, falls, shapes, boots: bootsOf(players) };
export const judge = (seed: number, setup: Partial<MatchSetup> = {}): Verdict => judgeMatch(kit, { ...SETUP, ...setup, seed });

/** How a runner carries the ball with one defender so far away, ahead or to one side, and everybody else out of sight. */
export function carryWith({ defenderAt, side }: { defenderAt: number; side?: Side }): string {
  const x = side ? (side === 'L' ? -defenderAt : defenderAt) : 0, m = openPlay({ carrier: [0, 0], foes: [[x, side ? 0 : -defenderAt]] }), { state } = m, animator = new Animator(clips, moves, players, 14, 1), director = createDirector(animator);
  let how = 'none'; const { carry } = animator; animator.carry = (agent, to, from) => { if (agent === state.ball.holder) how = to; carry.call(animator, agent, to, from); };
  const before = { x: Float64Array.from(state.players, p => p.x), z: Float64Array.from(state.players, p => p.z), facing: Float64Array.from(state.players, p => p.facing), ball: Float64Array.of(state.ball.x, state.ball.y, state.ball.z) };
  // Everybody keeps their distance: the whole picture runs up the pitch.
  for (let t = 0; t < 1.5; t += STEP) { state.time += STEP; for (const p of state.players) { p.z -= 6 * STEP; p.vz = -6; } state.ball.z -= 6 * STEP; director.update(m, before, 1, STEP, []); }
  return how;
}
/** What every player does in the first half minute, at sixty pictures a second or with three of them missing now and then. How somebody lands, and so gets up, is up to the physics. */
export function movesPlayed({ stalls }: { stalls: boolean }): string[] {
  const j = new Judged(kit, { ...SETUP, seed: 3 }), { state } = j.session.match;
  for (let n = 0; state.time < 30; n++) j.session.frame(stalls && n % 25 === 0 ? 4 * STEP : STEP);
  return state.players.map(p => `${p.id}: ${j.log.filter(l => l.player === p.id && l.at < 29.5).map(l => l.move.replace(/^getUp.*/, 'getUp')).join(' ')}`);
}
/** How far anybody is drawn from where the rules put them, right after everybody was moved to a set piece. */
export function placesOf(): { farthest: number } {
  const j = new Judged(kit, { ...SETUP, seed: 4 }), { state } = j.session.match; let farthest = 0, since = 9;
  while (state.time < 60) {
    j.frame(); since = j.cut ? 0 : since + 1; if (since > 20) continue;
    for (const p of state.players) { j.animator.bone(p.id, BONE.pelvis, o); farthest = Math.max(farthest, hypot(o[0] - p.x, o[2] - p.z)); }
  }
  return { farthest };
}
/** The level at which somebody far from the ball, and somebody next to it, is worked out when the picture draws everybody at this one. */
export function levelsFor(drawn: 0 | 1 | 2): { far: number; near: number } {
  const m = openPlay({ carrier: [0, 0], foes: [[0, -3], [30, 30]] }), { state } = m, director = createDirector(new Animator(clips, moves, players, 14, 1)), { ball } = state;
  const before = { x: Float64Array.from(state.players, p => p.x), z: Float64Array.from(state.players, p => p.z), facing: Float64Array.from(state.players, p => p.facing), ball: Float64Array.of(ball.x, ball.y, ball.z) };
  director.drawn.fill(drawn); for (let n = 0; n < 3; n++) { state.time += STEP; director.update(m, before, 1, STEP, []); }
  const away = (i: number): number => hypot(state.players[i].x - ball.x, state.players[i].z - ball.z), ids = state.players.map(p => p.id).sort((a, b) => away(a) - away(b));
  if (!(away(ids[0]) < 5 && away(ids[13]) > 20)) throw new Error('nobody is near the ball or nobody is far from it');
  return { near: director.agents[ids[0]].level, far: director.agents[ids[13]].level };
}
