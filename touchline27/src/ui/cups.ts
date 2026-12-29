/** The tournaments: all of them, one that is about to begin, and one that is going on. */
import { CUPS, type CupId } from '../config/cups';
import { LAWS, type Format } from '../config/laws';
import { country, type Nation } from '../config/nations';
import { SKILL, type Difficulty } from '../config/skill';
import { mine, overall, standsAt, type Cup, type Fixture, type Round } from '../cup/cup';
import { rankOf, tableOf } from '../cup/table';
import { bracketOf, finishOf, nextName, shownRounds, tabsOf, type Tab } from '../cup/view';
import { ball, choice, flag, picks, side, sure } from './parts';
import { button, el, type Child } from './theme';
import { FORMATS, LEVELS } from './words';

/** So many flags fit under the name of a tournament. */
const FLAGS = 8;
export function cupsScreen(format: Format, going: (id: CupId) => Cup | null, on: { format(f: Format): void; open(id: CupId): void; back(): void }): Child[] {
  const tiles = Object.values(CUPS).filter(p => p.formats.includes(format)).map(({ id, name, groups }) => {
    const cup = going(id), teams = [...groups.flat()].sort((a, b) => rankOf(a) - rankOf(b)), b = button('', 'cup', () => on.open(id)), stands = el('span', 'stands', cup ? standsAt(cup) : `${teams.length} teams`);
    if (cup) { b.dataset.going = cup.champion ? 'over' : 'on'; } b.append(el('b', '', name), el('span', 'flags', ...teams.slice(0, FLAGS).map(flag)), stands); return b;
  });
  return [el('div', 'sheet', el('header', '', el('h1', 'name', 'Tournaments'), picks('Match', ['fifteens', 'sevens'] as const, f => FORMATS[f], format, on.format), button('Back', '', on.back)), el('div', 'scroll cups', ...tiles))];
}

export interface CupHandlers {
  /** Before it begins. */
  change(to: Partial<Pick<Cup['setup'], 'minutes' | 'difficulty'>>): void; pick(): void; start(): void;
  /** While it goes on. */
  tab(id: Tab['id']): void; play(): void; anew(): void; back(): void;
}
export function newCupScreen({ plan, setup }: Cup, on: CupHandlers): Child[] {
  return [
    el('div', 'side', el('h1', 'name', plan.name), el('p', 'about', `${plan.about}.`),
      el('div', 'menu', el('div', 'versus', side('You', setup.nation, on.pick)),
        choice('Minutes', LAWS[setup.format].minutes, String, setup.minutes, minutes => on.change({ minutes })), choice('Level', Object.keys(SKILL) as Difficulty[], d => LEVELS[d], setup.difficulty, difficulty => on.change({ difficulty }))),
      el('p', 'hint', `${FORMATS[setup.format]}. Length and level stay the same to the end.`)),
    el('div', 'corner', button('Back', '', on.back)), ball('Start', on.start),
  ];
}

const HEADS = ['', 'P', 'W', 'D', 'L', '+/−', 'T', 'Pts'], LONG = ['', 'Played', 'Won', 'Drawn', 'Lost', 'Points for less points against', 'Tries', 'Points'];
const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
function standing(cup: Cup, rows: readonly { nation: Nation; cells: readonly (string | number)[] }[], heads: readonly string[], long: readonly string[], through = 0): HTMLElement {
  const table = el('table', 'standing', el('tr', '', ...heads.map((h, i) => { const th = el('th', '', h); th.title = long[i]; return th; })), ...rows.map(({ nation, cells }, i) => {
    const row = el('tr', i + 1 === through ? 'last' : '', el('td', '', el('span', 'nation', flag(nation), el('span', '', country(nation).name))), ...cells.map(c => el('td', '', String(c)))); row.toggleAttribute('data-us', nation === cup.setup.nation); return row;
  }));
  table.style.setProperty('--rows', String(Math.max(6, rows.length) + 1)); return table;
}
/** One side of a match: its flag, its short name and its points. */
function half(cup: Cup, f: Fixture | null, i: 0 | 1): HTMLElement {
  const code = f && (i ? f.b : f.a), line = el('span', 'half', ...(code ? [flag(code), el('b', '', code), el('strong', '', f.result ? String(f.result.points[i]) : '')] : [])); line.toggleAttribute('data-us', code === cup.setup.nation); line.toggleAttribute('data-out', !!f?.result && f.result.won === 1 - i); return line;
}
const match = (cup: Cup, f: Fixture | null, className = 'match'): HTMLElement => el('div', className, half(cup, f, 0), half(cup, f, 1));

