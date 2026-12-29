/** The match stands still. The scoreboard stays where it is. */
import { CHOICES, type Settings } from '../save/store';
import { ball, beside, choice, onOff, sure } from './parts';
import { button, el, type Child } from './theme';
import { GRAPHICS, VIEWS } from './words';

export interface PauseHandlers { change(to: Partial<Settings>): void; resume(): void; reserves(): void; restart(): void; exit(): void }
/** `warm` is said when the phone is, and empty when it is not. */
export const pauseScreen = (now: Settings, warm: string, on: PauseHandlers): Child[] => [
  el('div', 'side',
    // Not under the icon that brought this screen, or the same finger would press it.
    el('div', 'head-line', el('h1', 'name', 'Paused'), button('Reserves', '', on.reserves)),
    el('div', 'menu', choice('Graphics', CHOICES.quality, q => GRAPHICS[q], now.quality, quality => on.change({ quality })), choice('View', CHOICES.view, v => VIEWS[v], now.view, view => on.change({ view })), beside(onOff('Sound', now.sound, sound => on.change({ sound })), onOff('Vibration', now.vibration, vibration => on.change({ vibration })))),
    el('div', 'row', sure('Restart', 'Lose this match?', on.restart), sure('Exit', 'Lose this match?', on.exit))),
  ...(warm ? [el('p', 'warm', warm)] : []), ball('Resume', on.resume),
];
