/** What the menus are made of. A board like the scoreboard, on which whatever is chosen is chalk, and one ball to press. */
import { SHAPES } from './input';
import { button, el, type Child } from './theme';
import { country, type Nation } from '../config/nations';

/** Choices next to each other, one of which is made. */
export function picks<T>(label: string, options: readonly T[], name: (value: T) => Child, chosen: T, change: (value: T) => void): HTMLElement {
  const group = el('div', 'options'), buttons = options.map(value => {
    const b = button('', '', () => { if (b.getAttribute('aria-checked') === 'true') return; for (const o of buttons) o.setAttribute('aria-checked', String(o === b)); change(value); });
    b.append(name(value)); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(value === chosen)); return b;
  });
  group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', label); group.append(...buttons); return group;
}
/** One line of a board: what it is about, and its choices. */
export const choice = <T>(label: string, options: readonly T[], name: (value: T) => Child, chosen: T, change: (value: T) => void): HTMLElement => el('div', 'choice', el('span', 'label', label), picks(label, options, name, chosen, change));
export const onOff = (label: string, now: boolean, change: (value: boolean) => void): HTMLElement => choice(label, [true, false], v => (v ? 'On' : 'Off'), now, change);
/** Two short lines beside each other, as sound and vibration are. */
export const beside = (...lines: HTMLElement[]): HTMLElement => el('div', 'beside', ...lines);
/** The one thing to press, where the right thumb finds it in the match too. */
export function ball(label: string, press: () => void): HTMLButtonElement {
  const [width, height, shape] = SHAPES.main, b = button('', 'ball', press);
  b.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${shape}"/></svg>`; b.append(el('span', '', label)); return b;
}
export function flag(code: string): HTMLImageElement { const f = el('img', 'flag'); f.src = `assets/flags/${code}.webp`; f.alt = ''; return f; }
/** A country that can be changed: yours or theirs. */
export function side(whose: 'You' | 'They', code: Nation, press: () => void): HTMLButtonElement {
  const { name } = country(code), b = button('', `team ${whose === 'You' ? 'us' : 'them'}`, press); b.append(flag(code), el('span', '', el('small', '', whose), name)); b.setAttribute('aria-label', `${whose} play as ${name}. Change`); return b;
}
/** A button for something that cannot be undone: it asks first, and forgets the question when something else is pressed. */
export function sure(label: string, question: string, press: () => void): HTMLButtonElement {
  let asked = false; const b = button(label, '', () => { if (asked) { press(); return; } asked = true; b.textContent = question; b.toggleAttribute('data-asks', true); });
  // The label is shorter, so whatever stands next to it moves. Not before the tap that is just landing there has landed.
  b.addEventListener('blur', () => { asked = false; setTimeout(() => { if (asked) return; b.textContent = label; b.toggleAttribute('data-asks', false); }, 150); }); return b;
}
