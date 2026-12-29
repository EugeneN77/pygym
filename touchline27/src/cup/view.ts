/** What a tournament shows of itself, and how a match in the stadium fits into it. */
import type { MatchSetup, MatchState } from '../sim/types';
import { mine, NAMES, order, overall, type Cup, type Fixture, type Result, type Round } from './cup';
import { tableOf } from './table';

/** A page of a tournament: the tour over all cities, a pool by its number, matches or the knockout. */
export interface Tab { id: 'tour' | 'matches' | 'knockout' | number; name: string }
export function tabsOf(cup: Cup): { tabs: Tab[]; /** What matters now. */ first: Tab['id'] } {
  const { plan, champion, rounds, at, leg, groups, setup: { nation } } = cup, tabs: Tab[] = [], many = plan.groups.length > 1, one = plan.play === 'across' && plan.then === 'table';
  if (plan.legs) tabs.push({ id: 'tour', name: 'Tour' });
  if (one || !many && plan.play !== 'none') tabs.push({ id: 0, name: 'Table' });
  else if (many) plan.groups.forEach((_, id) => { const letter = String.fromCharCode(65 + id); tabs.push({ id, name: plan.names?.[id] ?? (plan.groups.length > 4 ? letter : `Pool ${letter}`) }); });
  tabs.push({ id: 'matches', name: 'Matches' }); if (plan.then === 'knockout') tabs.push({ id: 'knockout', name: 'Knockout' });
  const { stage } = rounds[at], own = one ? 0 : groups[leg].findIndex(g => g.includes(nation));
  return { tabs, first: champion && plan.legs ? 'tour' : stage === 'knockout' ? 'knockout' : stage === 'places' ? 'matches' : own };
}
/** The rounds of the knockout in this city. Places that nobody has reached yet are null. */
export function bracketOf({ plan, rounds, leg }: Cup): { name: string; fixtures: (Fixture | null)[] }[] {
  const { each, best } = plan.through!, columns = [];
  for (let n = (each * plan.groups.length + best) / 2; n >= 1; n /= 2) { const name = NAMES[n], round = rounds.find(r => r.stage === 'knockout' && r.leg === leg && r.name === name); columns.push({ name, fixtures: round?.fixtures ?? Array<null>(Math.max(2, n)).fill(null) }); }
  return columns;
}
/** The round that is over and the one that comes, or the last two. */
export const shownRounds = ({ rounds, at }: Cup): Round[] => rounds.slice(Math.max(0, at - 1), at + 1);

const nth = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** How it ended for the user. */
export function finishOf(cup: Cup): string {
  const { plan, champion, rounds, setup: { nation } } = cup, size = plan.groups.flat().length; if (champion === nation) return 'You won';
  if (plan.legs) return `You came ${nth(overall(cup).findIndex(r => r.nation === nation) + 1)} of ${size}`;
  if (plan.then === 'table') return `You came ${nth(tableOf(cup, 0).findIndex(r => r.nation === nation) + 1)} of ${size}`;
  const last = rounds.findLast(r => r.fixtures.some(f => f.a === nation || f.b === nation))!, f = last.fixtures.find(x => x.a === nation || x.b === nation)!;
  if (plan.then === 'places') return `You came ${nth((last.fixtures.length - 1 - last.fixtures.indexOf(f)) * 2 + ((f.a === nation) === (f.result!.won === 0) ? 1 : 2))} of ${size}`;
  if (last.stage === 'pool') return 'You went out in the pools'; if (last.name !== NAMES[1]) return `You went out in the ${last.name.toLowerCase()}`;
  const place = order(cup, 0)!.indexOf(nation) + 1; return place === 2 ? 'You lost the final' : `You came ${nth(place)}`;
}
/** What the user's next match is called. */
export function nextName(cup: Cup): string { const f = mine(cup)!, { name } = cup.rounds[cup.at]; return f.name || (f.decides ? name.replace(/s$/, '') : name); }

/** The user's next match, or after the end their last one again. They take turns at kicking off first. */
export function matchOf(cup: Cup, seed: number): MatchSetup {
  const { format, minutes, difficulty, nation } = cup.setup, { a, b, decides } = mine(cup) ?? cup.rounds.flatMap(r => r.fixtures).findLast(f => f.a === nation || f.b === nation)!;
  return { seed, format, minutes, difficulty, nation, against: a === nation ? b : a, userKicks: (cup.setup.seed + cup.results.length) % 2 === 0, autoplay: false, ...(decides ? { decides } : {}) };
}
export function resultOf({ score: [a, b], stats: { tries } }: MatchState): Result { return { points: [a, b], tries: [tries[0], tries[1]], won: a === b ? null : a > b ? 0 : 1 }; }
