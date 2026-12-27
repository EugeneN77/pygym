import { expect, test } from 'vitest';
import { MOVE_IDS } from '../../src/anim/moves';
import { timing } from '../../src/config/timing';
import { ballInKick, kickerAt, launchPoint } from '../../src/core/kickPath';
import { ordered } from './helpers/ball';
import { expectHuman, get, players } from './helpers/human';
import { accelerationOf, ballPath, bootToBall, dropJump, footSpeed, lowestTime, peakTimes } from './helpers/kick';

const KICKS = MOVE_IDS.kicking, FROM_HAND = ['punt', 'chip', 'dropKick'] as const;
const GRID = KICKS.flatMap(id => players.builds.map((_, b) => [id, b] as const));

test.each([['punt', timing.punt], ['chip', timing.punt], ['dropKick', timing.dropKick]] as const)('%s meets the ball on time', (id, t) => {
  const m = get(id);
  expect(m.marks.contact).toBeCloseTo(t, 2);
  expect(m.seconds - m.marks.contact).toBeGreaterThanOrEqual(timing.followThrough - 0.01);
});
test.each(GRID)('%s: boot and ball meet for build %s', (id, b) => expect(bootToBall(id, b)).toBeLessThan(0.02));
test.each(KICKS)('%s swings hip, knee, then foot, at a kicker\'s speed', id => {
  const m = get(id), times = peakTimes(m, ['thighR', 'calfR', 'footR']);
  expect(ordered(times), JSON.stringify(times)).toBe(true);
  expect(footSpeed(m, m.marks.contact)).toBeGreaterThan(id === 'chip' ? 9 : 15);
  expect(footSpeed(m, m.marks.contact)).toBeLessThan(24);
});
test.each(KICKS)('%s is humanly possible', id => expectHuman(get(id)));
test('a dropped ball falls freely, at an even speed over the pitch', () => {
  for (const id of ['punt', 'chip'] as const) {
    const [x, y, z] = accelerationOf(ballPath(id));
    expect(y).toBeCloseTo(-9.81, 1); expect(x).toBeCloseTo(0, 1); expect(z).toBeCloseTo(0, 1);
  }
});
test('a drop kick is struck just after the bounce', () => {
  const height = (t: number) => { const p = new Float64Array(3); ballInKick('dropKick', t, p); return p[1]; };
  const m = get('dropKick'), low = lowestTime(height, m.marks.drop, m.marks.contact);
  expect(low).toBeGreaterThan(timing.dropKick - 0.08);
  expect(low).toBeLessThan(timing.dropKick);
  expect(height(low)).toBeGreaterThan(0.13); // the ball stands on its point
  expect(height(low)).toBeLessThan(0.15);
});
test('a placed ball stands still until it is struck', () => {
  for (const { at } of ballPath('placeKick')) for (let c = 0; c < 3; c++) expect(at[c]).toBeCloseTo(ballPath('placeKick')[0].at[c], 6);
});
test.each(FROM_HAND)('%s: hands let go where the fall begins', id => {
  expect(ballInKick(id, get(id).marks.drop - 0.02, new Float64Array(7))).toBe(false);
  for (const b of [0, 3, 5]) {
    const jump = dropJump(id, b);
    expect(jump.metres, `build ${b}`).toBeLessThan(0.03);
    expect(jump.degrees, `build ${b}`).toBeLessThan(12);
  }
});
test.each(KICKS)('%s: the fall ends at the launch point, and the kicker covers the ground the game expects', id => {
  const m = get(id), p = new Float64Array(7), k = new Float64Array(2), to = launchPoint(id);
  expect(ballInKick(id, m.marks.contact, p)).toBe(true);
  for (let c = 0; c < 3; c++) expect(p[c]).toBeCloseTo(to[c], 6);
  expect(ballInKick(id, m.marks.contact + 0.01, p)).toBe(false);
  for (let f = 0; f < m.frames; f += 5) { kickerAt(id, f / 60, k); expect(m.travel[f * 3]).toBeCloseTo(k[0], 3); expect(m.travel[f * 3 + 1]).toBeCloseTo(k[1], 3); }
});
test.each(KICKS)('after %s the leg follows through and comes down again', id => {
  const m = get(id), end = m.contact.slice(-2);
  expect([...end].some(Boolean)).toBe(true);
  expect(m.contact[Math.round((m.marks.contact + 0.1) * 60) * 2 + 1]).toBe(0);
});
