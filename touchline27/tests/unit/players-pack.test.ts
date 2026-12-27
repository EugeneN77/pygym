import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadPlayers, packNormal, unpackNormal } from '../../src/anim/playerPack';
import { BONE, BONES, LEVEL_BONES, PART } from '../../src/anim/skeleton';
import { BUILDS, loadBase, shapeBody } from '../../pipeline/makehuman';
import { buildLevels } from '../../pipeline/players';

const file = readFileSync(new URL('../../assets/players.bin', import.meta.url));
const pack = loadPlayers(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const base = await loadBase();
const built = await buildLevels(base);

/** Position of a vertex on one build. */
function at(level: number, build: number, v: number): [number, number, number] {
  const l = pack.levels[level], d = (build * l.vertices + v) * 4;
  return [0, 1, 2].map(i => l.position[v * 3 + i] + l.delta[d + i]) as [number, number, number];
}
const verticesOf = (level: number, part: number) =>
  [...pack.levels[level].part].flatMap((p, v) => (p === part ? [v] : []));

test('levels stay inside the triangle budget and are not needlessly thin', () => {
  [12000, 4500, 1200].forEach((max, l) => {
    expect(pack.levels[l].triangles).toBeLessThanOrEqual(max);
    expect(pack.levels[l].triangles).toBeGreaterThan(max * 0.8);
    expect(pack.levels[l].index.length).toBe(pack.levels[l].triangles * 3);
  });
});

test.each([0, 1, 2])('level %i only uses its own bones, with weights adding to one', l => {
  const { skinIndex, skinWeight, vertices } = pack.levels[l];
  const used = new Set<number>();
  for (let i = 0; i < skinIndex.length; i++) if (skinWeight[i] > 0) used.add(skinIndex[i]);
  expect([...used].filter(b => !LEVEL_BONES[l].includes(b)).map(b => BONES[b].name)).toEqual([]);
  for (let v = 0; v < vertices; v++)
    expect(skinWeight[v * 4] + skinWeight[v * 4 + 1] + skinWeight[v * 4 + 2] + skinWeight[v * 4 + 3]).toBe(255);
});

test.each([0, 1, 2])('level %i has skin, shirt, shorts, socks, boots and hair', l =>
  expect([...new Set(pack.levels[l].part)]).toEqual(expect.arrayContaining([0, 1, 2, 3, 4, 5])));

test('no body skin is left under the shirt', () => {
  const hidden = verticesOf(0, PART.skin).filter(v => {
    const [x, y] = at(0, 3, v);
    return y > 1.2 && y < 1.38 && Math.abs(x) < 0.12;
  });
  expect(hidden).toEqual([]);
});

test('shorts end above the knee and socks below it, with skin between', () => {
  for (let b = 0; b < BUILDS.length; b++) {
    const knee = pack.bindLocal[(b * BONES.length + BONE.calfL) * 3 + 1] + pack.bindLocal[(b * BONES.length + BONE.thighL) * 3 + 1]
      + pack.bindLocal[(b * BONES.length + BONE.pelvis) * 3 + 1];
    expect(Math.min(...verticesOf(0, PART.shorts).map(v => at(0, b, v)[1]))).toBeGreaterThan(knee + 0.08);
    const sockTop = Math.max(...verticesOf(0, PART.sock).map(v => at(0, b, v)[1]));
    expect(sockTop).toBeLessThan(knee - 0.02);
    expect(sockTop).toBeGreaterThan(knee - 0.16);
  }
});

test('every build stands on its boot soles', () => {
  for (let l = 0; l < 3; l++) for (let b = 0; b < BUILDS.length; b++) {
    const lowest = Math.min(...verticesOf(l, PART.boot).map(v => at(l, b, v)[1]));
    expect(Math.abs(lowest)).toBeLessThan(0.006);
  }
});

test.each(BUILDS.map((b, i) => [b.id, i] as const))('%s is reproduced from the mean plus its delta', (_, i) => {
  const { positions } = shapeBody(base, BUILDS[i]);
  const { source } = built.levels[0], part = pack.levels[0].part;
  let worst = 0, checked = 0;
  for (let v = 0; v < part.length; v++) {
    if (part[v] !== PART.skin || source[v] < 0) continue; // new vertices along a cut have no original
    checked++;
    const p = at(0, i, v), s = source[v] * 3;
    worst = Math.max(worst, Math.hypot(p[0] - positions[s], p[1] - built.sole[i] - positions[s + 1], p[2] - positions[s + 2]));
  }
  expect(checked).toBeGreaterThan(1000);
  expect(worst).toBeLessThan(0.001);
});

test('kit coordinates put the back of the shirt in the right half, reading left to right', () => {
  const { kitUv, position, part } = pack.levels[0];
  // Between the turned-up hem and the collar, where the number goes.
  const spineBack = verticesOf(0, PART.shirt).filter(v =>
    position[v * 3 + 2] > 0.1 && Math.abs(position[v * 3]) < 0.03 && position[v * 3 + 1] > 1.15 && position[v * 3 + 1] < 1.5);
  expect(spineBack.length).toBeGreaterThan(3);
  for (const v of spineBack) expect(Math.abs(kitUv[v * 2] - 0.75)).toBeLessThan(0.05);
  const right = [...part].findIndex((p, v) => p === PART.shirt && position[v * 3 + 2] > 0.08 && position[v * 3] > 0.1 && position[v * 3 + 1] > 1.15);
  expect(kitUv[right * 2]).toBeGreaterThan(0.76); // seen from behind, the player's right is on the right
});

/** Metres from the shoulder joint along the nearer upper arm, or Infinity off the arm. */
function downArm(build: number, p: number[]): number {
  const joint = (name: string) => {
    const q = [0, 0, 0];
    for (let i = BONE[name]; i >= 0; i = BONES[i].parent)
      for (let c = 0; c < 3; c++) q[c] += pack.bindLocal[(build * BONES.length + i) * 3 + c];
    return q;
  };
  const s = p[0] < 0 ? 'L' : 'R', a = joint(`upperArm${s}`), e = joint(`foreArm${s}`);
  const axis = e.map((x, i) => x - a[i]), len = Math.hypot(...axis);
  const t = p.reduce((sum, x, i) => sum + (x - a[i]) * axis[i] / len, 0);
  const off = Math.hypot(...p.map((x, i) => x - a[i] - axis[i] * t / len));
  return t > -0.105 && off < 0.13 ? t : Infinity; // further in than that is the neck
}

test.each([0, 1, 2])('at level %i the shoulder and upper sleeve hold no hidden skin that could poke through', l => {
  for (let b = 0; b < BUILDS.length; b++) {
    const inside = verticesOf(l, PART.skin).filter(v => downArm(b, at(l, b, v)) < 0.02);
    expect(inside.map(v => at(l, b, v))).toEqual([]);
  }
});

test('packed normals survive the round trip', () => {
  for (const n of [[0, 0, 1], [0, 0, -1], [0.6, -0.8, 0], [-0.36, 0.48, -0.8]]) {
    const u = unpackNormal(packNormal(n[0], n[1], n[2]));
    n.forEach((x, i) => expect(u[i]).toBeCloseTo(x, 2));
  }
});
