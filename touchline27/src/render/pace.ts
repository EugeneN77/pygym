import type { Fps } from '../config/phones';

/** Share of the time between two pictures that must be over. A screen of 90 Hz has to wait for the second refresh, one of 60 or 120 Hz must not miss its own. */
const LEAST = 0.86;

/** Tells for every refresh of the screen, `now` in milliseconds, whether it is time for the next picture. They come evenly, and never more often than `fps`: that keeps a phone cool. */
export function createPacer(): (now: number, fps?: Fps) => boolean {
  let last = -Infinity;
  return (now, fps = 60) => { if (now - last < LEAST * 1000 / fps) return false; last = now; return true; };
}
