import { expect, test } from 'vitest';
import { HOLDS_BACK } from '../../src/config/heat';
import { ResolutionScaler, sharpen } from '../../src/render/resolution';

const TARGET = 1000 / 60;
const scales = (frames: number[]) => { const s = new ResolutionScaler(TARGET); return frames.map(ms => s.push(ms)); };
const run = (frames: number[]) => scales(frames).at(-1);
const scaleChanges = (frames: number[]) => scales(frames).filter((v, i, all) => i > 0 && v !== all[i - 1]).length;

test('holds full size when fast', () => expect(run(Array(300).fill(14))).toBe(1));
test('drops when slow but never below 70%, because less than that is a blur', () => expect(run(Array(3000).fill(40))).toBe(0.7));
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

const HALF = 1000 / 30;
/** Pushes so many frames of so many milliseconds and returns the last share. */
const feed = (s: ResolutionScaler, frames: number, ms: number): number => { let last = 1; for (let i = 0; i < frames; i++) last = s.push(ms); return last; };
test('at 30 pictures a second a picture may take twice as long', () => { const s = new ResolutionScaler(TARGET); s.aim(HALF, 1); expect(feed(s, 900, HALF)).toBe(1); expect(feed(s, 900, 45)).toBeLessThan(0.8); });
test('a warm phone draws no sharper than it may, at once, and gets the rest back later', () => {
  const s = new ResolutionScaler(TARGET); expect(feed(s, 60, 14)).toBe(1); s.aim(TARGET, 0.8); expect(s.push(14)).toBe(0.8); expect(feed(s, 3000, 14)).toBe(0.8);
  s.aim(TARGET, 1); expect(feed(s, 30, 14)).toBeLessThan(1); expect(feed(s, 9000, 14)).toBe(1);
});
test('the same aim again changes nothing', () => { const a = new ResolutionScaler(TARGET), b = new ResolutionScaler(TARGET); for (let i = 0; i < 400; i++) { b.aim(TARGET, 1); expect(b.push(25)).toBe(a.push(25)); } });
test('a phone that is too slow for eight seconds, even at the least sharp, is strained', () => {
  const s = new ResolutionScaler(TARGET); feed(s, 210, 40); expect(s.strained).toBe(false); // 8 seconds, but most of them on the way down
  feed(s, 60, 40); expect(s.strained).toBe(false); feed(s, 30, 40); expect(s.strained).toBe(true);
});
test('but not one that has a slow second, was away, or keeps up when less sharp', () => {
  const slow = new ResolutionScaler(TARGET); feed(slow, 2000, 14); feed(slow, 40, 60); feed(slow, 200, 14); expect(slow.strained).toBe(false);
  const away = new ResolutionScaler(TARGET); feed(away, 300, 40); away.push(5000); feed(away, 60, 40); expect(away.strained).toBe(false);
  const fine = new ResolutionScaler(TARGET); for (let i = 0, k = 1; i < 6000; i++) k = fine.push(k > 0.75 ? 24 : TARGET); expect(fine.strained).toBe(false);
});
test('another aim is another try', () => { const s = new ResolutionScaler(TARGET); feed(s, 900, 40); expect(s.strained).toBe(true); s.aim(HALF, 1); expect(s.strained).toBe(false); feed(s, 900, HALF); expect(s.strained).toBe(false); });
test('after a rest it takes another eight seconds', () => { const s = new ResolutionScaler(TARGET); feed(s, 900, 40); s.rest(); expect(s.strained).toBe(false); feed(s, 180, 40); expect(s.strained).toBe(false); feed(s, 30, 40); expect(s.strained).toBe(true); });

test('the more a picture is stretched to fill the screen, the more it is sharpened, and one that fits is left alone', () => {
  expect(sharpen(1)).toBe(0); expect(sharpen(0.9)).toBe(0); expect(sharpen(1.02)).toBe(0);
  const some = [1.2, 1.3, 1.6, 1.9].map(sharpen); expect(some).toEqual([...some].sort((a, b) => a - b)); expect(some[0]).toBeGreaterThan(0);
  expect(sharpen(2.5)).toBe(sharpen(5)); expect(sharpen(5)).toBeLessThanOrEqual(0.5);
});
test('a very hot phone does not get a blur either', () => { for (const { most } of HOLDS_BACK) expect(most).toBeGreaterThanOrEqual(0.7); });
