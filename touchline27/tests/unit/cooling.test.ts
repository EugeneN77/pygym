import { expect, test } from 'vitest';
import { Cooling, type Reading } from '../../src/render/cooling';

const COOL: Reading = { status: 0, headroom: 0.5, battery: 30, saver: false }, NOTHING: Reading = { status: NaN, headroom: NaN, battery: NaN, saver: false };
/** How warm the phone counts after one reading. */
const after = (reading: Partial<Reading>, base = COOL): number => { const c = new Cooling(); c.push({ ...base, ...reading }, 10); return c.warmth; };
/** Readings ten seconds apart, and what the phone counts as after each. */
const over = (c: Cooling, readings: Partial<Reading>[]): number[] => readings.map(r => { c.push({ ...COOL, ...r }, 10); return c.warmth; });

test.each([['battery', [37.9, 38, 40.9, 41, 43.9, 44, 60], [0, 1, 1, 2, 2, 3, 3]], ['headroom', [0.79, 0.8, 0.91, 0.92, 0.99, 1, 2], [0, 1, 1, 2, 2, 3, 3]], ['status', [0, 1, 2, 3, 4, 6], [0, 1, 2, 3, 3, 3]]] as const)('%s alone', (key, values, wanted) => {
  expect(values.map(v => after({ [key]: v }))).toEqual(wanted); expect(values.map(v => after({ [key]: v }, NOTHING))).toEqual(wanted);
});
test('the worst of the three counts', () => { expect(after({ status: 1, headroom: 0.95, battery: 30 })).toBe(2); expect(after({ status: 1, headroom: 0.5, battery: 45 })).toBe(3); });
test('what a phone does not tell counts as cool', () => { expect(after(NOTHING)).toBe(0); expect(after({ status: -1, headroom: -1, battery: -40 })).toBe(0); });
test('it holds back at once, and lets go one step a minute', () => {
  const c = new Cooling(); expect(over(c, [{ battery: 45 }])).toEqual([3]); expect(over(c, Array(18).fill({ battery: 30 }))).toEqual([3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 0]);
});
test('not while a value is only just below the line', () => {
  expect(over(new Cooling(), [{ battery: 41 }, ...Array(60).fill({ battery: 39.6 })]).at(-1)).toBe(2); expect(over(new Cooling(), [{ battery: 41 }, ...Array(6).fill({ battery: 39.4 })]).at(-1)).toBe(1);
  expect(over(new Cooling(), [{ headroom: 0.92 }, ...Array(60).fill({ headroom: 0.85 })]).at(-1)).toBe(2); expect(over(new Cooling(), [{ headroom: 0.92 }, ...Array(6).fill({ headroom: 0.83 })]).at(-1)).toBe(1);
});
test('a minute that is broken by one warm reading starts anew', () => expect(over(new Cooling(), [{ battery: 41 }, ...Array(5).fill({}), { battery: 40 }, ...Array(5).fill({})]).at(-1)).toBe(2));
test('an hour of wavering round a line does not switch to and fro', () => {
  const all = over(new Cooling(), Array.from({ length: 360 }, (_, i) => ({ battery: 41 + 0.5 * Math.sin(i / 3) }))); expect(all.filter((v, i) => i > 0 && v !== all[i - 1]).length).toBeLessThanOrEqual(2);
});
test('it knows whether Android saves the battery', () => { const c = new Cooling(); c.push({ ...COOL, saver: true }, 10); expect([c.saver, c.warmth]).toEqual([true, 0]); c.push(COOL, 10); expect(c.saver).toBe(false); });
test('a phone that gets hot at 60 and cools at 30 does not change every other minute', () => {
  const c = new Cooling(), all: boolean[] = []; let battery = 40; for (let i = 0; i < 540; i++) { battery += c.warmth > 1 ? -0.25 : 0.25; c.push({ ...COOL, battery }, 10); all.push(c.warmth > 1); }
  const turns = all.flatMap((v, i) => (i && v !== all[i - 1] ? [i] : [])); expect(turns.length).toBeLessThanOrEqual(14); expect(Math.max(...turns.slice(1).map((t, i) => t - turns[i])) * 10).toBeGreaterThanOrEqual(400);
});
test('a phone that got hot once and again an hour later is let go after a minute as before', () => {
  const c = new Cooling(); over(c, [{ battery: 41 }, ...Array(400).fill({})]); expect(over(c, [{ battery: 41 }, ...Array(6).fill({})])).toEqual([2, 2, 2, 2, 2, 2, 1]);
});
