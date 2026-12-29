/** The team sheet: who runs on, and who waits on the bench. Two taps make two people change places. Before a match it makes the team, and in the middle of one it sends reserves on. */
import { country } from '../config/nations';
import { isLineup, opponentOf, positionOf, rosterOf, usualLineup } from '../sim/squads';
import type { Match, MatchSetup, SquadPlayer } from '../sim/types';
import { ball, flag, picks } from './parts';
import { button, el, type Child } from './theme';

/** Somebody on the sheet. */
interface Person { who: SquadPlayer; /** What stands under the name. */ says: string; /** What a tap on them does. Without it they are only there to look at. */ press?: () => void; /** They are to come on or go off, or have gone off for good. */ now?: 'changes' | 'gone' }
interface Sheet { people: Person[]; bench: Person[]; hint: string; /** The shirt that was tapped first. */ first: number | null }

/** Names with more letters than the first are written smaller, and with more than the second also over the bars. */
const LONG = 10, VERY_LONG = 12;
export const lengthOf = (name: string): 'long' | 'very' | null => (name.length > VERY_LONG ? 'very' : name.length > LONG ? 'long' : null);
/** Ratings run from about 30 to 99. The bars show the part of that which tells people apart. */
const bar = (rating: number): HTMLElement => { const i = el('i'); i.style.setProperty('--much', `${Math.max(4, Math.round((rating - 30) / 0.69))}%`); return i; };
function personOf({ who, says, press, now }: Person, first: number | null): HTMLElement {
  const { shirt, name, pace, tackle, punt, goal } = who, kick = Math.round((punt + goal) / 2), e = press ? button('', 'person', press) : el('div', 'person');
  e.append(el('b', '', String(shirt)), el('span', '', el('strong', '', name), el('small', '', says)), el('span', 'rates', bar(pace), bar(tackle), bar(kick))); e.dataset.shirt = String(shirt); const long = lengthOf(name); if (long) e.dataset.long = long; if (now) e.dataset.now = now;
  if (press) { e.setAttribute('aria-pressed', String(shirt === first)); e.setAttribute('aria-label', `${shirt} ${name}, ${says}. Pace ${pace}, tackling ${tackle}, kicking ${kick}`); } return e;
}
/** The list itself. `sheet` says what is on it now, and is asked again after every tap. */
function listOf(sheet: () => Sheet): { list: HTMLElement; draw(): void } {
  const list = el('div', 'scroll squad');
  const draw = (): void => {
    const { people, bench, hint, first } = sheet(), held = list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.shirt : undefined, side = el('div', 'people', ...people.map(p => personOf(p, first))), note = el('span', 'hint', hint); note.setAttribute('role', 'status');
    side.style.setProperty('--rows', String(Math.ceil(people.length / 3)));
    list.replaceChildren(side, el('div', 'between', el('b', '', 'Reserves'), note, el('span', 'legend', el('span', 'rates', bar(90), bar(70), bar(50)), 'Pace, tackling, kicking')), el('div', 'bench', ...bench.map(p => personOf(p, first))));
    // Whoever plays with keys stays on the same person.
    if (held) list.querySelector<HTMLElement>(`[data-shirt="${held}"]`)?.focus({ preventScroll: true });
  };
  draw(); return { list, draw };
}

