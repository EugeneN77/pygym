import { beforeEach, expect, test } from 'vitest';
import { usualLineup } from '../../src/sim/squads';
import { loadLineup, saveLineup } from '../../src/save/lineups';
import { empty, withFullStorage, withoutStorage } from './helpers/store';

const KEY = 'tl27.teams';
const swapped = (format: 'sevens' | 'fifteens', place: number, shirt: number): number[] => usualLineup(format).map((s, i) => (i === place ? shirt : s));
beforeEach(empty);

test('every country has a team of its own in each format', () => {
  const xv = swapped('fifteens', 9, 22), vii = swapped('sevens', 1, 22); saveLineup('fifteens', 'RSA', xv); saveLineup('sevens', 'RSA', vii); saveLineup('fifteens', 'NZL', swapped('fifteens', 0, 17));
  expect(loadLineup('fifteens', 'RSA')).toEqual(xv); expect(loadLineup('sevens', 'RSA')).toEqual(vii); expect(loadLineup('fifteens', 'NZL')![0]).toBe(17); expect(loadLineup('sevens', 'NZL')).toBeNull();
});
test('the default team leaves nothing behind, and the others alone', () => {
  saveLineup('fifteens', 'RSA', swapped('fifteens', 9, 22)); saveLineup('fifteens', 'FRA', swapped('fifteens', 9, 22)); saveLineup('fifteens', 'RSA', null); expect(loadLineup('fifteens', 'RSA')).toBeNull(); expect(loadLineup('fifteens', 'FRA')).not.toBeNull();
  saveLineup('fifteens', 'FRA', usualLineup('fifteens')); expect(localStorage.getItem(KEY)).toBeNull();
});
test.each([['not JSON', '{'], ['a list', '[1]'], ['nothing', 'null'], ['a word', '{"fifteens.RSA":"x"}'], ['too few', '{"fifteens.RSA":[1,2,3]}'], ['somebody twice', JSON.stringify({ 'fifteens.RSA': swapped('fifteens', 9, 9) })], ['somebody unknown', JSON.stringify({ 'fifteens.RSA': swapped('fifteens', 9, 99) })]])('%s gives the default team', (_, kept) => { localStorage.setItem(KEY, kept); expect(loadLineup('fifteens', 'RSA')).toBeNull(); });
test('a damaged save can be written over', () => { localStorage.setItem(KEY, '[1]'); expect(saveLineup('sevens', 'RSA', swapped('sevens', 1, 22))).toBe(true); expect(loadLineup('sevens', 'RSA')![1]).toBe(22); });
test('a phone that will not keep it does not stop the game', () => { expect(withFullStorage(() => saveLineup('sevens', 'RSA', swapped('sevens', 1, 22)))).toBe(false); expect(withoutStorage(() => [saveLineup('sevens', 'RSA', null), loadLineup('sevens', 'RSA')])).toEqual([false, null]); });
