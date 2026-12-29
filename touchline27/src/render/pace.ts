import type { Fps } from '../config/phones';

/** Share of the time between two pictures that must be over. A screen of 90 Hz has to wait for the second refresh, one of 60 or 120 Hz must not miss its own. */
const LEAST = 0.86;
/** Refreshes a second that screens have. */
const RATES = [30, 48, 60, 80, 90, 96, 120, 144, 165];
/** So many refreshes tell how fast the screen is. Late ones only ever look longer, so one of the shortest counts. As many of them must have been left out: a phone that is busy with every one of them says nothing about the screen. */
const LOOK = 15, SHORT = 3;

export interface Pacer {
  /** Tells for every refresh of the screen, `now` in milliseconds, whether it is time for the next picture. They come evenly, and never more often than `fps`: that keeps a phone cool. */
  due(now: number, fps?: Fps): boolean;
  /** Milliseconds from one picture to the next when none is late. A screen of 90 Hz cannot give 60 evenly, and that is not the phone's fault. */
  gap(fps: Fps): number;
}

export function createPacer(): Pacer {
  const waits = new Float64Array(LOOK); let last = -Infinity, before = NaN, count = 0, left = 0, refresh = 0;
  const learn = (): void => {
    waits.sort(); const hz = 1000 / waits[SHORT]; let near = RATES[0]; for (const r of RATES) if (Math.abs(Math.log(r / hz)) < Math.abs(Math.log(near / hz))) near = r;
    refresh = 1000 / near;
  };
  return {
    due(now, fps = 60) {
      if (now > before) { waits[count++] = now - before; if (count === LOOK) { if (left > SHORT) learn(); count = left = 0; } }
      before = now; if (now - last < LEAST * 1000 / fps) { left++; return false; }
      last = now; return true;
    },
    gap(fps) { const wanted = 1000 / fps; return refresh ? Math.max(wanted, Math.ceil(LEAST * wanted / refresh) * refresh) : wanted; },
  };
}