/** Before a match: the user picks who runs on. `change` gets the shirt in each place, or null for the default team. */
export function lineupScreen(setup: Pick<MatchSetup, 'nation' | 'against' | 'format' | 'lineup'>, on: { change(lineup: number[] | null): void; play(): void; back(): void }): Child[] {
  const { nation, format = 'sevens' } = setup, against = opponentOf(setup), roster = rosterOf(nation, format), theirs = rosterOf(against, format), usual = usualLineup(format), n = usual.length, of = (shirt: number): SquadPlayer => roster.find(p => p.shirt === shirt)!;
  const order = (lineup: readonly number[]): number[] => [...lineup, ...roster.map(p => p.shirt).filter(shirt => !lineup.includes(shirt))];
  let all = order(isLineup(format, setup.lineup) ? setup.lineup : usual), first: number | null = null, mine = true;
  const says = (shirt: number, i: number): string => positionOf(i < n ? usual[i] : shirt);
  const press = (i: number): void => {
    const shirt = all[i], from = first === null ? -1 : all.indexOf(first);
    // Two who both sit on the bench have nothing to swap.
    if (from < 0 || from >= n && i >= n && from !== i) first = shirt; else { first = null; if (from !== i) { [all[from], all[i]] = [shirt, all[from]]; on.change(all.slice(0, n)); } }
    show();
  };
  const { list, draw } = listOf(() => {
    if (!mine) { const people = theirs.map(who => ({ who, says: positionOf(who.shirt) })); return { people: people.slice(0, n), bench: people.slice(n), hint: 'Their team, only to look at', first: null }; }
    const people = all.map((shirt, i) => ({ who: of(shirt), says: says(shirt, i), press: () => press(i) })); return { people: people.slice(0, n), bench: people.slice(n), hint: first === null ? 'Tap two players to swap them' : `Now tap who changes places with ${of(first).name}`, first };
  });
  const title = el('h1', 'name'), usually = button('Default team', '', () => { all = order(usual); first = null; on.change(null); show(); });
  function show(): void { const code = mine ? nation : against; title.replaceChildren(flag(code), el('span', '', country(code).name)); usually.disabled = !mine || all.slice(0, n).every((shirt, i) => shirt === usual[i]); draw(); }
  show();
  return [el('div', 'sheet', el('header', '', title, picks('Team', [true, false], v => (v ? 'You' : 'They'), true, v => { mine = v; first = null; show(); }), usually, button('Back', '', on.back)), list), ball('Kick off', on.play)];
}

/** In the middle of a match: the user sends reserves on. They come on when play stands. */
export function reservesScreen(match: Match, on: { resume(): void; back(): void }): Child[] {
  const { state, squads, bench, gone } = match, places = usualLineup(state.setup.format); let first: number | null = null;
  const { list, draw } = listOf(() => {
    const { changes } = state, people = squads[0].map((who, place): Person => {
      const change = changes.find(c => c.player === place);
      return { who, says: change ? `Goes off for ${change.on.shirt}` : positionOf(places[place]), now: change && 'changes', press() { const reserve = bench.find(p => p.shirt === first); if (reserve) { match.swap(place, reserve.shirt); first = null; } else if (change) { match.keep(place); first = null; } else first = first === who.shirt ? null : who.shirt; draw(); } };
    });
    const sitting = bench.map((who): Person => {
      const change = changes.find(c => c.on === who);
      return { who, says: change ? `Comes on for ${squads[0][change.player].shirt}` : positionOf(who.shirt), now: change && 'changes', press() { const place = squads[0].findIndex(p => p.shirt === first); if (place >= 0) { match.swap(place, who.shirt); first = null; } else if (change) { match.keep(change.player); first = null; } else first = first === who.shirt ? null : who.shirt; draw(); } };
    });
    const name = first === null ? '' : [...squads[0], ...bench].find(p => p.shirt === first)!.name, hint = first !== null ? (bench.some(p => p.shirt === first) ? `Now tap who goes off for ${name}` : `Now tap the reserve who comes on for ${name}`) : changes.length ? 'They come on when play stops. Tap one again to take it back' : bench.length ? 'Tap a reserve, then who goes off' : 'Nobody is left on the bench';
    return { people, bench: [...sitting, ...gone.map((who): Person => ({ who, says: 'Went off', now: 'gone' }))], hint, first };
  });
  const { nation } = state.setup; return [el('div', 'sheet', el('header', '', el('h1', 'name', flag(nation), el('span', '', country(nation).name)), button('Back', '', on.back)), list), ball('Resume', on.resume)];
}
