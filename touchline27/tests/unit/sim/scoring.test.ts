import { expect, test } from 'vitest';
import { timing } from '../../../src/config/timing';
import { isGood, meterOf } from '../../../src/sim/scoring';
import { moves } from '../helpers/run';
import { afterTry, carrierRunsBackOverOwnLine, carryIntoTouch, conversion, converted, crossesInside, goodKick, grounding, heightAtPosts, interceptedOnLine, kickedOver, nearTheEnd, opponentsConvert, phasesAfterLateTry, play, runOver, SEEDS, tackledShort, waiting } from './drive';

test('the meter is the spec\'s', () => {
  const m = meterOf(20, 90, 0.5);
  expect(m.spread).toBeCloseTo(6.984, 2); expect(m.speed).toBeCloseTo(2.05, 3);
  expect(m.error).toBeCloseTo(6.984 * Math.cos(1.025), 2); expect(m.green).toBeCloseTo(0.389, 2);
});
test('good is within 2.72 m and above 3.1 m', () => { expect(isGood(2.71)).toBe(true); expect(isGood(-2.73)).toBe(false); expect(heightAtPosts(goodKick())).toBeGreaterThan(3.1); });
test('the flight the player sees agrees with the result', () => { const all = SEEDS.map(conversion); for (const c of all) expect(crossesInside(c)).toBe(c.good); expect(new Set(all.map(c => c.good)).size).toBe(2); });
test('crossing the line scores five by itself, the conversion two', () => { expect(runOver().state.score).toEqual([5, 0]); expect(converted().state.score).toEqual([7, 0]); });
test('the ball touches the ground when the dive has it so, and the scorer stays inside', () => {
  expect(moves.get('diveScore').marks.ground).toBeCloseTo(timing.dive, 2); expect(moves.get('touchDown').marks.ground).toBeCloseTo(timing.touchDown, 2);
  const g = grounding(9); expect(g.how).toBe('dive'); expect(g.after).toBeCloseTo(timing.dive, 1); expect(g.off).toBeLessThan(0.6); expect(g.furthest).toBeLessThan(57); expect(g.largest).toBeLessThan(0.2);
  expect(grounding(2).how).toBe('touchDown');
});
test('the shot is in line with the grounding, 25 m from the goal line', () => { const { fromX, fromZ } = afterTry({ x: 21 }).state.kick!; expect(fromX).toBeCloseTo(21, 1); expect(fromZ).toBeCloseTo(-25, 1); });
test('thirty seconds, then the chance is gone', () => { const m = waiting(30.1); expect(m.state.score).toEqual([5, 0]); expect(m.state.phase).toBe('restart'); expect(waiting(29).state.phase).toBe('conversion'); });
test('the scoring team kicks off', () => expect(converted().state.restart).toMatchObject({ kind: 'kickOff', team: 0, z: 0 }));
test('opponents take theirs without being asked', () => { const m = opponentsConvert(); expect(m.state.phase).toBe('restart'); expect(m.state.score[1]).toBeGreaterThanOrEqual(5); expect(m.state.restart!.team).toBe(1); });
test('a kick ahead picked up behind the line is a try', () => expect(kickedOver().state.score).toEqual([5, 0]));
test.each(['pass', 'kick', 'tackle', 'ruck'] as const)('time runs out during a %s: play goes on to the next stoppage', what => {
  const m = nearTheEnd(what); play(m, 0.5); expect(m.state.lastPlay).toBe(true); expect(m.state.phase).not.toBe('halfTime');
  carryIntoTouch(m); play(m, 0.1); expect(m.state.phase).toBe('halfTime');
});
test('a try after time still earns its conversion, then the half ends', () => expect(phasesAfterLateTry()).toEqual(['try', 'conversion', 'halfTime']));
test('grounded 0.5 m short while driving forwards scores, 0.7 m short does not', () => { expect(tackledShort(0.5)).toBe(5); expect(tackledShort(0.7)).toBe(0); });
test('a try in the defence\'s own in-goal is impossible', () => expect(carrierRunsBackOverOwnLine().state.score).toEqual([0, 0]));
test('an interception on the line counts for the side that made it', () => expect(interceptedOnLine().state.attacking).toBe(1));
