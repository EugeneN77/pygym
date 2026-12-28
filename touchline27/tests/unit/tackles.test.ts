import { describe, expect, test } from 'vitest';
import { closest, COUNT, placeShape } from '../../src/anim/bodyShape';
import { chooseHit, chooseSecond, paceAfterHit, type HitId } from '../../src/core/hits';
import { timing } from '../../src/config/timing';
import { neutral } from '../../pipeline/moves/poseKit';
import { RigBody } from '../../pipeline/moves/body';
import { BUILD_INDEXES, gridOf, HIT_IDS, shapes, tackling } from './helpers/pair';
import { expectHuman, get, players } from './helpers/human';

/** Degrees per frame. Limbs that meet at a sprint are thrown about faster than anyone could move them. */
const JUMP_LIMIT = 42;

test.each([[0, 6, 0.1, 'hitFrontLegs'], [0, 3, 0.5, 'hitFrontWaist'], [0.2, 2, 0.95, 'hitFrontChest'], [-1.5, 6, 0.1, 'hitLeftLegs'],
  [1.5, 4, 0.6, 'hitRightWaist'], [Math.PI, 5, 0.1, 'hitBehindLegs'], [-3.1, 3, 0.9, 'hitBehindChest'], [1.5, 4, 1, 'hitRightWaist']] as const)(
  'from %s rad at %s m/s, height %s: %s', (bearing, closing, height, id) => expect(chooseHit(bearing, closing, height)).toBe(id));
test('a tackler exactly between two sides does not make the choice flicker', () => {
  let id = chooseHit(Math.PI / 4, 4, 0.5);
  for (const d of [0.03, -0.03, 0.05, -0.05]) expect(id = chooseHit(Math.PI / 4 + d, 4, 0.5, id)).toBe(id);
});
test('nor does a height between two', () => {
  let id = chooseHit(0, 4, 0.35);
  for (const d of [0.03, -0.03, 0.05, -0.05]) expect(id = chooseHit(0, 4, 0.35 + d, id)).toBe(id);
});
test.each([['hitLeftWaist', -1.5, null], ['hitLeftWaist', -0.9, 'hitFrontWaist'], ['hitLeftWaist', 3, 'hitBehindWaist'], ['hitFrontLegs', 0.1, null], ['hitFrontLegs', 0.6, 'hitRightLegs'], ['hitFrontLegs', -1, 'hitLeftWaist'], ['hitRightWaist', Math.PI, null]] as const)(
  'next to %s, a second tackler from %s rad: %s', (first, bearing, id) => expect(chooseSecond(first, bearing, 4, 0.6)).toBe(id));
test('a hit slows the pair down without a jolt, and they come to rest', () => {
  expect(paceAfterHit(7, 0)).toBe(7);
  expect(paceAfterHit(7, timing.fallAfter)).toBeGreaterThan(1.5); expect(paceAfterHit(7, timing.fallAfter)).toBeLessThan(4);
  expect(paceAfterHit(7, 2)).toBe(0);
  for (let t = 0; t < 1.5; t += 1 / 60) expect(paceAfterHit(7, t) - paceAfterHit(7, t + 1 / 60)).toBeLessThan(0.5);
});
test.each(BUILD_INDEXES)('capsules follow the skin of build %i', b => {
  const body = new RigBody(players, b), n = neutral(body), s = body.stand(Float64Array.from(n.rot.flat()), n.root), ends = new Float64Array(COUNT * 6), near = new Float64Array(6), point = new Float64Array(6);
  placeShape(shapes[b], s.q, s.p, 0, ends);
  const skin = body.points(s, 'rest'), gaps: number[] = [];
  for (let i = 0; i < skin.length; i += 3) {
    point.set(skin.subarray(i, i + 3)); point.set(skin.subarray(i, i + 3), 3);
    let gap = 9;
    for (let k = 0; k < COUNT; k++) { closest(point, 0, ends, k * 6, near); gap = Math.min(gap, near[3] - shapes[b].radius[k]); }
    gaps.push(Math.abs(gap));
  }
  gaps.sort((x, y) => x - y);
  expect(gaps[gaps.length >> 1]).toBeLessThan(0.02); expect(gaps[Math.floor(gaps.length * 0.9)]).toBeLessThan(0.05);
});
describe.each(HIT_IDS)('%s', id => {
  test.each<[number, number, number]>(gridOf(BUILD_INDEXES, BUILD_INDEXES, [2, 6, 9]))('carrier %i, tackler %i, %s m/s: hands hold, bodies do not merge', (c, t, speed) => {
    const r = tackling(id, c, t, speed), told = JSON.stringify(r);
    expect(r.worstHandGap, told).toBeLessThan(0.05);
    expect(r.worstOverlap, told).toBeLessThan(0.04);
    expect(r.largestJump, told).toBeLessThan(JUMP_LIMIT);
    expect(r.lowestFoot, told).toBeGreaterThan(-0.01); expect(r.highestStandingFoot, told).toBeLessThan(0.03);
  });
  test('the carrier is slowed, not stopped dead', () => expect(tackling(id, 3, 3, 7).speedAfterHit).toBeGreaterThan(1.5));
  test('both halves are humanly possible', () => { expectHuman(get(id as HitId)); expectHuman(get(id as HitId, 'partner'), `${id}, tackler`); });
});
