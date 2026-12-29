import { expect, test } from 'vitest';
import { createRng } from '../../../src/core/rng';
import { guess } from '../../../src/cup/guess';
import type { Nation } from '../../../src/config/nations';

const many = (format: 'sevens' | 'fifteens', a: Nation, b: Nation, minutes: number, decides = false, n = 600) => Array.from({ length: n }, (_, i) => guess(createRng(i + 1), { format, minutes, decides }, a, b));
const share = (r: ReturnType<typeof many>): number => r.filter(x => x.won === 0).length / r.filter(x => x.won !== null).length, total = (r: ReturnType<typeof many>): number => r.reduce((s, x) => s + x.points[0] + x.points[1], 0) / r.length;

test('scores can be made of tries, conversions and goals', () => {
  for (const format of ['sevens', 'fifteens'] as const) for (const { points, tries } of many(format, 'FRA', 'ITA', 80)) points.forEach((p, i) => { const more = p - tries[i] * 5; expect(more).toBeGreaterThanOrEqual(0); expect(Array.from({ length: tries[i] + 1 }, (_, c) => more - c * 2).some(rest => rest >= 0 && (format === 'sevens' ? rest === 0 : rest % 3 === 0)), `${p} from ${tries[i]}`).toBe(true); });
});
test('the stronger side wins more often, and far stronger ones nearly always', () => {
  for (const format of ['sevens', 'fifteens'] as const) for (const minutes of [5, 40]) { expect(share(many(format, 'IRE', 'NZL', minutes))).toBeGreaterThan(0.4); expect(share(many(format, 'IRE', 'NZL', minutes))).toBeLessThan(0.6); const ten = share(many(format, 'RSA', 'WAL', minutes)); expect(ten).toBeGreaterThan(0.62); expect(ten).toBeLessThan(0.92); expect(share(many(format, 'RSA', 'KEN', minutes))).toBeGreaterThan(0.95); }
});
test('they score as much as matches of that length do', () => {
  expect(total(many('fifteens', 'FRA', 'IRE', 80))).toBeGreaterThan(40); expect(total(many('fifteens', 'FRA', 'IRE', 80))).toBeLessThan(62); const ten = total(many('fifteens', 'FRA', 'IRE', 10)); expect(ten).toBeGreaterThan(18); expect(ten).toBeLessThan(32);
  const two = total(many('sevens', 'FRA', 'IRE', 2)); expect(two).toBeGreaterThan(12); expect(two).toBeLessThan(23); expect(Math.max(...many('fifteens', 'FRA', 'ASA', 80).map(r => r.points[0]))).toBeLessThan(170);
});
test('a match that needs a winner has one, and says who', () => { for (const format of ['sevens', 'fifteens'] as const) { const all = many(format, 'FRA', 'IRE', 2, true); expect(all.every(r => r.won === (r.points[0] > r.points[1] ? 0 : 1))).toBe(true); expect(many(format, 'FRA', 'IRE', 2).some(r => r.won === null)).toBe(true); } });
