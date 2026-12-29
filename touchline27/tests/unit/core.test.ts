import { expect, test } from 'vitest';
import { createRng } from '../../src/core/rng';
import { readPack, writePack } from '../../src/core/pack';
import { defineConfig } from '../../src/config/define';
import { QUALITY } from '../../src/config/quality';

test('same seed repeats, different seed differs', () => {
  const take = (s: number) => { const r = createRng(s); return [r.next(), r.next(), r.next()]; };
  expect(take(27)).toEqual(take(27));
  expect(take(27)).not.toEqual(take(28));
});

test('a fork is independent of how much its parent was used', () => {
  const a = createRng(27); const b = createRng(27); b.next();
  expect(a.fork('crowd').next()).toBe(b.fork('crowd').next());
  expect(a.fork('crowd').next()).not.toBe(a.fork('kits').next());
});

test('int covers both ends and nothing outside them', () => {
  const r = createRng(1);
  const seen = new Set(Array.from({ length: 300 }, () => r.int(2, 5)));
  expect([...seen].sort()).toEqual([2, 3, 4, 5]);
});

test('config rejects a value outside its range and names it', () => {
  expect(() => defineConfig('stadium', { towerHeight: 900 }, { towerHeight: [25, 70] }))
    .toThrow('stadium.towerHeight = 900 is outside 25–70');
  expect(() => defineConfig('stadium', { towerHeight: NaN }, { towerHeight: [25, 70] }))
    .toThrow('stadium.towerHeight = NaN is outside 25–70');
});

test('pack round-trips typed arrays', () => {
  const out = readPack(writePack({ v: 1 }, { a: new Float32Array([1, 2]), b: new Uint8Array([3, 4, 5]), c: new Uint32Array([70000]) }).buffer as ArrayBuffer);
  expect(out.meta).toEqual({ v: 1 });
  expect([...out.arrays.a]).toEqual([1, 2]);
  expect([...out.arrays.b]).toEqual([3, 4, 5]);
  expect([...out.arrays.c]).toEqual([70000]);
});

test('presets match the spec', () => {
  expect(QUALITY.performance).toMatchObject({ maxPixels: 900_000, shadowMap: 1024, msaa: 0, nearPlayers: 2, crowd: 6000, grassRadius: 0, bloom: false, lightShafts: false });
  expect(QUALITY.balanced).toMatchObject({ maxPixels: 1_550_000, shadowMap: 2048, msaa: 4, nearPlayers: 4, crowd: 12000, grassRadius: 12, bloom: false, lightShafts: true });
  expect(QUALITY.high).toMatchObject({ maxPixels: 3_000_000, shadowMap: 2048, msaa: 4, nearPlayers: 6, crowd: 20000, grassRadius: 20, softShadows: true, bloom: true, lightShafts: true });
  expect(QUALITY.max.maxPixels).toBe(4_500_000);
});
