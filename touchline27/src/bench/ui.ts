import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import { SHOTS, type ShotName } from '../config/shots';
import { formatReport, PRESET_NAMES, verdict, type CaseResult, type DeviceInfo, type Verdict } from './report';
import { Screens } from '../ui/screens';
import { WEATHERS } from '../ui/words';
import { button, el } from '../ui/theme';

export type Screen = 'menu' | 'test' | 'results' | 'look' | 'message' | 'problem';
export interface Look { shot: ShotName; weather: Weather; preset: QualityName; slow: boolean }
export interface Handlers {
  runTest(): void; longTest(): void; lookAround(): void; lastResults(): void; leave(): void; toMenu(): void;
  look(change: Partial<Look>): void;
}

const VERDICTS: Record<Verdict, string> = { PASS: 'Pass', FAIL: 'Too slow', 'no target': '–', 'NOT VALID': 'Not valid' };

/** The screens on top of the picture. It only shows things: every decision is in app.ts. */
export class Ui extends Screens {
  // Parts of the latest screen that change while it shows.
  private bar: HTMLElement | null = null;
  private status: HTMLElement | null = null;
  private wait: HTMLElement | null = null;

  constructor(private readonly on: Handlers) { super(); }

  /** Shown while there is nothing to press yet. */
  starting(): void {
    this.show('menu', el('div', 'panel', el('h1', '', 'Touchline', el('br'), 'Rugby 27'), el('p', 'lead', 'Loading…')));
  }
  menu(warning: string, hasResults: boolean): void {
    this.show('menu', el('div', 'panel',
      el('h1', '', 'Touchline', el('br'), 'Rugby 27'), warning ? el('p', 'warning', warning) : el('p', 'lead', 'Phone test'),
      button('Run test', 'main', this.on.runTest), el('p', 'hint', 'About 4 minutes. Keep the phone unplugged and still.'),
      el('div', 'row', button('Long test', '', this.on.longTest), button('Look around', '', this.on.lookAround), ...(hasResults ? [button('Last results', '', this.on.lastResults)] : []), button('Back to the game', '', this.on.leave))));
  }

  test(title: string): void {
    this.bar = el('i'); this.status = el('span', 'status', title);
    this.show('test', el('div', 'strip', this.status, el('div', 'bar', this.bar), button('Stop', '', this.on.toMenu)));
  }
  progress(share: number, status: string): void {
    if (this.bar) this.bar.style.transform = `scaleX(${share})`;
    if (this.status && this.status.textContent !== status) this.status.textContent = status;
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
}
