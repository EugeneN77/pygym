import { expect, test } from 'vitest';
import { CUPS, type CupId } from '../../../src/config/cups';
import type { Nation } from '../../../src/config/nations';
import { createCup, mine, record, type Cup, type Result } from '../../../src/cup/cup';
import { bracketOf, finishOf, matchOf, nextName, resultOf, shownRounds, tabsOf } from '../../../src/cup/view';
import { createMatch, digest } from '../../../src/sim/match';

const won: Result = { points: [21, 7], tries: [3, 1], won: 0 }, lost: Result = { points: [0, 40], tries: [0, 5], won: 1 };
const start = (id: CupId, nation: Nation = CUPS[id].groups.flat()[0]): Cup => createCup({ id, format: CUPS[id].formats[0], nation, minutes: 5, difficulty: 'hard', seed: 5 });
const play = (cup: Cup, ...results: Result[]): Cup => { for (const r of results) record(cup, r); return cup; }, all = (cup: Cup, r: Result): Cup => { while (mine(cup)) record(cup, r); return cup; };
const ids = (cup: Cup): string => tabsOf(cup).tabs.map(t => t.name).join(' ');

test('what there is to see of each kind of tournament', () => {
  expect(ids(start('crownvale'))).toBe('Table Matches'); expect(ids(start('equator'))).toBe('Table Matches'); expect(ids(start('atlas'))).toBe('A B C D E F Matches Knockout'); expect(ids(start('coral'))).toBe('Pool A Pool B Matches Knockout');
  expect(ids(start('meridian'))).toBe('North South Matches'); expect(ids(start('savanna'))).toBe('Matches Knockout'); expect(ids(start('harbour'))).toBe('Tour Pool A Pool B Matches Knockout');
});
test('it opens on what matters now: the user\'s own pool, then the knockout, and the tour table when that is over', () => {
  const at = (cup: Cup): string => { const { tabs, first } = tabsOf(cup); return tabs.find(t => t.id === first)!.name; };
  expect(at(start('atlas', 'WAL'))).toBe('D'); expect(at(play(start('atlas', 'FRA'), won, won, won))).toBe('Knockout'); expect(at(start('savanna'))).toBe('Knockout'); expect(at(start('meridian', 'JPN'))).toBe('South'); expect(at(all(start('meridian', 'JPN'), won))).toBe('Matches');
  expect(at(start('equator', 'ZIM'))).toBe('Table'); expect(at(all(start('harbour'), won))).toBe('Tour'); expect(at(all(start('crownvale'), won))).toBe('Table');
});
test('the tree of the knockout has its places before anybody is in them', () => {
  const cup = start('atlas'); expect(bracketOf(cup).map(c => [c.name, c.fixtures.length])).toEqual([['Round of 16', 8], ['Quarter-finals', 4], ['Semi-finals', 2], ['Finals', 2]]); expect(bracketOf(cup).flatMap(c => c.fixtures).every(f => f === null)).toBe(true);
  play(cup, won, won, won); expect(bracketOf(cup)[0].fixtures.every(f => f !== null)).toBe(true); expect(bracketOf(cup)[1].fixtures.every(f => f === null)).toBe(true); expect(bracketOf(start('coral')).map(c => c.name)).toEqual(['Semi-finals', 'Finals']);
  const tour = start('harbour'); play(tour, won, won, won, won, won); expect(tour.leg).toBe(1); expect(bracketOf(tour).flatMap(c => c.fixtures).every(f => f === null)).toBe(true);
});
test('the last round and the next one stand side by side', () => {
  const cup = start('crownvale'); expect(shownRounds(cup).map(r => r.name)).toEqual(['Round 1']); play(cup, won); expect(shownRounds(cup).map(r => r.name)).toEqual(['Round 1', 'Round 2']); all(cup, won); expect(shownRounds(cup).map(r => r.name)).toEqual(['Round 4', 'Round 5']);
});
test('how it ended for the user, in words', () => {
  expect(finishOf(all(start('crownvale'), won))).toBe('You won'); expect(finishOf(all(start('crownvale'), lost))).toBe('You came 6th of 6'); expect(finishOf(play(start('savanna'), lost))).toBe('You went out in the quarter-finals');
  expect(finishOf(play(start('savanna'), won, won, lost))).toBe('You lost the final'); expect(finishOf(play(start('savanna'), won, lost, won))).toBe('You came 3rd'); expect(finishOf(play(start('savanna'), won, lost, lost))).toBe('You came 4th'); expect(finishOf(all(start('atlas', 'ESP'), lost))).toBe('You went out in the pools');
  expect(finishOf(all(start('meridian'), lost))).toBe('You came 12th of 12'); expect(finishOf(all(start('harbour', 'KEN'), lost))).toBe('You came 8th of 8'); expect(finishOf(play(start('atlas'), won, won, won, lost))).toBe('You went out in the round of 16');
});
test('every tournament has an end in words, whatever the user wins and loses on the way', () => {
  const ways: Result[][] = []; for (let first = 0; first <= 5; first++) for (const rest of [[won, won], [won, lost], [lost, won], [lost, lost]]) ways.push([...Array<Result>(first).fill(won), ...rest]);
  for (const id of Object.keys(CUPS) as CupId[]) for (const format of CUPS[id].formats) for (const nation of CUPS[id].groups.flat().filter((_, i) => i % 3 === 0)) for (const way of ways) {
    const cup = createCup({ id, format, nation, minutes: 5, difficulty: 'hard', seed: 5 }); for (let i = 0; mine(cup); i++) record(cup, way[i % way.length]); expect(finishOf(cup), `${id} ${format} ${nation}`).toMatch(/^You (won|lost the final|came \d+(st|nd|rd|th)( of \d+)?|went out in the [a-z0-9 -]+)$/);
  }
});
test('pools of three have an order too', () => { expect(finishOf(play(start('coral', 'FIJ'), won, won, lost, lost))).toBe('You came 4th'); expect(finishOf(play(start('coral', 'FIJ'), won, won, lost, won))).toBe('You came 3rd'); expect(finishOf(play(start('coral', 'FIJ'), won, won, won, lost))).toBe('You lost the final'); });
test('the next match has a name', () => { const cup = start('savanna'); expect(nextName(cup)).toBe('Quarter-final'); play(cup, won); expect(nextName(cup)).toBe('Semi-final'); play(cup, won); expect(nextName(cup)).toBe('Final'); expect(nextName(start('harbour'))).toBe('Pool round 1'); });
test('the match in the stadium is the user\'s next one, with extra time where somebody has to win', () => {
  const cup = start('crownvale', 'ITA'), f = mine(cup)!, m = matchOf(cup, 9); expect(m).toMatchObject({ seed: 9, format: 'fifteens', minutes: 5, difficulty: 'hard', nation: 'ITA', against: f.a === 'ITA' ? f.b : f.a, autoplay: false }); expect(m.decides).toBeUndefined(); expect(matchOf(start('savanna'), 9).decides).toBe(true);
  const kicks = matchOf(cup, 9).userKicks; play(cup, won); expect(matchOf(cup, 9).userKicks).toBe(!kicks); all(cup, won); expect(matchOf(cup, 9).nation).toBe('ITA'); expect(matchOf(cup, 9).against).not.toBe('ITA');
});
test('what a match comes to', () => { const m = createMatch(matchOf(start('savanna'), 9)); expect(digest(m.state)).toBeTruthy(); m.state.score = [12, 15]; m.state.stats.tries = [2, 1]; expect(resultOf(m.state)).toEqual({ points: [12, 15], tries: [2, 1], won: 1 }); m.state.score = [12, 12]; expect(resultOf(m.state).won).toBeNull(); });
