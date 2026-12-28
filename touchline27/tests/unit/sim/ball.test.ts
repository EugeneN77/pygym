import { expect, test } from 'vitest';
import { bounce, gapToHolder, hopsOf, kicked, pickedUpBy, rolling, running } from './drive';

test('flight is free fall and lands where it was aimed', () => { const f = kicked(30, 12); expect(f.gravity).toBeCloseTo(-9.81, 2); expect(Math.hypot(f.landing.x - f.aim.x, f.landing.z - f.aim.z)).toBeLessThan(0.05); });
test('it goes as high as asked and lands when it says', () => { const f = kicked(30, 12); expect(f.highest).toBeCloseTo(12, 1); expect(f.landing.after).toBeCloseTo(f.seconds, 1.5); });
test('the first bounce keeps 42% up and 51% forwards', () => { const b = bounce(kicked(30, 12)); expect(b.up).toBeCloseTo(0.42, 2); expect(b.forward).toBeCloseTo(0.51, 2); });
test('an oval ball hops to either side after that, the same way for the same seed', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1), hops = seeds.map(hopsOf);
  expect(hops).toEqual(seeds.map(hopsOf)); expect(hops.some(h => h > 0.05)).toBe(true); expect(hops.some(h => h < -0.05)).toBe(true);
});
test('a loose ball comes to rest and can always be picked up', () => {
  const b = rolling(8); expect(b.stopsAfter).toBeLessThan(6); expect(b.height).toBeCloseTo(0.095, 2);
  expect(pickedUpBy({ away: 0.5 })).toBe(true); expect(pickedUpBy({ away: 3 })).toBe(false); expect(pickedUpBy({ away: 0.5, mode: 'down' })).toBe(false); expect(pickedUpBy({ away: 0.5, onside: false })).toBe(false);
});
test('a ball over their heads cannot be picked up', () => expect(pickedUpBy({ away: 0.5, height: 4 })).toBe(false));
test('a carried ball goes where its carrier goes', () => expect(gapToHolder(running(3))).toBeLessThan(0.6));
