import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import { SHOTS, type ShotName } from '../config/shots';
import { formatReport, PRESET_NAMES, verdict, type CaseResult, type DeviceInfo, type Verdict } from './report';
import { copyText, MESSAGES } from './support';

export type Screen = 'menu' | 'test' | 'results' | 'look' | 'credits' | 'message' | 'problem';
export interface Look { shot: ShotName; weather: Weather; preset: QualityName; slow: boolean }
export interface Handlers {
  runTest(): void; longTest(): void; lookAround(): void; lastResults(): void; credits(): void; toMenu(): void;
  look(change: Partial<Look>): void;
}

const VERDICTS: Record<Verdict, string> = { PASS: 'Pass', FAIL: 'Too slow', 'no target': '–', 'NOT VALID': 'Not valid' };
const WEATHERS: Record<Weather, string> = { clear: 'Clear', floodlit: 'Night', rain: 'Rain' };

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}
function button(label: string, className: string, press: () => void): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button'; b.addEventListener('click', press);
  return b;
}

/** The screens on top of the picture. It only shows things: every decision is in app.ts. */
export class Ui {
  private readonly root = el('div', 'ui');
  // Parts of the latest screen that change while it shows.
  private bar: HTMLElement | null = null;
  private status: HTMLElement | null = null;
  private wait: HTMLElement | null = null;

  constructor(private readonly on: Handlers) { document.body.append(this.root); }

  private show(screen: Screen, ...children: Child[]): void {
    this.root.dataset.screen = screen;
    this.root.replaceChildren(...children);
  }

  /** Shown while there is nothing to press yet. */
  starting(): void {
    this.show('menu', el('div', 'panel', el('h1', '', 'Touchline', el('br'), 'Rugby 27'), el('p', 'lead', 'Loading…')));
  }
  menu(warning: string, hasResults: boolean): void {
    this.show('menu', el('div', 'panel',
      el('h1', '', 'Touchline', el('br'), 'Rugby 27'), warning ? el('p', 'warning', warning) : el('p', 'lead', 'Phone test'),
      button('Run test', 'main', this.on.runTest), el('p', 'hint', 'About 2 minutes. Keep the phone unplugged and still.'),
      el('div', 'row', button('Long test', '', this.on.longTest), button('Look around', '', this.on.lookAround), ...(hasResults ? [button('Last results', '', this.on.lastResults)] : []), button('Credits', '', this.on.credits))));
  }

  credits(text: string): void {
    this.show('credits', el('div', 'sheet', el('header', '', el('h2', '', 'Credits'), button('Menu', '', this.on.toMenu)), el('div', 'scroll text', text)));
  }

  test(title: string): void {
    this.bar = el('i'); this.status = el('span', 'status', title);
    this.show('test', el('div', 'strip', this.status, el('div', 'bar', this.bar), button('Stop', '', this.on.toMenu)));
  }
  progress(share: number, status: string): void {
    if (this.bar) this.bar.style.transform = `scaleX(${share})`;
    if (this.status && this.status.textContent !== status) this.status.textContent = status;
  }

  /** Text to read, and to send on by pressing one button. */
  private copyable(text: string, label: string) {
    const box = el('textarea'), note = el('span', 'note');
    box.readOnly = true; box.value = text; box.setAttribute('aria-label', 'Full text');
    note.setAttribute('role', 'status');
    const copy = button(label, 'main', async () => {
      const ok = await copyText(text, box);
      note.textContent = ok ? MESSAGES.copied : MESSAGES.copy;
      if (!ok) { box.focus(); box.select(); }
    });
    return { box, note, copy };
  }

  /** The game cannot go on. Says why, in a form that can be sent back. */
  problem(text: string, restart: () => void): void {
    const { box, note, copy } = this.copyable(text, 'Copy details');
    this.show('problem', el('div', 'sheet', el('header', '', el('h2', '', 'Something went wrong'), note, copy, button('Restart', '', restart)),
      el('p', '', 'Copy the details and send them back, so that it can be fixed.'), box));
  }

  results(results: readonly CaseResult[], device: DeviceInfo): void {
    const { box, note, copy } = this.copyable(formatReport(results, device), 'Copy results');
    const rows = results.map(r => {
      const v = verdict(r, device);
      const row = el('tr', '', el('td', '', r.label || PRESET_NAMES[r.preset]), el('td', '', String(r.players)), el('td', 'n', String(Math.round(r.medianFps))), el('td', 'n', String(Math.round(r.low1Fps))),
        el('td', `verdict ${v === 'PASS' ? 'pass' : v === 'no target' ? '' : 'fail'}`, VERDICTS[v]));
      return row;
    });
    this.show('results', el('div', 'sheet',
      el('header', '', el('h2', '', 'Results'), note, copy, button('Menu', '', this.on.toMenu)),
      el('div', 'columns',
        el('div', 'scroll', el('table', '', el('thead', '', el('tr', '', ...['Preset', 'Players', 'Fps', 'Slowest', ''].map(h => el('th', '', h)))), el('tbody', '', ...rows))),
        box)));
  }

  look(now: Look): void {
    const group = <T extends string>(name: string, options: Record<T, string>, chosen: T, change: (v: T) => void) => {
      const g = el('div', 'group');
      g.setAttribute('role', 'group'); g.setAttribute('aria-label', name);
      for (const key of Object.keys(options) as T[]) {
        const b = button(options[key], '', () => change(key));
        b.setAttribute('aria-pressed', String(key === chosen)); g.append(b);
      }
      return g;
    };
    const shots = Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, s.name])) as Record<ShotName, string>;
    const slow = button('Slow motion', '', () => this.on.look({ slow: !now.slow }));
    slow.setAttribute('aria-pressed', String(now.slow));
    this.status = el('span', 'status'); this.wait = el('div', 'wait', 'Building the stadium…'); this.wait.hidden = true;
    this.show('look',
      el('div', 'top', button('Menu', '', this.on.toMenu), this.status, slow), this.wait,
      el('div', 'bottom', group('Camera', shots, now.shot, shot => this.on.look({ shot })),
        el('div', 'row', group('Weather', WEATHERS, now.weather, weather => this.on.look({ weather })), group('Preset', PRESET_NAMES, now.preset, preset => this.on.look({ preset })))));
  }
  loading(on: boolean): void { if (this.wait) this.wait.hidden = !on; }

  /** A message that fills the screen. A tap anywhere runs `press`. */
  message(text: string, press?: () => void): void {
    this.show('message', press ? button(text, 'big', press) : el('p', 'big', text));
  }
}
