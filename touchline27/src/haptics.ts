/** A light tap under the thumb. The app passes it on to Android's own touch feedback, which needs no permission. A browser has none. */
interface Touch { feel(kind: string): void }
export type Tap = 'tackle' | 'kick';
export function feel(kind: Tap): void { (window as { tl27Touch?: Touch }).tl27Touch?.feel(kind); }
