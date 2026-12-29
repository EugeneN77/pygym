/** How the match ended, and what both sides did in it. */
import { country } from '../config/nations';
import { lawsOf } from '../sim/flow';
import { opponentOf } from '../sim/squads';
import type { Match, StatName } from '../sim/types';
import { ball, flag } from './parts';
import { button, el, type Child } from './theme';

type Row = readonly [StatName, string];
const ROWS: readonly Row[] = [['tries', 'Tries'], ['conversions', 'Conversions'], ['passes', 'Passes'], ['offloads', 'Offloads'], ['tackles', 'Tackles'], ['kicks', 'Kicks'], ['interceptions', 'Interceptions']];

/** The goals that only the full game has come after the conversions. */
const GOALS: readonly Row[] = [['penalties', 'Penalty goals'], ['dropGoals', 'Drop goals']];
export const statRows = ({ state }: Pick<Match, 'state'>): readonly Row[] => lawsOf(state).full ? [...ROWS.slice(0, 2), ...GOALS, ...ROWS.slice(2)] : ROWS;

export function fullTimeScreen(match: Match, on: { /** What comes next, by its name. */ next: string; onward(): void; home?(): void }): Child[] {
  const { setup, state: { score, stats } } = match, codes = [setup.nation, opponentOf(setup)], [mine, theirs] = score, won = mine === theirs ? 'A draw' : `${country(codes[mine > theirs ? 0 : 1]).name} won`;
  return [
    el('div', 'side',
      el('h1', 'name', won),
      el('div', 'menu result',
        el('div', 'score', flag(codes[0]), el('b', '', codes[0]), el('strong', '', String(mine)), el('strong', '', String(theirs)), el('b', '', codes[1]), flag(codes[1])),
        // As on the scoreboard: the further up the line the ball lies, the more of it the user's side did.
        ...statRows(match).map(([key, name]) => {
          const [a, b] = stats[key], spot = el('i'); spot.style.left = `${a + b ? a / (a + b) * 100 : 50}%`;
          const row = el('div', 'stat', el('span', 'label', name), el('b', '', String(a)), el('div', 'way', spot), el('b', '', String(b))); row.dataset.stat = key; return row;
        }))),
    ...(on.home ? [el('div', 'corner', button('Home', '', on.home))] : []), ball(on.next, on.onward),
  ];
}
