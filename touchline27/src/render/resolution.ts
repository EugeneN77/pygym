/** Below this share of full width and height the picture is a blur. A phone that is still too slow then gets fewer pictures instead. */
const LOWEST = 0.7, STEP = 0.05, WINDOW = 30;
/** Frames of comfort needed before trying a sharper picture, and the most that a failed try can stretch it to. */
const PATIENCE = 180, MOST_PATIENCE = 3600;
/** Milliseconds of play, too slow and the least sharp, after which the phone cannot do it. */
const STRAIN = 8000;

/** Trades sharpness for speed: a slow phone draws fewer pixels rather than fewer frames. */
export class ResolutionScaler {
  private readonly recent: number[] = [];
  private scale = 1;
  private comfortable = 0;
  private patience = PATIENCE;
  private sinceRaise = Infinity;
  private most = 1;
  private slow = 0;

  constructor(private targetMs: number) {}

  /** The share that is drawn now. */
  get now(): number { return this.scale; }

  /** Another time for one picture, or another limit of sharpness. */
  aim(targetMs: number, most: number): void {
    if (targetMs === this.targetMs && most === this.most) return;
    this.targetMs = targetMs; this.most = most; this.scale = Math.min(this.scale, most); this.recent.length = this.slow = this.comfortable = 0; this.patience = PATIENCE;
  }
  /** Whether even the least sharp picture takes too long, for a good while already. */
  get strained(): boolean { return this.slow >= STRAIN; }
  /** Somebody has seen to that. Another good while has to pass before it is strained again. */
  rest(): void { this.slow = 0; }

  /** Takes the time of the last frame and returns the share of full width and height to draw, 0.7 to 1. */
  push(frameMs: number): number {
    if (frameMs > 1000) { this.recent.length = this.slow = 0; return this.scale; } // the app was paused
    this.recent.push(frameMs);
    this.comfortable++; this.sinceRaise++;
    if (this.recent.length < WINDOW) return this.scale;

    const middle = this.recent.slice().sort((a, b) => a - b)[WINDOW >> 1], late = middle > this.targetMs * 1.08;
    this.recent.length = 0; this.slow = late && this.scale === LOWEST ? this.slow + middle * WINDOW : 0;
    if (late) {
      // The last sharper try was too much, so wait longer before the next.
      if (this.sinceRaise < PATIENCE) this.patience = Math.min(MOST_PATIENCE, this.patience * 2);
      this.move(-(middle > this.targetMs * 1.4 ? 2 : 1));
    } else if (this.comfortable >= this.patience && this.scale < this.most) {
      this.move(1); this.sinceRaise = 0;
    }
    return this.scale;
  }

  private move(steps: number): void {
    this.scale = Math.min(this.most, Math.max(LOWEST, Math.round((this.scale + steps * STEP) * 100) / 100));
    this.comfortable = 0;
  }
}

/** Pixels to draw for a view of this many CSS pixels: sharp as the screen allows, but no more than `most` in all. */
export function fitPixels(cssWidth: number, cssHeight: number, ratio: number, most: number): { width: number; height: number } {
  const w = Math.max(1, cssWidth * ratio), h = Math.max(1, cssHeight * ratio), k = Math.min(1, Math.sqrt(most / (w * h)));
  return { width: Math.max(1, Math.floor(w * k)), height: Math.max(1, Math.floor(h * k)) };
}

/** How much to sharpen a picture that is stretched this many times to fill the screen. One that fits is left as it is. */
export function sharpen(stretch: number): number { return Math.min(0.5, Math.max(0, 0.7 * (stretch - 1.1))); }
