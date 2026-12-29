import type { SimEvent } from './sim/types';

/** A light tap under the thumb. The app passes it on to Android's own touch feedback, which needs no permission. A browser has none. */
interface Touch { feel(kind: string): void }
export type Tap = 'tackle' | 'kick';
/** What the thumb feels of this, if anything: hits and kicks of the player it controls, a tap in the green, and the decision of the TMO. */
export const tapFor = (e: SimEvent, selected: number): Tap | null =>
  e.type === 'hit' && (e.carrier === selected || e.tackler === selected) ? 'tackle' : e.type === 'launch' && e.player === selected || e.type === 'contest' && e.team === 0 && e.well || e.type === 'verdict' ? 'kick' : null;
export function feel(kind: Tap): void { (window as { tl27Touch?: Touch }).tl27Touch?.feel(kind); }
