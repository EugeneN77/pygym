import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { closest, COUNT, createShapes, placeShape } from '../../src/anim/bodyShape';
import { BONES } from '../../src/anim/skeleton';
import { chooseHit, chooseSecond, paceAfterHit, type HitId } from '../../src/core/hits';
import { timing } from '../../src/config/timing';
import { BUILD_INDEXES, gridOf, HIT_IDS, neckOf, shapes, tackling } from './helpers/pair';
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
  const l = players.levels[1], ends = new Float64Array(COUNT * 6), near = new Float64Array(6), point = new Float64Array(6), bind = new Float64Array(BONES.length * 3), still = new Float64Array(BONES.length * 4);
  BONES.forEach(({ parent }, i) => { still[i * 4 + 3] = 1; for (let c = 0; c < 3; c++) bind[i * 3 + c] = players.bindLocal[(b * BONES.length + i) * 3 + c] + (parent < 0 ? 0 : bind[parent * 3 + c]); });
  placeShape(shapes[b], still, bind, 0, ends);
  // Every triangle counts for as much skin as it covers, so that it does not matter how the mesh is cut. Hands have no capsule.
  // The bodies the films were approved with measure 45 to 53 mm at nine tenths this way.
  const skin: { gap: number; area: number }[] = [], at = (v: number) => [0, 1, 2].map(c => l.position[v * 3 + c] + l.delta[(b * l.vertices + v) * 4 + c]);
  for (let i = 0; i < l.index.length; i += 3) {
    const v = [...l.index.subarray(i, i + 3)], [p, q, r] = v.map(at);
    if (v.some(k => /^hand/.test(BONES[l.skinIndex[k * 4]].name))) continue;
    const u = q.map((x, c) => x - p[c]), w = r.map((x, c) => x - p[c]), area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    for (let c = 0; c < 6; c++) point[c] = (p[c % 3] + q[c % 3] + r[c % 3]) / 3;
    let gap = 9;
    for (let k = 0; k < COUNT; k++) { closest(point, 0, ends, k * 6, near); gap = Math.min(gap, near[3] - shapes[b].radius[k]); }
    skin.push({ gap: Math.abs(gap), area });
  }
  skin.sort((x, y) => x.gap - y.gap);
  const all = skin.reduce((sum, x) => sum + x.area, 0), share = (k: number) => { let sum = 0; return skin.find(x => (sum += x.area) >= all * k)!.gap; };
  expect(share(0.5)).toBeLessThan(0.02); expect(share(0.9)).toBeLessThan(0.055);
});
test('contact between bodies does not depend on how the mesh is drawn', () => {
  const { contact, builds, bindLocal } = players;
  expect(contact).toEqual(JSON.parse(readFileSync(new URL('../../pipeline/contact.json', import.meta.url), 'utf8')));
  expect(createShapes({ contact, builds, bindLocal }).map(({ ends, radius }) => ({ ends: [...ends], radius: [...radius] }))).toEqual(contact);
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
describe.each(['hitFrontChest', 'hitBehindChest'] as const)('a high %s', id => {
  test.each<[number, number, number]>(gridOf(BUILD_INDEXES, BUILD_INDEXES, [2, 6, 9]))('carrier %i, tackler %i, %s m/s: an arm goes round the neck, bodies do not merge', (c, t, speed) => {
    const neck = neckOf(id, c, t, speed, true), r = tackling(id, c, t, speed, { high: true }), told = JSON.stringify([neck, r]);
    expect(neck.near, told).toBeLessThan(0.12); expect(neck.up, told).toBeGreaterThan(-0.1);
    // At a sprint the arm cuts past the carrier's own for two or three pictures on its way up.
    expect(r.worstHandGap, told).toBeLessThan(0.09); expect(r.worstOverlap, told).toBeLessThan(speed > 6 ? 0.11 : 0.08); expect(r.largestJump, told).toBeLessThan(JUMP_LIMIT);
  });
  test.each(BUILD_INDEXES)('one that is not high stays off the neck of build %i', c => { for (const t of BUILD_INDEXES) expect(neckOf(id, c, t, 5, false).up, String(t)).toBeLessThan(0); });
});
