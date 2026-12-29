/** The start screen and the settings, over the stadium in which the next match waits. */
import { CHOICES, lengthOf, type Settings } from '../save/store';
import { ball, beside, choice, onOff, side } from './parts';
import { button, el, type Child } from './theme';
import { FORMATS, GRAPHICS, LEVELS, VIEWS, WEATHERS } from './words';

export interface StartHandlers { change(to: Partial<Settings>): void; /** Another country for one of the sides. */ pick(side: 'nation' | 'against'): void; cups(): void; play(): void; settings(): void; credits(): void; phoneTest(): void; home(): void }

export function startScreen(now: Settings, warning: string, on: StartHandlers): Child[] {
  const chosen = { ...now };
  // Each format has its own lengths, so this line changes with it.
  const length = (): HTMLElement => { const key = lengthOf(chosen.format); return choice('Minutes', CHOICES[key], String, chosen[key], minutes => { chosen[key] = minutes; on.change({ [key]: minutes }); }); };
  let minutes = length();
  return [
    el('div', 'side',
      el('h1', 'name', 'Touchline Rugby 27'),
      el('div', 'menu',
        el('div', 'versus', side('You', now.nation, () => on.pick('nation')), side('They', now.against, () => on.pick('against'))),
        choice('Match', CHOICES.format, f => FORMATS[f], now.format, format => { chosen.format = format; on.change({ format }); const fresh = length(); minutes.replaceWith(fresh); minutes = fresh; }),
        minutes,
        choice('Level', CHOICES.difficulty, d => LEVELS[d], now.difficulty, difficulty => on.change({ difficulty })),
        choice('Kick-off', CHOICES.userKicks, mine => (mine ? 'You' : 'They'), now.userKicks, userKicks => on.change({ userKicks })),
        choice('Weather', CHOICES.weather, w => WEATHERS[w], now.weather, weather => on.change({ weather })))),
    el('div', 'corner', button('Settings', '', on.settings), button('Credits', '', on.credits), button('Tournaments', '', on.cups)),
    ...(warning ? [el('p', 'warning', warning)] : []), ball('Play', on.play),
  ];
}

/** `about` says what Auto is on this phone, or that it is warm. */
export function settingsScreen(now: Settings, about: () => string, on: StartHandlers): Child[] {
  const says = el('p', 'hint', about()), change = (to: Partial<Settings>): void => { on.change(to); says.textContent = about(); };
  return [
    el('div', 'side',
      el('h1', 'name', 'Settings'),
      el('div', 'menu',
        choice('Graphics', CHOICES.quality, q => GRAPHICS[q], now.quality, quality => change({ quality })),
        choice('Frames', CHOICES.fps, f => (f === 'auto' ? 'Auto' : String(f)), now.fps, fps => change({ fps })),
        choice('View', CHOICES.view, v => VIEWS[v], now.view, view => on.change({ view })),
        beside(onOff('Sound', now.sound, sound => on.change({ sound })), onOff('Vibration', now.vibration, vibration => on.change({ vibration })))),
      says, el('div', 'row', button('Phone test', '', on.phoneTest), el('p', 'hint', 'Measures how fast this phone draws the game, and how warm it gets.'))),
    ball('Done', on.home),
  ];
}
