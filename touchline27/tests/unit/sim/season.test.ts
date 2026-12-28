/** Whole matches. */
import { expect, test } from 'vitest';
import { checkInvariants } from '../../../src/dev/season';
import { ballDeadInGoal, ballOnTheLine, bot, digestOf, eventsOf, everyoneDownNearBall, leadTimes, masher, moments, phaseChangesWithin, stepCost, wholeMatch } from './drive';

test('forty matches keep every invariant', { timeout: 60_000 }, () => { for (let seed = 1; seed <= 40; seed++) checkInvariants(...wholeMatch(seed, seed % 2 ? bot : masher)); });
test('a ball nobody can reach never stops the match', () => { for (const make of [ballDeadInGoal, everyoneDownNearBall, ballOnTheLine]) expect(phaseChangesWithin(make(), 12), make.name).toBe(true); });
test('every event that needs an animation is announced before its moment', () => { for (const { type, lead } of leadTimes(eventsOf(9))) expect(lead, type).toBeGreaterThan(0.1); });
test('what is announced happens when it was said to, unless something comes in between', () => { for (const [type, { kept, off }] of Object.entries(moments(eventsOf(9)))) { expect(kept, type).toBeGreaterThan(0); expect(off, type).toBeLessThan(0.05); } });
test('ten seeds give ten different matches', () => expect(new Set(Array.from({ length: 10 }, (_, i) => digestOf(i + 1))).size).toBe(10));
test('the same seed gives the same match', () => expect(digestOf(3)).toBe(digestOf(3)));
test('a step is cheap', () => expect(stepCost()).toBeLessThan(0.15)); // ms
