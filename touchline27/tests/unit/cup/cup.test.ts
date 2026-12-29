import { expect, test } from 'vitest';
import { CUPS, type CupId } from '../../../src/config/cups';
import { COUNTRIES, type Nation } from '../../../src/config/nations';
import { createCup, mine, overall, record, standsAt, type Cup, type Fixture, type Result } from '../../../src/cup/cup';
import { tableOf } from '../../../src/cup/table';

const won: Result = { points: [21, 7], tries: [3, 1], won: 0 }, lost: Result = { points: [7, 21], tries: [1, 3], won: 1 };
const IDS = Object.keys(CUPS) as CupId[], teams = (id: CupId): Nation[] => CUPS[id].groups.flat();
/** Plays the user's matches one after another, and says how many there were. */
function through(cup: Cup, result: (f: Fixture, n: number) => Result): number { let n = 0; for (let f = mine(cup); f; f = mine(cup)) { record(cup, result(f, n++)); expect(n).toBeLessThan(60); } return n; }
const start = (id: CupId, nation = teams(id)[0], seed = 5): Cup => createCup({ id, format: CUPS[id].formats[0], nation, minutes: 2, difficulty: 'medium', seed });

test('the twelve have the teams that the design names, all of them in the ranking and none twice', () => {
  expect(IDS).toHaveLength(12); const sizes = Object.fromEntries(IDS.map(id => [id, teams(id).length])); expect(sizes).toEqual({ atlas: 24, crownvale: 6, crosswind: 4, meridian: 12, equator: 12, coral: 6, amber: 8, savanna: 8, monsoon: 4, condor: 4, laurel: 12, harbour: 8 });
  for (const id of IDS) { expect(new Set(teams(id)).size).toBe(teams(id).length); for (const t of teams(id)) expect(COUNTRIES.some(c => c.code === t), t).toBe(true); }
  expect(new Set(teams('atlas'))).toEqual(new Set(COUNTRIES.slice(0, 24).map(c => c.code))); expect(CUPS.laurel.formats).toEqual(['sevens']); expect(CUPS.harbour.formats).toEqual(['sevens']); expect(CUPS.atlas.formats).toEqual(['fifteens', 'sevens']);
});
test.each([['crownvale', 15, 5], ['crosswind', 12, 6], ['monsoon', 6, 3], ['condor', 6, 3], ['meridian', 42, 7], ['equator', 36, 6], ['savanna', 8, 3], ['coral', 10, 5], ['amber', 16, 5], ['atlas', 52, 7], ['laurel', 26, 6], ['harbour', 96, 30]] as const)('%s has %i matches in %i rounds', (id, matches, rounds) => {
  const cup = start(id); through(cup, () => won); expect(cup.rounds.flatMap(r => r.fixtures)).toHaveLength(matches); expect(cup.rounds).toHaveLength(rounds);
  for (const r of cup.rounds) { const all = r.fixtures.flatMap(f => [f.a, f.b]); expect(new Set(all).size, r.name).toBe(all.length); expect(r.fixtures.every(f => f.result)).toBe(true); }
});
test('everybody in a group meets everybody else once, and twice in Crosswind', () => {
  const met = (id: CupId): Map<string, number> => { const cup = start(id), n = new Map<string, number>(); through(cup, () => won); for (const r of cup.rounds.filter(r => r.stage === 'pool' && r.leg === 0)) for (const f of r.fixtures) { const key = [f.a, f.b].sort().join(); n.set(key, (n.get(key) ?? 0) + 1); } return n; };
  expect([...met('crownvale').values()]).toEqual(Array(15).fill(1)); expect([...met('crosswind').values()]).toEqual(Array(6).fill(2)); expect([...met('atlas').values()]).toEqual(Array(36).fill(1));
  const [north, south] = CUPS.meridian.groups; for (const key of met('meridian').keys()) { const [a, b] = key.split(',') as Nation[]; expect(north.includes(a) !== north.includes(b)).toBe(true); } expect(south).toHaveLength(6); expect(met('meridian').size).toBe(36);
});
test('whoever wins everything is champion, and whoever loses everything is not, but somebody is', () => {
  for (const id of IDS) for (const format of CUPS[id].formats) for (const nation of [teams(id)[0], teams(id).at(-1)!, teams(id)[1]]) {
    const best = createCup({ id, format, nation, minutes: 2, difficulty: 'medium', seed: 3 }); expect(through(best, () => won), id).toBeGreaterThan(2); expect(best.champion, `${id} ${nation}`).toBe(nation); expect(mine(best)).toBeNull();
    const worst = createCup({ id, format, nation, minutes: 2, difficulty: 'medium', seed: 3 }); expect(through(worst, () => lost)).toBeGreaterThan(0); expect(worst.champion).not.toBe(nation); expect(teams(id)).toContain(worst.champion);
  }
});
test('the same seed and the same results give the same tournament, and another seed another one', () => {
  const play = (seed: number): Cup => { const cup = start('atlas', 'JPN', seed); through(cup, (_, n) => (n % 2 ? won : lost)); return cup; }; expect(play(5)).toEqual(play(5)); expect(play(5).rounds).not.toEqual(play(6).rounds);
});
test('nobody meets a team of their own pool in the first round of the knockout, and the best meet late', () => {
  for (let seed = 1; seed <= 40; seed++) for (const id of ['atlas', 'laurel', 'coral', 'amber'] as const) {
    const cup = start(id, teams(id)[3], seed); through(cup, (_, n) => (n % 3 ? won : lost)); const first = cup.rounds.find(r => r.stage === 'knockout')!, pool = (n: Nation): number => CUPS[id].groups.findIndex(g => g.includes(n));
    for (const f of first.fixtures) expect(pool(f.a), `${id} ${seed}: ${f.a} ${f.b}`).not.toBe(pool(f.b));
    const heads = CUPS[id].groups.map((_, g) => tableOf(cup, g)[0].nation), sides = [first.fixtures.slice(0, first.fixtures.length / 2), first.fixtures.slice(first.fixtures.length / 2)].map(h => h.flatMap(f => [f.a, f.b]).filter(n => heads.includes(n)).length); expect(Math.abs(sides[0] - sides[1])).toBeLessThanOrEqual(1);
  }
});
test('sixteen of the twenty-four go on: the top two of every pool and the four best thirds', () => {
  const cup = start('atlas', 'ESP'); through(cup, () => lost); const on = cup.rounds.find(r => r.stage === 'knockout')!.fixtures.flatMap(f => [f.a, f.b]), tables = CUPS.atlas.groups.map((_, g) => tableOf(cup, g));
  for (const t of tables) { expect(on).toContain(t[0].nation); expect(on).toContain(t[1].nation); expect(on).not.toContain(t[3].nation); }
  const thirds = tables.map(t => t[2]), least = Math.min(...thirds.filter(r => on.includes(r.nation)).map(r => r.points)); expect(on).toHaveLength(16); for (const r of thirds) if (!on.includes(r.nation)) expect(r.points).toBeLessThanOrEqual(least);
});
test('rounds, and matches that cannot end in a draw', () => {
  const cup = start('atlas'); expect(mine(cup)).toMatchObject({ a: 'FRA', decides: false }); through(cup, () => won); expect(cup.rounds.map(r => r.name)).toEqual(['Pool round 1', 'Pool round 2', 'Pool round 3', 'Round of 16', 'Quarter-finals', 'Semi-finals', 'Finals']);
  const last = cup.rounds.at(-1)!; expect(last.fixtures.map(f => f.name)).toEqual(['Bronze match', 'Final']); for (const r of cup.rounds) for (const f of r.fixtures) { expect(f.decides).toBe(r.stage !== 'pool'); if (f.decides) expect(f.result!.won).not.toBeNull(); }
  const places = start('meridian'); through(places, () => won); expect(places.rounds.at(-1)!.fixtures.map(f => f.name)).toEqual(['11th place', '9th place', '7th place', '5th place', 'Bronze match', 'Final']);
});
test('a round without a match for the user is played without them', () => { const cup = start('coral', 'FIJ'); expect(through(cup, () => won)).toBe(4); expect(cup.champion).toBe('FIJ'); });
test('what the user has done stands with their own side first, whichever side they were', () => {
  const cup = start('crownvale', 'ITA'); let as = [0, 0]; through(cup, f => { as[f.a === 'ITA' ? 0 : 1]++; return won; }); expect(as[0]).toBeGreaterThan(0); expect(as[1]).toBeGreaterThan(0);
  expect(tableOf(cup, 0)[0]).toMatchObject({ nation: 'ITA', played: 5, won: 5, lost: 0, diff: 70, tries: 15 });
});
test('the tour gives points for every place, and the most points win it', () => {
  const cup = start('harbour', 'KEN'); through(cup, () => won); const all = overall(cup); expect(all[0]).toMatchObject({ nation: 'KEN', points: 120, wins: 6 }); expect(all.reduce((s, r) => s + r.points, 0)).toBe(6 * (20 + 18 + 16 + 14 + 12 + 10 + 8 + 6));
  const half = start('harbour', 'KEN'); for (let i = 0; i < 5; i++) record(half, won); expect(half.leg).toBe(1); expect(overall(half)[0]).toMatchObject({ nation: 'KEN', points: 20 }); expect(mine(half)).not.toBeNull();
});
test('it says how far the user is', () => {
  const cup = start('atlas'); expect(standsAt(cup)).toBe('Pool round 1'); record(cup, won); expect(standsAt(cup)).toBe('Pool round 2'); through(cup, () => won); expect(standsAt(cup)).toBe('Won');
  const out = start('savanna', 'CIV'); record(out, lost); expect(standsAt(out)).toMatch(/^Won by [A-Z]/); const tour = start('harbour', 'KEN'); expect(standsAt(tour)).toMatch(/^Leg 1 of 6, Pool round 1$/);
});
