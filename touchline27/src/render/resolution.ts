const LOWEST = 0.6, STEP = 0.05, WINDOW = 30;
/** Frames of comfort needed before trying a sharper picture, and the most that a failed try can stretch it to. */
const PATIENCE = 180, MOST_PATIENCE = 3600;

/** Trades sharpness for speed: a slow phone draws fewer pixels rather than fewer frames. */
export class ResolutionScaler {
  private readonly recent: number[] = [];
  private scale = 1;
  private comfortable = 0;
  private patience = PATIENCE;
  private sinceRaise = Infinity;

  constructor(private readonly targetMs: number) {}

  /** Takes the time of the last frame and returns the share of full width and height to draw, 0.6 to 1. */
  push(frameMs: number): number {
    if (frameMs > 1000) { this.recent.length = 0; return this.scale; } // the app was paused
    this.recent.push(frameMs);
    this.comfortable++; this.sinceRaise++;
    if (this.recent.length < WINDOW) return this.scale;

    const middle = this.recent.slice().sort((a, b) => a - b)[WINDOW >> 1];
    this.recent.length = 0;
    if (middle > this.targetMs * 1.08) {
      // The last sharper try was too much, so wait longer before the next.
      if (this.sinceRaise < PATIENCE) this.patience = Math.min(MOST_PATIENCE, this.patience * 2);
      this.move(-(middle > this.targetMs * 1.4 ? 2 : 1));
    } else if (this.comfortable >= this.patience && this.scale < 1) {
      this.move(1); this.sinceRaise = 0;
    }
    return this.scale;
  }

  private move(steps: number): void {
    this.scale = Math.min(1, Math.max(LOWEST, Math.round((this.scale + steps * STEP) * 100) / 100));
    this.comfortable = 0;
  }
}

/** Pixels to draw for a view of this many CSS pixels: sharp as the screen allows, but no more than `most` in all. */
export function fitPixels(cssWidth: number, cssHeight: number, ratio: number, most: number): { width: number; height: number } {
  const w = Math.max(1, cssWidth * ratio), h = Math.max(1, cssHeight * ratio), k = Math.min(1, Math.sqrt(most / (w * h)));
  return { width: Math.max(1, Math.floor(w * k)), height: Math.max(1, Math.floor(h * k)) };
}
