import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { loadPlayers } from '../../src/anim/playerPack';
import { PART } from '../../src/anim/skeleton';
import { contrast, KITS } from '../../src/render/kits';

test.each(Object.entries(KITS))('%s numbers are readable', (_, k) => expect(contrast(k.shirt, k.number)).toBeGreaterThan(4.5));
test('the two teams cannot be confused', () => expect(contrast(KITS.RSA.shirt, KITS.NZL.shirt)).toBeGreaterThan(1.8));
test('contrast follows the web accessibility formula', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});

const file = readFileSync('assets/players.bin');
const near = loadPlayers(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)).levels[0];
const skin = [...Array(near.vertices).keys()].filter(i => near.part[i] === PART.skin);
/** Paint strength at the skin vertex nearest a point on the average head. */
async function paintAt(x: number, y: number, z: number): Promise<{ brow: number; beard: number; scalp: number }> {
  const { data, info } = await sharp('assets/face.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const gap = (i: number) => Math.hypot(near.position[i * 3] - x, near.position[i * 3 + 1] - y, near.position[i * 3 + 2] - z);
  const i = skin.reduce((a, b) => (gap(b) < gap(a) ? b : a));
  const u = Math.floor(near.uv[i * 2] * info.width), v = Math.floor((1 - near.uv[i * 2 + 1]) * info.height);
  let sum = [0, 0, 0];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) for (let c = 0; c < 3; c++) sum[c] += data[((v + dy) * info.width + u + dx) * 3 + c] / 49 / 255;
  return { brow: sum[0], beard: sum[1], scalp: sum[2] };
}

test('hair is painted where people grow it', async () => {
  const [brow, chin, crown, nose, lip] = await Promise.all([
    paintAt(0.036, 1.789, -0.163), paintAt(0, 1.658, -0.162), paintAt(0.04, 1.87, -0.04), paintAt(0, 1.727, -0.187), paintAt(0, 1.696, -0.166)]);
  expect(brow.brow).toBeGreaterThan(0.25);
  expect(chin.beard).toBeGreaterThan(0.4);
  expect(crown.scalp).toBeGreaterThan(0.6);
  expect([nose.brow, nose.beard, nose.scalp, lip.brow, lip.scalp].every(x => x < 0.05)).toBe(true);
});
test('eyes look straight ahead', () => {
  for (const side of [-1, 1]) {
    const eye = [...Array(near.vertices).keys()].filter(i => near.part[i] === PART.eye && Math.sign(near.position[i * 3]) === side);
    const front = eye.reduce((a, b) => (near.position[b * 3 + 2] < near.position[a * 3 + 2] ? b : a));
    expect(Math.hypot(near.uv[front * 2] - 0.5, near.uv[front * 2 + 1] - 0.5)).toBeLessThan(0.08);
  }
});
test('boots carry no maker’s stripes', async () => {
  // The dark chevrons sat across the pale sides. Without them each side is one even tone.
  for (const left of [110, 310]) {
    const side = await sharp('assets/boots.webp').removeAlpha().extract({ left, top: 280, width: 70, height: 75 }).png().toBuffer();
    const { channels: [c] } = await sharp(side).stats();
    expect(c.stdev).toBeLessThan(18);
  }
});
