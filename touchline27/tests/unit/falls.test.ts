import { expect, test, vi } from 'vitest';
import { Falls, loadFalls } from '../../src/anim/falls';
import { interrupted, falling, falls, fallingAt, fallingWithout, frameCost, Heap, kitGap, layingBack, poseGap, rising, standing, standsAgain } from './helpers/fall';
import { gridOf, HIT_IDS } from './helpers/pair';
import { players } from './helpers/run';
import type { HitId } from '../../src/core/hits';

/** Degrees per frame. Limbs that meet the turf are thrown about faster than anyone could move them. */
const JUMP_LIMIT = 42;

test.each<[HitId, number]>(gridOf(HIT_IDS, [2, 6, 9]))('%s at %s m/s settles like a body, not a doll', (id, speed) => {
  const f = falling(id, speed), told = JSON.stringify({ ...f, pose: 0, kit: 0 });
  expect(f.physics).toEqual([true, true]);
  expect(f.settledAfter, told).toBeLessThan(1.2);
  expect(f.fastestPart, told).toBeLessThan(speed + 6);
  expect(f.deepestBone, told).toBeGreaterThan(-0.035);
  expect(f.deepestHand, told).toBeGreaterThan(-0.03);
  expect(f.overlapAtRest, told).toBeLessThan(0.04);
  expect(f.worstJointExcess, told).toBeLessThan(12);
  expect(f.restToTarget, told).toBeLessThan(0.5);
  expect(f.largestJump, told).toBeLessThan(JUMP_LIMIT);
  expect(f.standingAfter, told).toBeLessThan(3);
});
test.each(gridOf(HIT_IDS, [true, false]) as [HitId, boolean][])('after %s, with physics: %s, both push themselves up off the turf without floating', (id, physics) => {
  for (const speed of [3, 7]) {
    const r = rising(id, speed, physics ? undefined : null), told = `${speed} m/s: ${JSON.stringify(r)}`;
    expect(r.floats, told).toBeLessThan(0.04); expect(r.sinks, told).toBeLessThan(0.065);
  }
});
test('a braced fall differs from a limp one', () =>
  expect(poseGap(falling('hitFrontWaist', 5, { fallStiffness: 0 }), falling('hitFrontWaist', 5, { fallStiffness: 1 }))).toBeGreaterThan(0.15));
test('the seventh fall is animated instead', () => {
  const heap = new Heap(14, 7), started = heap.start();
  expect(started.filter(Boolean)).toHaveLength(6); expect(started[6]).toBe(false);
  expect(standsAgain(heap, 6)).toBeLessThan(3);
});
test.each(['explodes', 'never settles', 'loses its numbers'] as const)('a fall that %s ends in the animated one', how => {
  const f = falling('hitFrontWaist', 6, { sabotage: how }), told = JSON.stringify({ ...f, pose: 0, kit: 0 });
  expect(f.largestJump, told).toBeLessThan(JUMP_LIMIT * 2); expect(f.standingAfter, told).toBeLessThan(3);
});
// The first stands behind the tackler, the others come walking from the side.
test.each([[1.5, 0], [1.3, 2], [0.9, 3]])('nobody falls through a player on their feet %s m ahead who walks at %s m/s, or is kicked away', (ahead, pace) => {
  const f = fallingAt(ahead, pace);
  expect(f.nearest).toBeGreaterThan(0.06); expect(f.fastest).toBeLessThan(11); expect(f.rests).toBe(true);
});
test.each(gridOf(HIT_IDS, [true, false]) as [HitId, boolean][])('after %s, with physics: %s, the ball is laid back from wherever the fall left the body', (id, physics) => {
  for (const [speed, carrier] of [[2, 2], [6, 4], [9, 0]]) {
    const b = layingBack(id, speed, { carrier, ...(physics ? {} : { physics: null }) }), told = `${speed} m/s, build ${carrier}: ${JSON.stringify(b)}`;
    // On the own team's side and on the turf. The body stays down until it is told to get up, and does not snap round.
    expect(b.behind, told).toBeGreaterThan(0.45); expect(b.high, told).toBeLessThan(0.15);
    expect(b.hips, told).toBeLessThan(0.6); expect(b.spin, told).toBeLessThan(720); expect(b.jump, told).toBeLessThan(JUMP_LIMIT);
    expect(b.stands, told).toBeLessThan(1.6);
  }
});
test('without physics everything still works', () => {
  const f = fallingWithout('hitLeftLegs', 6);
  expect(f.physics).toEqual([false, false]); expect(f.standingAfter).toBeLessThan(3);
});
test('shirt and shorts react to a tackle and stay outside the body', () => {
  const f = falling('hitFrontWaist', 5);
  expect(kitGap(f, standing())).toBeGreaterThan(8); // degrees, average over the 8 kit bones
  expect(f.kitDepth).toBeLessThan(0.01);
});
// Milliseconds on the build machine. Whatever else it is doing only ever adds to them, so the best of three counts.
test('14 players with 6 falls fit the budget', () => expect(Math.min(frameCost(14, 6), frameCost(14, 6), frameCost(14, 6))).toBeLessThan(2.5));
test.each([...HIT_IDS.map(id => [id, 0] as const), ['hitBehindChest', 0.2]] as const)('after %s, getting up can be cut short twice in a row after %s s', (id, wait) => {
  const { jump, jumpAt } = interrupted(id, wait);
  expect(jump, jumpAt).toBeLessThan(36);
});
test('warming up leaves no trace: nobody has a place, and a fall ends exactly as without it', () => {
  falls.reset(); const cold = falling('hitFrontWaist', 5); falls.warm();
  expect(falls.busy).toBe(false); for (let agent = 0; agent < 30; agent++) expect(falls.state(agent)).toBeNull();
  expect(falling('hitFrontWaist', 5)).toEqual(cold);
});
test('physics that fails while it warms up does not keep the game from starting', async () => {
  const begin = vi.spyOn(Falls.prototype, 'begin').mockImplementationOnce(() => { throw new Error('unreachable'); });
  const fresh = await loadFalls(players); begin.mockRestore(); expect(fresh.busy).toBe(false); expect(fresh.state(0)).toBeNull(); expect(falling('hitFrontWaist', 5, { physics: fresh }).physics).toEqual([true, true]);
});
