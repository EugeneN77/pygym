import { beforeEach, expect, test } from 'vitest';
import { CUPS, type CupId } from '../../src/config/cups';
import type { Format } from '../../src/config/laws';
import { createCup, mine, record, type Cup, type Result } from '../../src/cup/cup';
import { cupKey, dropCup, keptCups, loadCup, saveCup } from '../../src/save/cups';
import { empty, withFullStorage, withoutStorage } from './helpers/store';

beforeEach(empty);
const won: Result = { points: [21, 7], tries: [3, 1], won: 0 }, lost: Result = { points: [0, 10], tries: [0, 1], won: 1 }, level: Result = { points: [7, 7], tries: [1, 1], won: null };
const start = (id: CupId, format: Format = CUPS[id].formats[0]): Cup => createCup({ id, format, nation: CUPS[id].groups.flat()[1], minutes: 5, difficulty: 'hard', seed: 77 });
const put = (id: CupId, value: unknown, format: Format = CUPS[id].formats[0]): void => { localStorage.setItem(cupKey(id, format), typeof value === 'string' ? value : JSON.stringify(value)); };

test.each(Object.keys(CUPS) as CupId[])('%s comes back as it was after every match', id => {
  const cup = start(id); expect(loadCup(id, cup.setup.format)).toBeNull(); expect(saveCup(cup)).toBe(true); expect(loadCup(id, cup.setup.format)).toEqual(cup);
  for (let n = 0, f = mine(cup); f; f = mine(cup), n++) { record(cup, n % 3 === 1 ? lost : n % 3 === 2 && !f.decides ? level : won); saveCup(cup); expect(loadCup(id, cup.setup.format)).toEqual(cup); }
  expect(cup.champion).not.toBeNull();
});
test('every tournament has a save of its own for each format, and one can be given up', () => {
  const sevens = start('atlas', 'sevens'), fifteens = start('atlas', 'fifteens'); record(sevens, won); saveCup(sevens); saveCup(fifteens); saveCup(start('condor'));
  expect(loadCup('atlas', 'sevens')).toEqual(sevens); expect(loadCup('atlas', 'fifteens')).toEqual(fifteens); expect(keptCups().map(c => `${c.plan.id} ${c.setup.format}`)).toEqual(['atlas fifteens', 'atlas sevens', 'condor fifteens']);
  dropCup('atlas', 'sevens'); expect(loadCup('atlas', 'sevens')).toBeNull(); expect(loadCup('atlas', 'fifteens')).not.toBeNull();
});
const GOOD = { v: 1, nation: 'IRE', minutes: 5, difficulty: 'hard', seed: 77, results: [[21, 7, 3, 1]] };
test('the good save that the bad ones are made of loads', () => { put('crownvale', GOOD); expect(loadCup('crownvale', 'fifteens')!.results).toEqual([won]); });
test.each([
  ['nothing', ''], ['half of it', '{"v":1,"nation":"IR'], ['null', 'null'], ['a list', []], ['another version', { ...GOOD, v: 2 }], ['a country that is not in it', { ...GOOD, nation: 'JPN' }], ['no country', { ...GOOD, nation: 'constructor' }],
  ['a length that is not offered', { ...GOOD, minutes: 7 }], ['an unknown level', { ...GOOD, difficulty: 'toString' }], ['no seed', { ...GOOD, seed: null }], ['a seed that is no whole number', { ...GOOD, seed: 1.5 }], ['no results', { ...GOOD, results: undefined }], ['a result that is none', { ...GOOD, results: [null] }],
  ['points below nothing', { ...GOOD, results: [[-5, 7, 0, 1]] }], ['points as text', { ...GOOD, results: [['21', 7, 3, 1]] }], ['more tries than points', { ...GOOD, results: [[7, 0, 3, 0]] }], ['too many results', { ...GOOD, results: Array(6).fill([21, 7, 3, 1]) }], ['far too many', { ...GOOD, results: Array(9999).fill([21, 7, 3, 1]) }],
])('a save with %s is no save, and no error', (_, value) => { put('crownvale', value); expect(loadCup('crownvale', 'fifteens')).toBeNull(); });
test('nor is a drawn final, or a format in which it is not played', () => { put('savanna', { ...GOOD, nation: 'KEN', results: [[7, 7, 1, 1]] }); expect(loadCup('savanna', 'fifteens')).toBeNull(); put('laurel', { ...GOOD, minutes: 5 }, 'fifteens'); expect(loadCup('laurel', 'fifteens')).toBeNull(); });
test('a phone that keeps nothing does not stop a tournament', () => { expect(withFullStorage(() => saveCup(start('atlas')))).toBe(false); expect(withoutStorage(() => { dropCup('atlas', 'sevens'); return [loadCup('atlas', 'sevens'), keptCups(), saveCup(start('atlas'))]; })).toEqual([null, [], false]); });
