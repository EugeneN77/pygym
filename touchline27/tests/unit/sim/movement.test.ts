import { expect, test } from 'vitest';
import { topSpeed } from '../../../src/sim/movement';
import { closestInPlace, closestPair, crowded, evadesIn, facingAfter, longestStride, offThePitch, reversed, risesUnder, runningTo, settledSpeed, shoved, speedAfterTurn, stoppingDistance, timeTo } from './drive';

test('pace 99 tops out near 9.6 m/s', () => { expect(topSpeed(99)).toBeCloseTo(9.6, 1); expect(topSpeed(82)).toBeCloseTo(9.03, 2); });
test('nobody reaches top speed at once or stops dead', () => { expect(timeTo(0.95, 90)).toBeGreaterThan(1.8); expect(timeTo(0.95, 90)).toBeLessThan(3.5); expect(stoppingDistance(9)).toBeGreaterThan(4); });
test('a sharp cut above 5 m/s costs speed, a gentle curve does not', () => { expect(speedAfterTurn(8, 80)).toBeLessThan(6.4); expect(speedAfterTurn(8, 15)).toBeGreaterThan(7.6); });
test('a sharp cut is told once, with its side', () => {
  expect(evadesIn(8, 80)).toEqual([{ type: 'evade', player: 1, how: 'cut', side: 'R' }]); expect(evadesIn(8, -80)).toMatchObject([{ side: 'L' }]);
  expect(evadesIn(8, 30)).toEqual([]); expect(evadesIn(3, 80)).toEqual([]);
});
test('turning right round ends in a run the other way, without a jump', () => { const r = reversed(8, 3); expect(r.vz).toBeGreaterThan(6); expect(r.mostChange).toBeLessThan(1); });
test('bodies never share the same ground', () => { expect(closestPair(crowded(14, 5))).toBeGreaterThan(0.55); expect(longestStride(14, 5)).toBeLessThan(0.3); });
test('half the stick is half the speed', () => expect(settledSpeed({ y: 0.5 }) / settledSpeed({ y: 1 })).toBeCloseTo(0.5, 1));
test('a stick that is hardly pushed moves nobody. The dead zone of the thumb itself is in input.test.ts', () => expect(settledSpeed({ y: 0.015 })).toBeLessThan(0.01));
test('somebody slow faces what they look at, somebody fast the way they run', () => { expect(facingAfter({ speed: 1.5, look: 1 })).toBeCloseTo(1, 1); expect(facingAfter({ speed: 7, look: 1 })).toBeCloseTo(0, 1); });
test('whoever runs to a place stops there', () => { const r = runningTo(12); expect(r.past).toBeLessThan(0.35); expect(r.off).toBeLessThan(0.15); expect(r.seconds).toBeLessThan(3.2); });
test('whoever runs off the pitch stops before the boards', () => expect(offThePitch()).toBeWithin(1.5, 3));
test('nobody is shoved to more than top speed', () => expect(shoved()).toBeLessThan(10));
test('whoever gets up makes room for somebody who has to stay, and both do for each other', () => {
  const bound = risesUnder('bound'), free = risesUnder('free'); expect(bound.apart).toBeGreaterThan(0.6); expect(bound.moved).toBe(0); expect(bound.fastest).toBeLessThan(1.3); expect(free.apart).toBeGreaterThan(0.6); expect(free.moved).toBeGreaterThan(0.1);
});
test('nobody is put into somebody else before a restart', { timeout: 30_000 }, () => expect(closestInPlace(20)).toBeGreaterThan(1));
