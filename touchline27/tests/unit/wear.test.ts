import { expect, test, vi } from 'vitest';
import { BONES } from '../../src/anim/skeleton';
import { createWear } from '../../src/render/wear';
import { createMatch, IDLE } from '../../src/sim/match';
import { SETUP } from './sim/drive';
import { createTurfWear } from '../../src/world/turfWear';
import { afterRuck, isRising, wearAfterDive, wearAfterLying, wearOver } from './helpers/wear';

vi.setConfig({ testTimeout: 90_000 });

test('dirt lands where the body touched the ground', () => {
  expect(wearAfterDive()).toMatchObject({ front: expect.closeTo(0.12, 1), back: 0 }); expect(wearAfterDive().front).toBeGreaterThan(0.08);
  expect(wearAfterLying(-0.9)).toMatchObject({ back: expect.closeTo(0.12, 2), front: 0, knees: 0 });
  const side = wearAfterLying(0.1); expect(side.front).toBeGreaterThan(side.back); expect(side.back).toBeGreaterThan(0.03); expect(side.front + side.back).toBeCloseTo(0.12, 2);
});
test('whoever rolls over gets the other side dirty as well, but none of it twice', () => { const once = wearAfterLying(0.9, -0.9), often = wearAfterLying(0.9, -0.9, 0.9, -0.9, 0); expect(once.front).toBeCloseTo(0.12, 2); expect(once.back).toBeCloseTo(0.12, 2); expect(often.front).toBe(once.front); expect(often.back).toBe(once.back); });
test('rain muddies twice as fast', () => expect(wearAfterDive('rain').front / wearAfterDive('clear').front).toBeCloseTo(2, 0));
test('however often somebody falls, there is a limit', () => { const { front } = wearAfterDive('rain', 12); expect(front).toBeGreaterThan(0.7); expect(front).toBeLessThanOrEqual(1); });

test('over a match dirt and sweat only ever build up, and stay under 1', () => {
  // A match with fourteen rucks, which is where the turf wears.
  const { rows, turf } = wearOver({ seed: 2 }); expect(rows.length).toBeGreaterThan(60); expect(isRising(rows)).toBe(true);
  const end = rows.at(-1)!, sweat = Array.from({ length: 14 }, (_, i) => end[i * 4 + 3]), dirty = Array.from({ length: 14 }, (_, i) => Math.max(end[i * 4], end[i * 4 + 1]));
  expect(Math.min(...sweat)).toBeGreaterThan(0.4); expect(dirty.filter(d => d > 0.1).length).toBeGreaterThan(5); expect(turf.share).toBeGreaterThan(0.001);
});

test('whoever comes on is clean, and nobody else gets any cleaner', () => {
  const m = createMatch(SETUP), wear = createWear(14, { wet: 0, turf: createTurfWear() }); wear.amounts.fill(0.5); const { version } = wear; m.swap(3, 7); m.step(IDLE); wear.update(m, { pose: new Float32Array(14 * BONES.length * 12), jointWorld(_, __, out) { out[1] = 2; } }, m.events, 1 / 60);
  expect([...wear.amounts.slice(12, 16)].every(a => a < 0.01)).toBe(true); expect(wear.amounts[11]).toBeGreaterThan(0.49); expect(wear.amounts[16]).toBeGreaterThan(0.49); expect(wear.version).toBeGreaterThan(version);
});
test('a ruck marks the turf for the rest of the match', () => { const t = afterRuck(); expect(t.now).toBeGreaterThan(0.15); expect(t.later).toBe(t.now); expect(t.elsewhere).toBe(0); });
test('marks lie where they were made, up to the edge of the grass, and can be cleared for the next match', () => {
  const turf = createTurfWear(); turf.scuff(-34, 57, 1); expect(turf.at(-34, 57)).toBeGreaterThan(0.6); expect(turf.at(34, 57)).toBe(0); expect(turf.at(-34, -57)).toBe(0); turf.scuff(500, -500, 1); const { version } = turf; turf.clear(); expect(turf.at(-34, 57)).toBe(0); expect(turf.version).toBeGreaterThan(version);
});
