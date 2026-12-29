import { expect, test } from 'vitest';
import { timing } from '../../../src/config/timing';
import { rules } from '../../../src/config/rules';
import { lengthOf, SHOTS, tmo } from '../../../src/config/tmo';
import { createMatch, IDLE, STEP } from '../../../src/sim/match';
import { showing } from '../../../src/sim/review';
import { isGood, meterOf, scoreTry } from '../../../src/sim/scoring';
import { moves } from '../helpers/run';
import { aftermath, afterTry, breakaway, carrierRunsBackOverOwnLine, carryIntoTouch, conversion, converted, crossesInside, goodKick, grounding, heightAtPosts, interceptedOnLine, kickedOver, match, nearTheEnd, opponentsConvert, phasesAfterLateTry, play, playUntil, runOver, SEEDS, SETUP, tackledShort, waiting } from './drive';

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

const WHOLE = rules.tryPause + lengthOf('try');
test('a try is shown again once they have been glad, from three seconds before the ball is down, and then comes the conversion', () => {
  const m = runOver(), { state } = m; state.placed = -99; const { at } = state.scored!, a = aftermath(m); expect(at - state.time + a.lasts).toBeWithin(0, 1.2);
  expect(a.from).toBeCloseTo(rules.tryPause, 1); expect(a.first).toBeCloseTo(SHOTS.try[0].from, 1); expect(a.last).toBeCloseTo(SHOTS.try[1].to, 1); expect(a.lasts).toBeCloseTo(WHOLE, 1); expect(a.clock).toBe(0); expect(a.conversions).toBe(1); expect(state).toMatchObject({ phase: 'conversion', score: [5, 0] }); expect(showing(state)).toBeNull();
  expect(SHOTS.try[0].from).toBeWithin(-3.5, -2.5); expect(lengthOf('try')).toBeWithin(7, 10);
});
test('the moment it is about is that at which the ball is down', () => { for (const short of [1, 2.5]) { const m = breakaway({ short }), { state } = m; playUntil(m, s => s.phase === 'try', 3); const { at } = state.scored!; playUntil(m, s => s.ball.state === 'dead', 2); expect(state.time).toBeCloseTo(at, 1); } });
test('whoever is closest of the others is in it too', () => { const m = match({ carrier: [0, -49.5], foes: [[6, -50], [-3, -51], [9, -40]] }), { state } = m; scoreTry(state, state.players[0]); expect(state.scored!.by).toBe(8); expect(state.players[8].team).toBe(1); });
test.each([[2.4, -2.4], [1.2, -1.2], [9, SHOTS.try[0].from]])('what was before everybody was put in place %f s earlier is not shown', (before, first) => {
  const m = runOver(), { state } = m; state.placed = state.scored!.at - before; const a = aftermath(m); expect(a.first).toBeGreaterThanOrEqual(-before - 1e-6); expect(a.first).toBeCloseTo(first, 1); expect(a.last).toBeCloseTo(SHOTS.try[1].to, 1);
});
test('Skip ends it, but not for a thumb that is still at work, and twice is once', () => {
  const m = runOver(); m.state.placed = -99; const seen = new Set<string>(), a = aftermath(m, (_, shown) => { const { main, ...others } = m.buttons(); expect(Object.values(others).every(b => b === null)).toBe(true); seen.add(`${shown < 0 ? 'glad' : shown < tmo.settles - 0.02 ? 'early' : 'later'} ${main ? `${main.id} ${main.enabled}` : 'none'}`); return { main: Math.floor(shown / STEP) % 2 === 1 }; });
  expect([...seen]).toEqual(expect.arrayContaining(['glad none', 'early skipReview false', 'later skipReview true'])); expect(a.to - a.from).toBeCloseTo(tmo.settles, 1); expect(a.conversions).toBe(1); play(m, 0.4, { main: true }); expect(m.state).toMatchObject({ phase: 'conversion', kick: null });
});
test('every try of whole matches is shown again, but for those that the TMO has just looked at, and never from before everybody was put in place', { timeout: 60_000 }, () => {
  let shown = 0, late = 0;
  for (const format of ['sevens', 'fifteens'] as const) for (let seed = 1; seed <= 4; seed++) {
    const m = createMatch({ ...SETUP, seed, format, minutes: 4, autoplay: true }), { state } = m;
    while (state.phase !== 'fullTime') {
      if (state.phase !== 'try') { m.step(IDLE); continue; }
      const wasGiven = !!state.scored!.given, first = SHOTS.try[0].from, early = state.scored!.at + first < state.placed, a = aftermath(m); if (wasGiven) { expect(a.from).toBe(-1); expect(a.lasts).toBeCloseTo(rules.tryPause + tmo.joy, 1); continue; }
      shown++; if (early) late++; expect(a.from, `${format} ${seed}`).toBeCloseTo(rules.tryPause, 1); if (!early) expect(a.first).toBeCloseTo(first, 1); else expect(a.first).toBeGreaterThan(first); expect(a.conversions).toBe(1);
    }
  }
  expect(shown).toBeGreaterThan(8); expect(late).toBeLessThan(shown / 4);
});
