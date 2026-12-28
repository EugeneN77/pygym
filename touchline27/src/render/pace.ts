/** The least time between two pictures, milliseconds. Every screen up to 96 Hz draws all it can, and one of 120 Hz every second time: 60 even pictures keep the phone cool. */
const LEAST = 10;

/** Tells for every refresh of the screen, `now` in milliseconds, whether it is time for the next picture. */
export function createPacer(): (now: number) => boolean {
  let last = -Infinity;
  return now => { if (now - last < LEAST) return false; last = now; return true; };
}
