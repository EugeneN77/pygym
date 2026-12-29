import { expect, test } from 'vitest';
import { COUNTRIES } from '../../../src/config/nations';
import { isLineup, positionOf, rosterOf, squadOf, usualLineup } from '../../../src/sim/squads';
import { createMatch } from '../../../src/sim/match';
import { play, SETUP } from './drive';

const RATINGS = ['pace', 'tackle', 'punt', 'goal'] as const;
test('ratings stay between 30 and 99 and never rise down the ranking', () => {
  for (const format of ['sevens', 'fifteens'] as const) for (let i = 0; i < COUNTRIES.length; i++) {
    const squad = rosterOf(COUNTRIES[i].code, format, null), above = rosterOf(COUNTRIES[Math.max(0, i - 1)].code, format, null);
    squad.forEach((p, n) => { for (const r of RATINGS) { expect(p[r], `${COUNTRIES[i].name} ${p.shirt} ${r}`).toBeGreaterThanOrEqual(30); expect(p[r]).toBeLessThanOrEqual(99); expect(p[r], `${COUNTRIES[i].name} ${p.shirt} ${r}`).toBeLessThanOrEqual(above[n][r]); } });
  }
});
test('the best four are as good as South Africa always was, and the last are far behind', () => {
  const ten = (code: Parameters<typeof squadOf>[0]) => squadOf(code, 'fifteens', null)[9]; expect(ten('RSA')).toMatchObject({ pace: 82, tackle: 64, punt: 88, goal: 90 });
  for (const code of ['FRA', 'IRE', 'NZL'] as const) expect({ ...ten(code), name: '' }).toEqual({ ...ten('RSA'), name: '' }); expect(ten('ASA').goal).toBeLessThan(70); expect(ten('ASA').pace).toBeLessThan(ten('JPN').pace);
});

test.each([['sevens', 7, 5], ['fifteens', 15, 8]] as const)('%s: %i run on and %i sit on the bench, every shirt once', (format, on, bench) => {
  for (const nation of ['RSA', 'NZL', 'JPN'] as const) {
    const all = rosterOf(nation, format, null); expect(all).toHaveLength(on + bench); expect(new Set(all.map(p => p.shirt)).size).toBe(on + bench); expect(all.slice(0, on)).toEqual(squadOf(nation, format, null)); expect(usualLineup(format)).toEqual(all.slice(0, on).map(p => p.shirt));
    if (nation !== 'JPN') expect(new Set(all.map(p => p.name)).size).toBe(on + bench); for (const p of all) { expect(p.build).toBeWithin(0, 5); expect(positionOf(p.shirt)).toMatch(/^[A-Z][a-z]/); }
  }
  // They are good, but not better than those who usually run on.
  const mean = (list: readonly { pace: number; tackle: number }[]): number => list.reduce((s, p) => s + p.pace + p.tackle, 0) / list.length, all = rosterOf('RSA', format, null); expect(mean(all.slice(on))).toBeLessThan(mean(all.slice(0, on))); expect(mean(all.slice(on))).toBeGreaterThan(mean(all.slice(0, on)) - 12);
});
test('somebody whose name no sheet has wears their position, and never an invented name among real ones', () => { const sheet = Array.from({ length: 15 }, (_, i) => `REAL ${i}`), bench = rosterOf('RSA', 'fifteens', { RSA: sheet }).slice(15); expect(bench.map(p => p.name)).toEqual(['HOOKER', 'PROP', 'PROP', 'LOCK', 'LOOSE FORWARD', 'SCRUM-HALF', 'FLY-HALF', 'OUTSIDE BACK']); expect(rosterOf('RSA', 'fifteens', { RSA: [...sheet, 'REAL 16'] })[15].name).toBe('REAL 16'); });
test('a line-up puts people in places, with what they can do, while the rules go on asking for the places', () => {
  const lineup = usualLineup('fifteens').map(n => (n === 2 ? 16 : n === 10 ? 15 : n === 15 ? 10 : n)), roster = rosterOf('RSA', 'fifteens'), of = (shirt: number) => roster.find(p => p.shirt === shirt)!, m = createMatch({ ...SETUP, format: 'fifteens', lineup });
  expect(m.squads[0].map(p => p.shirt)).toEqual(lineup); expect(m.state.players.slice(0, 15).map(p => p.shirt)).toEqual(usualLineup('fifteens')); for (const [place, shirt] of [[1, 16], [9, 15], [14, 10]]) { const { pace, tackle, punt, goal, build } = of(shirt); expect(m.state.players[place]).toMatchObject({ pace, tackle, punt, goal, build }); expect(m.squads[0][place].name).toBe(of(shirt).name); }
  expect(m.squads[1].map(p => p.shirt)).toEqual(usualLineup('fifteens')); expect(m.bench.map(p => p.shirt)).toEqual([2, 17, 18, 19, 20, 21, 22, 23]); play(m, 20, { x: 0.3, y: 1 });
});
test.each([['too few', [9, 10, 11]], ['one twice', [9, 9, 11, 12, 13, 14, 15]], ['one who is not there', [9, 10, 11, 12, 13, 14, 99]], ['nonsense', ['a', null, 11, 12, 13, 14, 15]], ['nothing', undefined], ['text', 'sevens!']])('a line-up with %s gives the usual one', (_, lineup) => {
  expect(isLineup('sevens', lineup)).toBe(false); expect(createMatch({ ...SETUP, lineup: lineup as number[] }).squads[0].map(p => p.shirt)).toEqual(usualLineup('sevens'));
});
