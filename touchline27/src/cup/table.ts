/** Tables of a tournament: who has how many points, and who stands above whom. */
import { tablePoints } from '../config/cups';
import { COUNTRIES, type Nation } from '../config/nations';
import type { Cup, Fixture } from './cup';

export interface Row { nation: Nation; played: number; won: number; drawn: number; lost: number; /** Points scored less points conceded. */ diff: number; tries: number; points: number }
const RANK = new Map(COUNTRIES.map((c, i) => [c.code, i]));
/** The place in the ranking of countries, the best 0. */
export const rankOf = (nation: Nation): number => RANK.get(nation)!;
export const byRow = (a: Row, b: Row): number => b.points - a.points || b.diff - a.diff || b.tries - a.tries || rankOf(a.nation) - rankOf(b.nation);

/** The table of these teams after what has been played of these matches, best first. */
export function rowsOf(teams: readonly Nation[], fixtures: readonly Fixture[], tryBonus: 'four' | 'threeMore', slam: number): Row[] {
  const rows = new Map(teams.map(nation => [nation, { nation, played: 0, won: 0, drawn: 0, lost: 0, diff: 0, tries: 0, points: 0 } satisfies Row as Row]));
  for (const { a, b, result } of fixtures) if (result) [a, b].forEach((nation, i) => {
    const row = rows.get(nation); if (!row) return;
    const by = result.points[i] - result.points[1 - i], tries = result.tries[i]; row.played++; row.diff += by; row.tries += tries;
    if (by > 0) { row.won++; row.points += tablePoints.win; } else if (by === 0) { row.drawn++; row.points += tablePoints.draw; } else { row.lost++; if (-by <= tablePoints.within) row.points += tablePoints.close; }
    if (tryBonus === 'four' ? tries >= tablePoints.tries : by > 0 && tries - result.tries[1 - i] >= tablePoints.more) row.points += tablePoints.bonus;
  });
  const all = [...rows.values()]; if (slam) for (const row of all) if (row.won === fixtures.filter(f => f.a === row.nation || f.b === row.nation).length && row.won > 1) row.points += slam;
  return all.sort(byRow);
}
/** The table of one group, or of all together where they play for one. On a tour it is that of a city, the latest if none is named. */
export function tableOf(cup: Cup, group: number, leg = cup.leg): Row[] {
  const { plan } = cup, one = plan.play === 'across' && plan.then === 'table', teams = one ? cup.groups[leg].flat() : cup.groups[leg][group];
  return rowsOf(teams, cup.rounds.filter(r => r.stage === 'pool' && r.leg === leg).flatMap(r => r.fixtures).filter(f => teams.includes(f.a) || teams.includes(f.b)), plan.tryBonus, plan.slam);
}
