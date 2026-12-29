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
    const hair = l < 2 ? Math.max(...pack.hair.map(h => h.levels[l].triangles)) : 0;
    expect(pack.levels[l].triangles + hair).toBeLessThanOrEqual(max);
    expect(pack.levels[l].triangles + hair).toBeGreaterThan(max * 0.8);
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

test.each([0, 1, 2])('level %i has skin, shirt, shorts, socks and boots, and hair of its own only far away', l =>
  expect([...new Set(pack.levels[l].part)].filter(p => p !== PART.eye).sort()).toEqual(l < 2 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5]));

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
  let head = 0;
  for (let b = BONE.head; b >= 0; b = BONES[b].parent) head += pack.bindLocal[(i * BONES.length + b) * 3 + 1];
  let worst = 0, checked = 0;
  for (let v = 0; v < part.length; v++) {
    if (part[v] !== PART.skin || source[v] < 0) continue; // new vertices along a cut have no original
    const p = at(0, i, v), s = source[v] * 3;
    if (p[1] < head && p[1] > 1.05 && Math.abs(p[0]) < 0.42) continue; // near the shirt, skin is tucked in on purpose
    checked++;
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

/** How far down the arm each point of the sleeve ends is. */
function cuffs(level: number, build: number): number[] {
  const { index, part } = pack.levels[level], uses = new Map<string, number[]>(), key = (v: number) => at(level, build, v).map(x => x.toFixed(4)).join();
  for (let t = 0; t < index.length; t++) {
    if (part[index[t]] !== PART.shirt) continue;
    const a = index[t], b = index[t % 3 === 2 ? t - 2 : t + 1], k = [key(a), key(b)].sort().join('|');
    uses.set(k, [...(uses.get(k) ?? []), a]);
  }
  return [...uses.values()].filter(v => v.length === 1).map(([v]) => downArm(build, at(level, build, v))).filter(d => d > 0.05 && d < 1);
}

test.each([0, 1, 2])('at level %i the shoulder and upper sleeve hold no hidden skin that could poke through', l => {
  for (let b = 0; b < BUILDS.length; b++) {
    const cuff = Math.min(...cuffs(l, b));
    const inside = verticesOf(l, PART.skin).filter(v => downArm(b, at(l, b, v)) < cuff - 0.05);
    expect(inside.map(v => at(l, b, v))).toEqual([]);
  }
});

/** Metres from a point out along `d` to the nearest part of the shirt, negative if the shirt is behind it. NaN if there is none. */
function toShirt(cloth: [number, number, number][][], o: number[], d: number[]): number {
  let best = NaN;
  for (const [a, b, c] of cloth) {
    if (Math.abs(a[1] - o[1]) > 0.12 || Math.abs(a[0] - o[0]) > 0.12) continue;
    const e1 = b.map((x, i) => x - a[i]), e2 = c.map((x, i) => x - a[i]), s = o.map((x, i) => x - a[i]);
    const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const h = cross(d, e2), det = dot(e1, h), u = dot(s, h) / det, q = cross(s, e1), w = dot(d, q) / det, hit = dot(e2, q) / det;
    if (Math.abs(det) < 1e-12 || u < 0 || w < 0 || u + w > 1 || hit < -0.025 || hit > 0.06) continue;
    if (!(Math.abs(hit) > Math.abs(best))) best = hit;
  }
  return best;
}
const shirtOf = (build: number) => {
  const { index, part } = pack.levels[0], corners = Array.from(part, (_, v) => at(0, build, v));
  return Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map(k => index[t * 3 + k])).filter(t => part[t[0]] === PART.shirt).map(t => t.map(v => corners[v]));
};

test.each([['shorts', PART.shorts], ['skin', PART.skin]] as const)('%s tucked under the shirt cannot poke through it', (_, part) => {
  const poking: string[] = [];
  let under = 0;
  for (const [b, cloth] of [0, 3, 5].map(b => [b, shirtOf(b)] as const)) for (const v of verticesOf(0, part)) {
    const p = at(0, b, v);
    if (p[1] < 1 || p[1] > 1.65) continue;
    const gap = toShirt(cloth, p, unpackNormal(pack.levels[0].delta[(b * pack.levels[0].vertices + v) * 4 + 3]));
    if (Number.isNaN(gap)) continue;
    under++;
    if (gap < 0.004) poking.push(`${BUILDS[b].id} ${p.map(x => x.toFixed(2))} ${(gap * 1000).toFixed(0)} mm`);
  }
  expect(under).toBeGreaterThan(50);
  expect(poking).toEqual([]);
});

test('packed normals survive the round trip', () => {
  for (const n of [[0, 0, 1], [0, 0, -1], [0.6, -0.8, 0], [-0.36, 0.48, -0.8]]) {
    const u = unpackNormal(packNormal(n[0], n[1], n[2]));
    n.forEach((x, i) => expect(u[i]).toBeCloseTo(x, 2));
  }
});
