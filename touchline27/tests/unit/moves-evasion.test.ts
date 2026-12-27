import { expect, test } from 'vitest';
import { MOVE_IDS } from '../../src/anim/moves';
import { footOut, leanDeg, lowestHip, paceAt, plantedFoot, push, sideways, turnDeg } from './helpers/evade';
import { bone, expectHuman, facing, get, hipHeight, shape, STANDING_HIP, travelAt } from './helpers/human';

test.each([['cutL', 'R'], ['cutR', 'L'], ['sidestepL', 'R'], ['sidestepR', 'L']] as const)('%s pushes off the outside foot', (id, foot) => {
  const m = get(id), out = foot === 'R' ? 1 : -1;
  expect(plantedFoot(m, m.marks.plant)).toBe(foot);
  expect(hipHeight(m, m.marks.plant)).toBeLessThan(hipHeight(m, 0) - 0.06);
  expect(footOut(m, m.marks.plant, foot) * out).toBeGreaterThan(0.25);
});
test.each([['cutL', -1], ['cutR', 1]] as const)('%s changes direction and keeps running', (id, way) => {
  const m = get(id), [ahead, across] = paceAt(m, m.seconds - 0.05);
  expect(turnDeg(m)).toBeGreaterThan(35);
  expect(travelAt(m, m.seconds)[2] * way).toBeGreaterThan(0);
  expect(Math.atan2(across * way, ahead)).toBeGreaterThan(0.55);
  expect(Math.hypot(ahead, across)).toBeGreaterThan(0.85 * Math.hypot(...paceAt(m, 0.05)));
  expect(leanDeg(m, m.seconds * 0.65) * way).toBeGreaterThan(5);
});
test.each([['sidestepL', -1], ['sidestepR', 1]] as const)('%s moves a body\'s width and carries on ahead', (id, way) => {
  const m = get(id), [ahead, across] = paceAt(m, m.seconds - 0.05);
  expect(sideways(m) * way).toBeGreaterThan(1.0);
  expect(sideways(m) * way).toBeLessThan(1.6);
  expect(turnDeg(m)).toBeLessThan(3);
  expect(ahead).toBeGreaterThan(3); expect(Math.abs(across)).toBeLessThan(1);
});
test('a spin goes all the way round and leaves at the old heading', () => {
  const m = get('spin'), { x, back } = { x: travelAt(m, m.seconds)[0], back: travelAt(m, m.seconds / 2)[2] };
  expect(turnDeg(m)).toBeCloseTo(360, -1);
  expect(back).toBeGreaterThan(2); expect(back).toBeLessThan(4.3);
  expect(Math.abs(x)).toBeGreaterThan(0.4);
  expect(plantedFoot(m, m.marks.plant)).toBe('L');
  // Someone always has a foot on the ground, or nearly.
  for (let t = 0; t < m.seconds; t += 1 / 60) expect(Math.min(bone(shape(m, t), 'toeL')[1], bone(shape(m, t), 'toeR')[1]), `${t}`).toBeLessThan(0.2);
});
test.each([['fendL', 'L', -1], ['fendR', 'R', 1]] as const)('%s pushes off with a straight arm and an open palm', (id, side, way) => {
  const m = get(id), { straight, at, faces, shoulder } = push(m, m.marks.push, side);
  expect(m.part).toBe('upper'); expect(m.arms).toBe(side === 'L' ? 1 : 2);
  expect(straight).toBeGreaterThan(0.9);
  expect(at[0] * way).toBeGreaterThan(0.4); expect(-at[2]).toBeGreaterThan(0.2);
  expect(at[1]).toBeGreaterThan(shoulder - 0.25); expect(at[1]).toBeLessThan(shoulder + 0.1);
  expect(faces[0] * way * 0.8 - faces[2] * 0.6).toBeGreaterThan(0.75);
  // Cocked first, close to the body.
  expect(push(m, m.marks.push * 0.4, side).straight).toBeLessThan(0.75);
});
test('a stumble nearly falls and recovers', () => {
  const m = get('stumble');
  expect(lowestHip(m)).toBeLessThan(0.75 * STANDING_HIP);
  expect(hipHeight(m, m.seconds)).toBeGreaterThan(0.95 * hipHeight(m, 0));
  // Face to the grass at the worst of it, upright at the end.
  expect(Math.min(...Array.from({ length: m.frames }, (_, f) => facing(m, f / 60).chestUp))).toBeLessThan(-0.75);
  expect(facing(m, m.seconds).chestUp).toBeGreaterThan(-0.4);
});
test.each(MOVE_IDS.evasion)('%s is humanly possible', id => expectHuman(get(id)));
