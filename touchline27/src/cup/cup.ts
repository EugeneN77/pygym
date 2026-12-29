/** A tournament. It is worked out anew from a seed and the user's own results, so that a save is no more than those. */
import { CUPS, TOUR_POINTS, type CupId, type CupPlan } from '../config/cups';
import type { Format } from '../config/laws';
import { country, type Nation } from '../config/nations';
import type { Difficulty } from '../config/skill';
import { createRng } from '../core/rng';
import { across, bracket, roundRobin } from './draw';
import { guess } from './guess';
import { byRow, rankOf, tableOf, type Row } from './table';

/** Points and tries of both sides, and which of them won, or null after a draw. */
export interface Result { points: [number, number]; tries: [number, number]; won: 0 | 1 | null }
export interface Fixture { a: Nation; b: Nation; /** What is at stake in a knockout. */ name: string; group: number; /** It has to have a winner. */ decides: boolean; result: Result | null }
export interface Round { name: string; stage: 'pool' | 'places' | 'knockout'; leg: number; fixtures: Fixture[] }
export interface CupSetup { id: CupId; format: Format; nation: Nation; /** How long every match is, and how good the others are. They stay the same to the end. */ minutes: number; difficulty: Difficulty; seed: number }
export interface Cup {
  readonly plan: CupPlan; readonly setup: CupSetup;
  /** Who is in which pool, for every city of a tour. */
  readonly groups: Nation[][][];
  readonly rounds: Round[];
  /** The round that is on, and the city. */
  at: number; leg: number;
  /** What the user has done, their own side first. */
  readonly results: Result[];
  champion: Nation | null;
}
export const NAMES: Readonly<Record<number, string>> = { 8: 'Round of 16', 4: 'Quarter-finals', 2: 'Semi-finals', 1: 'Finals' }, PLACES = ['Final', 'Bronze match', '5th place', '7th place', '9th place', '11th place'];
const turned = ({ points, tries, won }: Result): Result => ({ points: [points[1], points[0]], tries: [tries[1], tries[0]], won: won === null ? null : won ? 0 : 1 });
export const winner = ({ a, b, result }: Fixture): Nation => (result!.won ? b : a), loser = ({ a, b, result }: Fixture): Nation => (result!.won ? a : b);

export function createCup(setup: CupSetup): Cup {
  const plan = CUPS[setup.id], cup: Cup = { plan, setup, groups: [], rounds: [], at: 0, leg: 0, results: [], champion: null };
  open(cup); go(cup); return cup;
}

const add = (cup: Cup, name: string, stage: Round['stage'], pairs: readonly (readonly [Nation, Nation])[], names: readonly string[] = [], groupOf: (n: Nation) => number = () => 0): void => {
  cup.rounds.push({ name, stage, leg: cup.leg, fixtures: pairs.map(([a, b], i) => ({ a, b, name: names[i] ?? '', group: groupOf(a), decides: stage !== 'pool', result: null })) });
};
/** Draws the pools and their matches. In every city of a tour the best so far are kept apart. */
function open(cup: Cup): void {
  const { plan, leg } = cup, seeds = overall(cup).map(r => r.nation), groups = leg === 0 ? plan.groups.map(g => [...g]) : plan.groups.map((g, i) => g.map((_, k) => seeds[k * plan.groups.length + (k % 2 ? plan.groups.length - 1 - i : i)]));
  cup.groups.push(groups); const groupOf = (n: Nation): number => groups.findIndex(g => g.includes(n));
  if (plan.play === 'none') { knockOut(cup, groups[0]); return; }
  const once = plan.play === 'across' ? [across(groups[0], groups[1])] : groups.map(g => roundRobin(g)), rounds = once[0].map((_, r) => once.flatMap(g => g[r]));
  const all = plan.play === 'twice' ? [...rounds, ...rounds.map(r => r.map(([a, b]) => [b, a] as [Nation, Nation]))] : rounds, name = plan.groups.length > 1 && plan.play === 'group' ? 'Pool round' : 'Round';
  all.forEach((pairs, r) => add(cup, `${name} ${r + 1}`, 'pool', pairs, [], groupOf));
}
/** The first round of a knockout for these teams, the best first. */
function knockOut(cup: Cup, teams: readonly Nation[]): void {
  const groups = cup.groups[cup.leg], pairs = bracket(teams, n => (cup.plan.play === 'none' ? rankOf(n) : groups.findIndex(g => g.includes(n)))); add(cup, NAMES[pairs.length], 'knockout', pairs);
}
/** Those who go through: winners of the pools first, then the seconds, then the best of the next, each of them by what they have done. */
function through({ plan, groups, leg }: Cup, tables: readonly Row[][]): Nation[] {
  const { each, best } = plan.through!, line = (n: number): Row[] => tables.map(t => t[n]).sort(byRow);
  return groups[leg].length ? [...Array.from({ length: each }, (_, n) => line(n)).flat(), ...(best ? line(each).slice(0, best) : [])].map(r => r.nation) : [];
}

