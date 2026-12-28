/** The layer that holds whatever lies on top of the picture, and the plain screens that the game and the phone test share. */
import { copyText, MESSAGES } from '../bench/support';
import { button, el, type Child } from './theme';

export class Screens {
  protected readonly root = el('div', 'ui');
  constructor() { this.root.dataset.screen = 'none'; document.body.append(this.root); }

  show(screen: string, ...children: Child[]): void {
    this.root.dataset.screen = screen;
    this.root.replaceChildren(...children);
  }
  hide(): void { this.show('none'); }

  credits(text: string, back: () => void): void {
    this.show('credits', el('div', 'sheet', el('header', '', el('h2', '', 'Credits'), button('Back', '', back)), el('div', 'scroll text', text)));
  }

  /** Text to read, and to send on by pressing one button. */
  protected copyable(text: string, label: string) {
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

  /** A message that fills the screen. A tap anywhere runs `press`. */
  message(text: string, press?: () => void): void {
    this.show('message', press ? button(text, 'big', press) : el('p', 'big', text));
  }
}
export const creditsText = (): Promise<string> => fetch('credits.txt').then(r => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).catch(() => 'The credits could not be opened.');
