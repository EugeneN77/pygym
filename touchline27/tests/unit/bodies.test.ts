import { expect, test } from 'vitest';
import { BONE, BONES, LEVEL_BONES } from '../../src/anim/skeleton';
import { BUILDS, gameWeights, loadBase, shapeBody, type BuildSpec } from '../../pipeline/makehuman';

const base = await loadBase();
const shaped = new Map(BUILDS.map(b => [b.id, shapeBody(base, b)]));
const { index, weight } = gameWeights(base);
const BODY = 13380;

const bind = (build: BuildSpec, bone: string) => {
  const p = shaped.get(build.id)!.bindPositions, i = BONE[bone] * 3;
  return { x: p[i], y: p[i + 1], z: p[i + 2] };
};
/** Width of the trunk just above the hips, ignoring arms. */
function waistWidth(id: string): number {
  const { positions } = shaped.get(id)!;
  const height = BUILDS.find(b => b.id === id)!.heightM;
  const trunk = new Set(['pelvis', 'spine1', 'spine2', 'spine3'].map(n => BONE[n]));
  let min = 0, max = 0;
  for (let v = 0; v < BODY; v++) {
    const y = positions[v * 3 + 1] / height;
    if (y < 0.58 || y > 0.64 || !trunk.has(index[v * 4])) continue;
    min = Math.min(min, positions[v * 3]); max = Math.max(max, positions[v * 3]);
  }
  return max - min;
}

test('source mesh is the one this pipeline was designed for', () => {
  expect(base.positions.length / 3).toBe(19158);
  expect(base.groups.body.triangles).toBe(26756);
  expect(Object.keys(base.bones).length).toBe(163);
});

test('skeleton levels are 71, 32 and 22 bones and skip no joint that carries a limb', () => {
  expect(BONES.length).toBe(71);
  expect(LEVEL_BONES.map(l => l.length)).toEqual([71, 32, 22]);
  BONES.forEach((b, i) => expect(b.parent).toBeLessThan(i));
  // At far detail the upper neck joint is still posed but no longer has skin of its own.
  const unskinned = LEVEL_BONES.map(level => [...new Set(level.map(b => BONES[b].parent))].filter(p => p >= 0 && !level.includes(p)));
  expect(unskinned).toEqual([[], [], [BONE.neck2]]);
});

test.each(BUILDS)('$id stands on the ground at the right height, facing -Z', build => {
  const { positions } = shaped.get(build.id)!;
  let minY = Infinity, maxY = -Infinity;
  for (let v = 0; v < BODY; v++) { const y = positions[v * 3 + 1]; minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  expect(minY).toBeCloseTo(0, 3);
  expect(maxY).toBeCloseTo(build.heightM, 3);
  expect(bind(build, 'toeL').z).toBeLessThan(bind(build, 'footL').z);
  expect(bind(build, 'handR').x).toBeGreaterThan(0);
  expect(bind(build, 'handL').x).toBeLessThan(0);
});

test('joints sit where a person has them', () => {
  for (const b of BUILDS) {
    expect(bind(b, 'calfL').y / b.heightM).toBeGreaterThan(0.24);
    expect(bind(b, 'calfL').y / b.heightM).toBeLessThan(0.31);
    expect(bind(b, 'pelvis').y / b.heightM).toBeGreaterThan(0.5);
    expect(bind(b, 'pelvis').y / b.heightM).toBeLessThan(0.58);
    expect(bind(b, 'handR').x).toBeCloseTo(-bind(b, 'handL').x, 2);
  }
});

test('a prop is visibly wider than a wing', () => {
  expect(waistWidth('prop') / waistWidth('wingFullback')).toBeGreaterThan(1.08);
});

test('weights are normalised over the 62 body bones', () => {
  for (let v = 0; v < BODY; v++)
    expect(weight[v * 4] + weight[v * 4 + 1] + weight[v * 4 + 2] + weight[v * 4 + 3]).toBeCloseTo(1, 4);
  expect(Math.max(...index)).toBeLessThan(62);
});
