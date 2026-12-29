/** Picking a country out of many. */
import { country, type Nation } from '../config/nations';
import { rankOf } from '../cup/table';
import { flag, picks } from './parts';
import { button, el, type Child } from './theme';

type Order = 'ranking' | 'names';
let order: Order = 'ranking';
const NAMES: Record<Order, string> = { ranking: 'By ranking', names: 'A to Z' };

/** `taken` is the country of the other side. Picking it makes the two change places. */
export function teamsScreen(title: string, countries: readonly Nation[], chosen: Nation, taken: Nation | null, pick: (nation: Nation) => void, back: () => void): Child[] {
  const list = el('div', 'scroll teams'); list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', title);
  const tiles = countries.map(code => {
    const { name } = country(code), b = button('', 'team', () => pick(code)), place = el('small', '', String(rankOf(code) + 1)); place.title = 'World ranking';
    b.append(flag(code), el('span', '', name), place); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(code === chosen)); b.toggleAttribute('data-taken', code === taken); return { b, code, name };
  });
  const sort = (): void => { list.replaceChildren(...[...tiles].sort((x, y) => (order === 'names' ? x.name.localeCompare(y.name, 'en') : rankOf(x.code) - rankOf(y.code))).map(t => t.b)); };
  sort(); requestAnimationFrame(() => tiles.find(t => t.code === chosen)?.b.scrollIntoView({ block: 'center' }));
  return [el('div', 'sheet', el('header', '', el('h1', 'name', title), picks('Order', ['ranking', 'names'] as const, o => NAMES[o], order, o => { order = o; sort(); list.scrollTop = 0; }), button('Back', '', back)), list)];
}
