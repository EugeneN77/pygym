import { BELOW, FOR, LINES, type Warmth } from '../config/heat';

/** What Android tells about the phone. `NaN` is unknown. */
export interface Reading { /** Thermal status, 0 to 6. */ status: number; /** 1 is where Android slows the phone down hard. */ headroom: number; /** °C of the battery. */ battery: number; /** Whether it saves the battery. */ saver: boolean }

const KEYS = ['status', 'headroom', 'battery'] as const;
/** The worst of the three, each taken as if it were so much higher as `margin` says. */
function worst(r: Reading, margin: number): Warmth {
  let warmth = 0;
  for (const key of KEYS) for (let k = warmth; k < 3; k++) if (r[key] + BELOW[key] * margin >= LINES[key][k]) warmth = k + 1;
  return warmth as Warmth;
}

/** Says how warm the phone counts. It goes up at once, and down a step at a time, so that the picture does not switch to and fro. */
export class Cooling {
  warmth: Warmth = 0;
  saver = false;
  private below = 0;

  /** `seconds` since the last reading. */
  push(reading: Reading, seconds: number): void {
    this.saver = reading.saver; const now = worst(reading, 0);
    if (now >= this.warmth) { this.warmth = now; this.below = 0; return; }
    if (worst(reading, 1) >= this.warmth) { this.below = 0; return; }
    if ((this.below += seconds) >= FOR) { this.warmth--; this.below = 0; }
  }
}
