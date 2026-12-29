/** Whole matches. */
import { expect, test } from 'vitest';
import { checkInvariants } from '../../../src/dev/season';
import { afterTheEnd, ballDeadInGoal, ballOnTheLine, bot, digestOf, eventsOf, everyoneDownNearBall, leadTimes, masher, moments, phaseChangesWithin, stepCost, wholeMatch } from './drive';

test('forty matches keep every invariant', { timeout: 60_000 }, () => { for (let seed = 1; seed <= 40; seed++) checkInvariants(...wholeMatch(seed, seed % 2 ? bot : masher)); });
test('a ball nobody can reach never stops the match', () => { for (const make of [ballDeadInGoal, everyoneDownNearBall, ballOnTheLine]) expect(phaseChangesWithin(make(), 12), make.name).toBe(true); });
test.each([3, 4, 9, 10, 26])('every event that needs an animation is announced before its moment, seed %i', seed => {
  // A hand goes out for a pass when the button goes down, however late that is.
  for (const { type, lead } of leadTimes(eventsOf(seed))) if (type === 'intercept') expect(lead).toBeGreaterThanOrEqual(0); else expect(lead, type).toBeGreaterThan(0.1);
});
test('what is announced happens when it was said to, unless something comes in between', { timeout: 20_000 }, () => {
  const all: Record<string, number> = {};
  for (const seed of [3, 4, 9, 10, 26]) for (const [type, { kept, off }] of Object.entries(moments(eventsOf(seed)))) { all[type] = (all[type] ?? 0) + kept; expect(off, `${type}, seed ${seed}`).toBeLessThan(0.051); }
  for (const type of ['catch', 'dig', 'gather', 'pass', 'windUp']) expect(all[type], type).toBeGreaterThan(5);
});
test('after the last whistle people run out and the ball comes down', { timeout: 20_000 }, () => { for (const seed of [3, 4, 5, 8]) { const e = afterTheEnd(seed); expect(e, `seed ${seed}`).toMatchObject({ score: true, phase: 'fullTime' }); expect(e.ball).toBeLessThan(0.3); expect(e.fastest).toBeLessThan(0.05); expect(e.jump).toBeLessThan(0.3); } });
test('ten seeds give ten different matches', () => expect(new Set(Array.from({ length: 10 }, (_, i) => digestOf(i + 1))).size).toBe(10));
test('the same seed gives the same match', () => expect(digestOf(3)).toBe(digestOf(3)));
test('a step is cheap', () => { const { ms, open } = stepCost(); expect(open).toBeGreaterThan(0.2); expect(ms).toBeLessThan(0.15); });
