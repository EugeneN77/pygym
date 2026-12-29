import { expect, test } from 'vitest';
import { rowsOf } from '../../../src/cup/table';
import type { Fixture, Result } from '../../../src/cup/cup';
import type { Nation } from '../../../src/config/nations';

const f = (a: Nation, b: Nation, points: [number, number], tries: [number, number]): Fixture => ({ a, b, name: '', group: 0, decides: false, result: { points, tries, won: points[0] === points[1] ? null : points[0] > points[1] ? 0 : 1 } satisfies Result });
const points = (list: Fixture[], bonus: 'four' | 'threeMore' = 'four', slam = 0): Record<string, number> => Object.fromEntries(rowsOf([...new Set(list.flatMap(x => [x.a, x.b]))], list, bonus, slam).map(r => [r.nation, r.points]));

test('four for a win, two for a draw, one for losing by seven or fewer', () => {
  expect(points([f('FRA', 'WAL', [20, 13], [2, 1])])).toEqual({ FRA: 4, WAL: 1 }); expect(points([f('FRA', 'WAL', [20, 12], [2, 1])])).toEqual({ FRA: 4, WAL: 0 }); expect(points([f('FRA', 'WAL', [15, 15], [2, 1])])).toEqual({ FRA: 2, WAL: 2 });
});
test('one for four tries, whoever wins', () => { expect(points([f('FRA', 'WAL', [30, 24], [4, 4])])).toEqual({ FRA: 5, WAL: 2 }); expect(points([f('FRA', 'WAL', [30, 0], [3, 0])])).toEqual({ FRA: 4, WAL: 0 }); });
test('in Crosswind it takes three tries more than the others', () => { expect(points([f('RSA', 'NZL', [30, 24], [4, 4])], 'threeMore')).toEqual({ RSA: 4, NZL: 1 }); expect(points([f('RSA', 'NZL', [30, 10], [4, 1])], 'threeMore')).toEqual({ RSA: 5, NZL: 0 }); });
test('winning all matches of a full round is worth three more', () => {
  const all = [f('IRE', 'WAL', [20, 3], [2, 0]), f('ITA', 'IRE', [3, 20], [0, 2]), f('WAL', 'ITA', [20, 3], [2, 0])]; expect(points(all, 'four', 3)).toEqual({ IRE: 11, WAL: 4, ITA: 0 }); expect(points([...all, { ...f('IRE', 'FRA', [0, 0], [0, 0]), result: null }], 'four', 3).IRE).toBe(8);
});
test('level on points, the difference counts, then tries, then the ranking', () => {
  const order = (list: Fixture[]): string[] => rowsOf(['WAL', 'FRA', 'ITA', 'SCO'], list, 'four', 0).map(r => r.nation);
  expect(order([f('WAL', 'FRA', [20, 3], [2, 0]), f('ITA', 'SCO', [30, 3], [2, 0])]).slice(0, 2)).toEqual(['ITA', 'WAL']); expect(order([f('WAL', 'FRA', [20, 3], [1, 0]), f('ITA', 'SCO', [20, 3], [2, 0])]).slice(0, 2)).toEqual(['ITA', 'WAL']);
  expect(order([])).toEqual(['FRA', 'SCO', 'WAL', 'ITA']);
});
