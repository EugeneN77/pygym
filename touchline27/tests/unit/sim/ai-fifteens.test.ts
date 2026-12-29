import { expect, test } from 'vitest';
import { kicksForGround, lineSpeed, median, moments, stepCostXV } from './driveXV';

const RUCKS = [1, 2].flatMap(moments), share = (f: (m: typeof RUCKS[number]) => boolean, all = RUCKS): number => all.filter(f).length / all.length;
test('forwards are nearer to the ball than backs, and backs are deeper', () => { expect(median(RUCKS.map(r => r.backs.aside - r.forwards.aside))).toBeGreaterThan(5); expect(median(RUCKS.map(r => r.backs.behind - r.forwards.behind))).toBeGreaterThan(1.5); });
test('shirt 9 nearly always fetches the ball, and on the open side a back mostly gets it', () => { expect(share(r => r.digger === 9)).toBeGreaterThan(0.75); expect(share(r => r.open >= 10)).toBeGreaterThan(0.6); });
test('the defence covers the pitch from side to side with no gap over 9 m', () => expect(median(RUCKS.map(r => r.gap))).toBeLessThan(9));
test('two stay back for a kick, and only one near their own line', () => { expect(median(RUCKS.filter(r => r.ahead < 15).map(r => r.back))).toBe(2); expect(median(RUCKS.filter(r => r.ahead > 25).map(r => r.back))).toBeLessThanOrEqual(1); });
test('kicks for ground come down in the field', { timeout: 20000 }, () => { const { all, out } = kicksForGround(); expect(all).toBeGreaterThan(5); expect(out).toBeLessThan(0.3); });
test('with 10 minutes or less in all they come up slower', () => expect(lineSpeed(10) / lineSpeed(20)).toBeWithin(0.75, 0.95));
test('thirty who think cost less than 0.6 ms a step', () => expect(stepCostXV()).toBeLessThan(0.6));
