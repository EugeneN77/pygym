/** Replays on the display: a frame that says that these are pictures of a moment ago, and a strip with whose try it was, or what the TMO is asked, where in the replay one is, and the decision. It writes to the page only what has changed. */
import { SHOTS, tmo, type Playback, type Subject } from '../config/tmo';
import { opponentOf } from '../sim/squads';
import type { Match, Review, Scored, SimEvent, Team } from '../sim/types';
import { plateOf } from './hud';
import { el } from './theme';

/** What is shown now: nothing, what the referee wants to know, the pictures, or the decision. */
export type Part = '' | 'call' | 'replay' | 'verdict';
export interface Words { asks: string; about: string; title: string; more: string }
/** The question and the decision, in words. */
export function wordsFor({ what, player, other, upheld }: Pick<Review, 'player' | 'other' | 'upheld'> & { what: Subject }, { squads }: Match): Words {
  const n = squads[0].length, nameOf = (id: number): string => plateOf(squads[id < n ? 0 : 1][id % n]), one = nameOf(player);
  switch (what) {
    case 'try': return { asks: 'Try', about: one, title: '', more: '' };
    case 'highTackle': return { asks: 'High tackle?', about: `${one} on ${nameOf(other)}`, title: upheld ? 'Penalty' : 'No offence', more: upheld ? `High tackle by ${one}` : 'The arms were below the shoulders' };
    case 'grounding': return { asks: 'Is it a try?', about: one, title: upheld ? 'Try' : 'Held up', more: upheld ? `${one} got it down` : 'The ball never touched the turf' };
    case 'holdingOn': return { asks: 'Holding on?', about: one, title: upheld ? 'Penalty' : 'No offence', more: upheld ? `${one} did not let go` : `${one} let go in time` };
  }
}
export function captionOf({ shot, speed }: Playback, what?: Subject): { angle: string; speed: string } { return { angle: shot ? 'Close-up' : what === 'try' ? 'Alongside' : 'Wide angle', speed: speed === 0 ? 'Stopped' : speed < 0 ? 'Back' : speed > 0.6 ? 'Three-quarter speed' : speed > 0.4 ? 'Half speed' : speed > 0.25 ? 'One-third speed' : 'One-fifth speed' }; }
/** Where on the line the moment is that matters, 0 to 1. */
export const shareOfKey = (what: Subject): number => { const { from, to } = SHOTS[what][0]; return -from / (to - from); };

export interface Tmo {
  readonly part: Part;
  /** Whether the picture has the frame of a replay round it. */
  readonly framed: boolean;
  /** `now` is the moment of the replay that is on screen, if there is one. */
  update(match: Match, now: Playback | null, events: readonly SimEvent[]): void;
  dispose(): void;
}

export function createTmo(root: HTMLElement): Tmo {
  const text = (e: HTMLElement): ((now: string) => void) => { let was = ''; return now => { if (now !== was) { was = now; e.textContent = now; } }; };
  const title = el('b'), about = el('span'), side = el('em'), head = el('i'), tick = el('u'), line = el('div', 'scrub', tick, head), angle = el('span'), speed = el('span'), film = el('div', 'reel', line, angle, speed), strip = el('div', 'ruling', el('div', 'asks', title, about, side), film);
  const frame = el('div', 'rim'), wipe = el('div', 'wipe'), layer = el('div', 'tmo', frame, wipe, strip); layer.hidden = true; root.append(layer);
  const set = { title: text(title), about: text(about), side: text(side), angle: text(angle), speed: text(speed) };
  // A stripe runs over the cut from the match to the pictures and back.
  const sweep = (): void => { if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) wipe.animate([{ transform: 'translateX(-160%) skewX(-18deg)' }, { transform: 'translateX(300%) skewX(-18deg)' }], 380); };
  let part: Part = '', framed = false, headAt = -1, words: Words | null = null, asked: Review | Scored | null = null, what: Subject = 'try', until = -1, team: Team = 0;

  return {
    get part() { return part; }, get framed() { return framed; },
    update(match, now, events) {
      const { state, setup } = match, { review } = state, tried = !review && state.scored && state.scored.shown >= 0 ? state.scored : null, it = review ?? tried;
      if (it && it !== asked) {
        asked = it; what = review ? review.what : 'try'; words = wordsFor(review ?? { what, player: it.player, other: 0, upheld: true }, match); tick.style.left = `${shareOfKey(what) * 100}%`; until = -1; if (tried) team = tried.team;
      }
      // The next thing to happen ends it, whatever that is.
      for (const e of events) if (e.type === 'verdict') { until = state.time + tmo.verdict; team = e.team; } else if (e.type === 'setPiece') until = -1;
      const is: Part = !words ? '' : state.time < until ? 'verdict' : tried ? (now ? 'replay' : '') : !review || review.told ? '' : now ? 'replay' : 'call';
      if (is !== part) {
        if (is === 'verdict' || is === 'replay' || part === 'replay') sweep();
        part = is; layer.hidden = is === ''; layer.dataset.part = is; layer.dataset.team = is === 'verdict' || tried ? String(team) : '';
      }
      if (framed !== (is === 'replay')) { framed = !framed; layer.toggleAttribute('data-framed', framed); }
      if (is === '' || !words) return;
      const over = is === 'verdict'; set.title(over ? words.title : words.asks); set.about(over ? words.more : words.about); set.side(over || tried ? [setup.nation, opponentOf(setup)][team] : '');
      if (!now || over) return;
      const { angle: from, speed: at } = captionOf(now, what), x = Math.round(now.share * 500) / 5; set.angle(from); set.speed(at); if (x !== headAt) { headAt = x; head.style.left = `${x}%`; }
    },
    dispose() { layer.remove(); },
  };
}
