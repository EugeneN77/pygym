import { expect, test } from 'vitest';
import type { Carry } from '../../src/anim/animator';
import type { HitId } from '../../src/core/hits';
import { goingDown } from './helpers/awake';
import { gridOf, HIT_IDS } from './helpers/pair';

/** How the ball is carried, with the builds of carrier and tackler. */
const CASTS: Record<string, [Carry, number, number]> = { 'ball in both hands': ['both', 3, 3], 'ball under one arm': ['right', 4, 0], 'no ball': ['none', 2, 4] };

test.each(gridOf(HIT_IDS, Object.keys(CASTS)) as [HitId, string][])('after %s, with %s, both go down like people who are awake', (id, cast) => {
  const [carry, carrier, tackler] = CASTS[cast];
  for (const speed of [3, 6, 9]) goingDown(id, speed, { carry, carrier, tackler }).forEach((d, i) => {
    const told = `${i ? 'tackler' : 'carrier'} at ${speed} m/s: ${JSON.stringify(d)}`;
    // The neck holds the head up, whichever way they land and for as long as they lie there. At most it brushes the turf on the way down.
    expect(d.skullDown, told).toBeLessThan(0.25); expect(d.skullLying, told).toBeGreaterThan(0.03); expect(d.droops, told).toBeLessThan(0.03);
    // The ball stays at the chest, and no hand is left up in the air.
    expect(d.ball, told).toBeLessThan(0.48); expect(d.handUp, told).toBeLessThan(0.22);
    // They breathe hard and look about, and do not wriggle.
    expect(d.headStirs, told).toBeGreaterThan(0.004); expect(d.headStirs, told).toBeLessThan(0.08); expect(d.chestStirs, told).toBeGreaterThan(0.002);
    expect(d.frozen, told).toBeLessThan(0.1);
  });
});

test('legs come down with the body and do not fly up behind it', { timeout: 30_000 }, () => {
  const all = (gridOf(HIT_IDS, Object.values(CASTS), [3, 6]) as [HitId, [Carry, number, number], number][]).flatMap(([id, [carry, carrier, tackler], speed]) => goingDown(id, speed, { carry, carrier, tackler }).map((d, i) => ({ up: d.feetUp, who: `${id} ${speed} ${carry} ${i ? 'tackler' : 'carrier'}` })));
  const worst = all.reduce((a, b) => (b.up > a.up ? b : a));
  expect(all.reduce((sum, d) => sum + d.up, 0) / all.length).toBeLessThan(0.02); expect(worst.up, worst.who).toBeLessThan(0.5);
});

test.each(HIT_IDS)('after %s nobody lies there with a leg in the air', id => {
  const all = (gridOf(Object.values(CASTS), [2, 5, 9]) as [[Carry, number, number], number][]).flatMap(([[carry, carrier, tackler], speed]) =>
    goingDown(id, speed, { carry, carrier, tackler }).map((d, i) => ({ hangs: d.hangs, who: `${speed} m/s, builds ${carrier} and ${tackler}, ${i ? 'tackler' : 'carrier'}` })));
  expect(all.filter(d => d.hangs > 0.26).map(d => `${d.who}: ${d.hangs.toFixed(2)} m`)).toEqual([]);
});

test.each(gridOf(HIT_IDS, ['both', 'none']) as [HitId, Carry][])('after %s, with %s hands on the ball, both are awake without physics too', (id, carry) => {
  goingDown(id, 6, { carry, physics: null }).forEach((d, i) => {
    const told = `${i ? 'tackler' : 'carrier'}: ${JSON.stringify(d)}`;
    expect(d.skullDown, told).toBeLessThan(0.05); expect(d.skullLying, told).toBeGreaterThan(0.03); expect(d.droops, told).toBeLessThan(0.05); expect(d.handUp, told).toBeLessThan(0.22);
    expect(d.headStirs, told).toBeGreaterThan(0.004); expect(d.headStirs, told).toBeLessThan(0.08); expect(d.chestStirs, told).toBeGreaterThan(0.002);
    expect(d.frozen, told).toBeLessThan(0.1);
  });
});
