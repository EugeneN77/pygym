/** The match stands still. The scoreboard stays where it is. */
import { CHOICES, type Settings } from '../save/store';
import { ball, choice, onOff, sure } from './parts';
import { button, el, type Child } from './theme';
import { VIEWS } from './words';

export interface PauseHandlers { change(to: Partial<Settings>): void; resume(): void; reserves(): void; restart(): void; exit(): void }
export const pauseScreen = (now: Settings, on: PauseHandlers): Child[] => [
  el('div', 'side',
    // Not under the icon that brought this screen, or the same finger would press it.
    el('div', 'head-line', el('h1', 'name', 'Paused'), button('Reserves', '', on.reserves)),
    el('div', 'menu', choice('View', CHOICES.view, v => VIEWS[v], now.view, view => on.change({ view })), onOff('Sound', now.sound, sound => on.change({ sound })), onOff('Vibration', now.vibration, vibration => on.change({ vibration }))),
    el('div', 'row', sure('Restart', 'Lose this match?', on.restart), sure('Exit', 'Lose this match?', on.exit))),
  ball('Resume', on.resume),
];