/** What comes after the last round there is. False if that was the end. */
function next(cup: Cup): boolean {
  const { plan, rounds, leg } = cup, last = rounds.at(-1)!, tables = (): Row[][] => cup.groups[leg].map((_, g) => tableOf(cup, g));
  if (last.stage === 'pool') {
    if (plan.then === 'table') { cup.champion = tableOf(cup, 0)[0].nation; return false; }
    if (plan.then === 'knockout') { knockOut(cup, through(cup, tables())); return true; }
    const [north, south] = tables(), pairs = north.map((r, i) => [r.nation, south[i].nation] as const).reverse(); add(cup, 'Finals', 'places', pairs, PLACES.slice(0, pairs.length).reverse()); return true;
  }
  if (last.fixtures.length > 2 && last.stage === 'knockout' || last.name === NAMES[2]) {
    const on = last.fixtures.map(winner), pairs = Array.from({ length: on.length / 2 }, (_, i) => [on[i * 2], on[i * 2 + 1]] as const);
    if (pairs.length > 1) add(cup, NAMES[pairs.length], 'knockout', pairs); else add(cup, NAMES[1], 'knockout', [last.fixtures.map(loser) as [Nation, Nation], pairs[0]], [PLACES[1], PLACES[0]]);
    return true;
  }
  if (plan.legs && leg < plan.legs.length - 1) { cup.leg++; open(cup); return true; }
  cup.champion = plan.legs ? overall(cup)[0].nation : winner(last.fixtures.at(-1)!); return false;
}
const isMine = (cup: Cup, f: Fixture): boolean => f.a === cup.setup.nation || f.b === cup.setup.nation;
/** Plays all that the user has no part in, up to their next match or the end. */
function go(cup: Cup): void {
  const { format, minutes, seed } = cup.setup, rng = createRng(seed);
  while (cup.champion === null) {
    const round = cup.rounds[cup.at]; if (round.fixtures.some(f => isMine(cup, f) && !f.result)) return;
    for (const f of round.fixtures) f.result ??= guess(rng.fork(`${cup.at} ${f.a} ${f.b}`), { format, minutes, decides: f.decides }, f.a, f.b);
    if (cup.at + 1 < cup.rounds.length || next(cup)) cup.at++;
  }
}
/** The user's next match, or null if there is none left for them. */
export const mine = (cup: Cup): Fixture | null => cup.champion !== null ? null : cup.rounds[cup.at].fixtures.find(f => isMine(cup, f)) ?? null;
/** The user's next match is over. Their own side comes first in the result. */
export function record(cup: Cup, result: Result): void {
  const f = mine(cup); if (!f) throw new Error('There is no match to play'); if (f.decides && result.won === null) throw new Error('This match needs a winner');
  cup.results.push(result); f.result = f.a === cup.setup.nation ? result : turned(result); go(cup);
}

/** Points on a tour, and how many cities a team has won. */
export interface Overall { nation: Nation; points: number; wins: number }
/** First to last in a city that is over, or null if it is not. */
export function order(cup: Cup, leg: number): Nation[] | null {
  const finals = cup.rounds.find(r => r.leg === leg && r.name === NAMES[1]); if (!finals || finals.fixtures.some(f => !f.result)) return null;
  const [bronze, final] = finals.fixtures, four = [winner(final), loser(final), winner(bronze), loser(bronze)], tables = cup.groups[leg].map((_, g) => tableOf(cup, g, leg));
  return [...four, .../* Some pools have only three. */ [2, 3].flatMap(n => tables.flatMap(t => t[n] ?? []).sort(byRow)).map(r => r.nation)];
}
/** How the teams of a tour stand over all cities, best first. */
export function overall(cup: Cup): Overall[] {
  const all = new Map(cup.plan.groups.flat().map(nation => [nation, { nation, points: 0, wins: 0 }]));
  for (let leg = 0; leg < cup.groups.length; leg++) order(cup, leg)?.forEach((n, i) => { const o = all.get(n)!; o.points += TOUR_POINTS[i]; if (i === 0) o.wins++; });
  return [...all.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || rankOf(a.nation) - rankOf(b.nation));
}
/** Where the tournament stands, in a few words. */
export function standsAt(cup: Cup): string {
  if (cup.champion !== null) return cup.champion === cup.setup.nation ? 'Won' : `Won by ${country(cup.champion).name}`;
  const { name } = cup.rounds[cup.at], { legs } = cup.plan; return legs ? `Leg ${cup.leg + 1} of ${legs.length}, ${name}` : name;
}