/** The best place first, and in a pool the user's own match. */
const order = ({ setup: { nation } }: Cup, { stage, fixtures }: Round): Fixture[] => (stage === 'places' ? [...fixtures].reverse() : [...fixtures].sort((a, b) => Number(b.a === nation || b.b === nation) - Number(a.a === nation || a.b === nation)));

function page(cup: Cup, tab: Tab['id']): HTMLElement {
  const { plan, leg } = cup;
  if (tab === 'tour') return standing(cup, overall(cup).map(({ nation, points, wins }) => ({ nation, cells: [wins, points] })), ['', 'Legs won', 'Pts'], ['', 'Legs won', 'Points']);
  if (tab === 'knockout') return el('div', 'bracket', ...bracketOf(cup).map(({ name, fixtures }, i, all) => {
    const last = i === all.length - 1, column = el('div', 'column', el('span', 'head', name)), list = last ? [...fixtures].reverse() : fixtures;
    column.append(el('div', 'matches', ...list.map((f, k) => (last ? el('div', 'named', el('small', '', k ? 'Bronze' : 'Final'), match(cup, f)) : match(cup, f))))); return column;
  }));
  if (tab === 'matches') return el('div', 'rounds', ...shownRounds(cup).map(r => el('div', 'column', el('span', 'head', r.name), el('div', 'matches', ...order(cup, r).map(f => f.name ? el('div', 'named', el('small', '', f.name), match(cup, f, 'match line')) : match(cup, f, 'match line'))))));
  return standing(cup, tableOf(cup, tab, leg).map(({ nation, played, won, drawn, lost, diff, tries, points }) => ({ nation, cells: [played, won, drawn, lost, signed(diff), tries, points] })), HEADS, LONG, plan.through?.each);
}
export function cupScreen(cup: Cup, chosen: Tab['id'] | null, on: CupHandlers): Child[] {
  const { plan, setup, champion } = cup, { tabs, first } = tabsOf(cup), now = tabs.find(t => t.id === chosen) ?? tabs.find(t => t.id === first)!, next = mine(cup), name = (code: Nation, className: string): HTMLElement => el('div', `team ${className}`, flag(code), el('span', '', country(code).name));
  const board = el('div', 'side cup-side', el('div', 'title', el('h1', 'name', plan.name), el('p', 'stands', plan.legs && !champion ? `${plan.legs[cup.leg]}, leg ${cup.leg + 1} of ${plan.legs.length}` : champion ? '' : standsAt(cup))),
    el('div', 'menu', picks('Show', tabs, t => t.name, now, t => on.tab(t.id)), page(cup, now.id)));
  const box = next ? el('div', 'next', el('small', '', nextName(cup)), name(setup.nation, 'us'), name(next.a === setup.nation ? next.b : next.a, 'them'), el('small', '', `${setup.minutes} min, ${LEVELS[setup.difficulty]}`))
    : el('div', 'next', el('small', '', 'Winner'), name(champion!, champion === setup.nation ? 'us' : 'them'), el('small', '', finishOf(cup)));
  return [board, box, el('div', 'corner', ...(champion ? [] : [sure('Start again', 'Lose it all?', on.anew)]), button('Back', '', on.back)), champion ? ball('Play again', on.anew) : ball('Play', on.play)];
}
