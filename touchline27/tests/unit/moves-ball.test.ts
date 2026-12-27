import { describe, expect, test } from 'vitest';
import { MOVE_IDS } from '../../src/anim/moves';
import { timing } from '../../src/config/timing';
import { catching, fingertipsToBall, gathering, handDirection, hasBall, ordered, peakTimes } from './helpers/ball';
import { bone, expectHuman, facing, gap, get, hipHeight, shape, STANDING_HIP } from './helpers/human';

const PASSES = ['passShortL', 'passShortR', 'passLongL', 'passLongR', 'offloadL', 'offloadR'] as const;
const FULL: readonly string[] = ['catchLow', 'catchJump', 'pickUp', 'diveOnBall'];

test.each(PASSES)('%s leaves from the fingertips on time', id => {
  const m = get(id), at = m.marks.release;
  expect(at).toBeCloseTo(id.startsWith('passLong') ? timing.passLong : timing.passShort, 2);
  expect(fingertipsToBall(m, at)).toBeLessThan(0.03);
  expect(handDirection(m, at)[0] * (id.endsWith('L') ? -1 : 1)).toBeGreaterThan(0.8);
  expect(handDirection(m, at)[2]).toBeGreaterThan(-0.35); // hardly forwards
});
test.each(['passLongL', 'passLongR'] as const)('%s starts in the hips and ends in the hands', id => {
  const times = peakTimes(get(id), id.endsWith('L') ? 'R' : 'L');
  expect(ordered(times), JSON.stringify(times)).toBe(true);
});
test.each(PASSES)('after %s the arms reach towards the target', id => {
  const m = get(id), side = id.endsWith('L') ? -1 : 1, s = shape(m, m.marks.release + 0.1), hand = side < 0 ? 'handL' : 'handR';
  expect((bone(s, hand)[0] - bone(s, 'spine4')[0]) * side).toBeGreaterThan(0.45);
});
describe.each([['catchChest', 1.25], ['catchOverhead', 2.15], ['catchLow', 0.45], ['catchJump', 2.75]] as const)('%s', (id, height) => {
  test(`meets the ball at ${height} m`, () => {
    for (const build of [0, 3, 5]) for (const off of id === 'catchJump' ? [-0.05, 0, 0.05] : [-0.15, 0, 0.15]) {
      const r = catching(id, height, { build, off });
      expect(r.readyBefore, `build ${build}, ball ${off} m to the side`).toBeGreaterThan(0.05); // seconds before the ball arrives
      expect(r.miss, `build ${build}, ball ${off} m to the side`).toBeLessThan(0.03);
      expect(r.give).toBeGreaterThan(0.08); // metres the hands travel with the ball afterwards
    }
  });
  test('ends with the ball safe in front of the chest', () => {
    const m = get(id), s = shape(m, m.seconds), chest = bone(s, 'spine4');
    for (const hand of ['handL', 'handR']) expect(gap(bone(s, hand), chest)).toBeLessThan(0.45);
    expect(m.marks.catch).toBeCloseTo(0.30, 2);
  });
});
test.each(MOVE_IDS.ball)('%s is humanly possible', id => expectHuman(get(id)));
test.each(MOVE_IDS.ball)('%s owns the right part of the body', id => expect(get(id).part).toBe(FULL.includes(id) ? 'full' : 'upper'));
test('a pick-up scoops the ball off the turf and runs on', () => {
  const m = get('pickUp'), at = m.marks.gather;
  expect(hasBall(m, at, [0.095, 0.20])).toBe(true);
  expect(hipHeight(m, at)).toBeLessThan(0.75 * STANDING_HIP);
  expect(-m.travel[(m.frames - 1) * 3 + 1]).toBeGreaterThan(1.2);
  expect(hipHeight(m, m.seconds)).toBeGreaterThan(0.9 * STANDING_HIP);
});
test('a dive ends face down over the ball', () => {
  const m = get('diveOnBall');
  expect(hasBall(m, m.marks.gather, [0.09, 0.3])).toBe(true);
  expect(facing(m, m.seconds).chestUp).toBeLessThan(-0.6);
  expect(hipHeight(m, m.seconds)).toBeLessThan(0.35);
});
test.each(['pickUp', 'diveOnBall'] as const)('after %s the ball stays above the turf and in both hands', id => {
  for (const build of [0, 3, 5]) {
    const r = gathering(id, build);
    expect(r.ball, `build ${build}`).toBeGreaterThan(0.08);
    expect(r.hand, `build ${build}`).toBeGreaterThan(0.03);
    expect(r.away, `build ${build}`).toBeLessThan(0.03);
  }
});
test('a jump leaves the ground and lands on both feet', () => {
  const m = get('catchJump');
  const air = [...m.contact].filter((_, i) => i % 2 === 0 && !m.contact[i] && !m.contact[i + 1]).length / 60;
  expect(air).toBeGreaterThan(0.35);
  expect(m.contact.slice(-2)).toEqual(Uint8Array.of(1, 1));
});
