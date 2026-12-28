/** What the menus are made of. A board like the scoreboard, on which whatever is chosen is chalk, and one ball to press. */
import { SHAPES } from './input';
import { button, el, type Child } from './theme';

/** One line of a board: what it is about, and the choices next to each other. */
export function choice<T>(label: string, options: readonly T[], name: (value: T) => Child, chosen: T, change: (value: T) => void, className = 'choice'): HTMLElement {
  const group = el('div', 'options'), buttons = options.map(value => {
    const b = button('', '', () => { if (b.getAttribute('aria-checked') === 'true') return; for (const o of buttons) o.setAttribute('aria-checked', String(o === b)); change(value); });
    b.append(name(value)); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(value === chosen)); return b;
  });
  group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', label); group.append(...buttons);
  return el('div', className, el('span', 'label', label), group);
}
export const onOff = (label: string, now: boolean, change: (value: boolean) => void): HTMLElement => choice(label, [true, false], v => (v ? 'On' : 'Off'), now, change);
/** The one thing to press, where the right thumb finds it in the match too. */
export function ball(label: string, press: () => void): HTMLButtonElement {
  const [width, height, shape] = SHAPES.main, b = button('', 'ball', press);
  b.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${shape}"/></svg>`; b.append(el('span', '', label)); return b;
}
export function flag(code: string): HTMLImageElement { const f = el('img', 'flag'); f.src = `assets/flags/${code}.webp`; f.alt = ''; return f; }
/** A button for something that cannot be undone: it asks first, and forgets the question when something else is pressed. */
export function sure(label: string, question: string, press: () => void): HTMLButtonElement {
  let asked = false; const b = button(label, '', () => { if (asked) { press(); return; } asked = true; b.textContent = question; b.toggleAttribute('data-asks', true); });
  b.addEventListener('blur', () => { asked = false; b.textContent = label; b.toggleAttribute('data-asks', false); }); return b;
}
