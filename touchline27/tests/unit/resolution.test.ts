import { expect, test } from 'vitest';
import { ResolutionScaler } from '../../src/render/resolution';

const TARGET = 1000 / 60;
const scales = (frames: number[]) => { const s = new ResolutionScaler(TARGET); return frames.map(ms => s.push(ms)); };
const run = (frames: number[]) => scales(frames).at(-1);
const scaleChanges = (frames: number[]) => scales(frames).filter((v, i, all) => i > 0 && v !== all[i - 1]).length;

test('holds full size when fast', () => expect(run(Array(300).fill(14))).toBe(1));
test('drops when slow but never below 60%', () => expect(run(Array(3000).fill(40))).toBe(0.6));
test('one long frame changes nothing', () => expect(run([...Array(100).fill(14), 200, ...Array(100).fill(14)])).toBe(1));
test('recovers slowly without bouncing', () => expect(scaleChanges([...Array(120).fill(25), ...Array(1200).fill(12)])).toBeLessThan(12));

test('recovers all the way once the load is gone', () => expect(run([...Array(600).fill(25), ...Array(6000).fill(12)])).toBe(1));
test('a screen that always waits for 60 Hz still gets its sharpness back', () =>
  expect(run([...Array(600).fill(25), ...Array(9000).fill(TARGET)])).toBe(1));
test('a phone that can only just keep up settles instead of hunting', () => {
  // Too slow above 80%, fine at or below it.
  const s = new ResolutionScaler(TARGET);
  let scale = 1, changes = 0;
  for (let i = 0; i < 60 * 60 * 5; i++) { const next = s.push(scale > 0.8 ? 21 : TARGET); if (next !== scale) changes++; scale = next; }
  expect(scale).toBeGreaterThanOrEqual(0.7);
  expect(changes).toBeLessThan(24);
});
test('a pause in play does not count as slow frames', () => expect(run([...Array(60).fill(14), 5000, 3000, ...Array(60).fill(14)])).toBe(1));
