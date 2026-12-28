/** The colours of everything that lies on top of the picture or is painted on the turf for the player, and the small helper that builds page elements. */

/** Lime is always you, orange is always whoever you must stop, and ball yellow is always the thing to press. */
export const COLOURS = {
  chalk: '#f3f6f1', quiet: '#b9c6bd', turf: '#0b1d14', glass: 'rgba(9, 24, 17, .72)', line: 'rgba(243, 246, 241, .22)',
  ball: '#ffcf48', you: '#b8f03a', them: '#ff8b2c', good: '#7fe0a0', bad: '#ff9a86',
} as const;

/** Gives the page's styles the same colours. */
export function applyTheme(): void { for (const [name, colour] of Object.entries(COLOURS)) document.documentElement.style.setProperty(`--${name}`, colour); }

export type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}
/** A tap makes a click, but not while another finger is on the glass. Then it counts when the finger leaves the button. */
export function button(label: string, className: string, press: () => void): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button'; b.addEventListener('click', press);
  b.addEventListener('pointerup', e => { if (!e.isPrimary && b.contains(document.elementFromPoint(e.clientX, e.clientY))) b.click(); });
  return b;
}
