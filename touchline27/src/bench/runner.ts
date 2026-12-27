import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import { median, summarise, type CaseResult } from './report';

export interface BenchCase { label: string; preset: QualityName; players: 14 | 30; weather: Weather }
export interface Timing { warmUpMs: number; measureMs: number }
/** Milliseconds one frame took: moving players, drawing them, and the graphics chip if it can be timed. */
export interface FrameCost { animMs: number; drawMs: number; gpuMs?: number | null }
/** What was on screen. */
export type Facts = Pick<CaseResult, 'calls' | 'triangles' | 'width' | 'height' | 'textureMB' | 'heapMB' | 'scale'>;
const NOTHING: Facts = { calls: 0, triangles: 0, width: 0, height: 0, textureMB: 0, heapMB: 0, scale: 1 };

const one = (preset: QualityName, players: 14 | 30, weather: Weather, label = ''): BenchCase => ({ label, preset, players, weather });

export const CASES: readonly BenchCase[] = [
  one('performance', 30, 'floodlit'), one('balanced', 14, 'floodlit'), one('balanced', 30, 'floodlit'),
  one('high', 14, 'rain'), one('high', 30, 'rain'), one('max', 30, 'rain'),
];
export const STANDARD: Timing = { warmUpMs: 2000, measureMs: 15000 };

/** Fourteen minutes of the heaviest normal case, measured minute by minute to show what heat does. */
export function longTest(): { cases: BenchCase[]; timing: Timing } {
  return { cases: Array.from({ length: 14 }, (_, i) => one('high', 30, 'rain', `Minute ${i + 1}`)), timing: { warmUpMs: 0, measureMs: 60000 } };
}

/**
 * Times one case after another.
 *
 * It only looks at the clock it is given. Whoever owns the screen shows `current`, and calls `interrupt`
 * after anything that stops frames from flowing: loading the next case, a phone call, a locked screen.
 */
export class BenchRunner {
  readonly results: CaseResult[] = [];
  private index = -1;
  private began = NaN;
  private previous = NaN;
  private restarts = 0;
  private frames: number[] = [];
  private anim: number[] = [];
  private draw: number[] = [];
  private gpu: number[] = [];
  private facts = { ...NOTHING };

  constructor(private readonly cases: readonly BenchCase[] = CASES, private readonly timing: Timing = STANDARD) {}

  start(): void { this.results.length = 0; this.index = 0; this.restarts = 0; this.reset(); }

  get current(): BenchCase | null { return this.cases[this.index] ?? null; }
  get done(): boolean { return this.index >= this.cases.length; }
  /** Share of the whole test that is finished, 0 to 1. */
  get progress(): number {
    if (this.done) return 1;
    const within = Number.isNaN(this.began) ? 0 : (this.previous - this.began) / (this.timing.warmUpMs + this.timing.measureMs);
    return Math.min(1, (Math.max(0, this.index) + Math.min(1, within)) / this.cases.length);
  }

  /** Begins the current case again and forgets its frames. */
  interrupt(): void {
    if (this.frames.length) this.restarts++;
    this.reset();
  }

  /** Call once per frame, with the time at which the frame began and what the one before it cost. */
  frame(nowMs: number, cost: FrameCost, facts: Facts = NOTHING): void {
    const c = this.current;
    if (!c) return;
    if (Number.isNaN(this.began)) { this.began = this.previous = nowMs; return; }
    const took = nowMs - this.previous, warm = this.previous - this.began >= this.timing.warmUpMs;
    this.previous = nowMs;
    if (warm) {
      this.frames.push(took); this.anim.push(cost.animMs); this.draw.push(cost.drawMs);
      if (typeof cost.gpuMs === 'number') this.gpu.push(cost.gpuMs);
      const f = this.facts, calls = Math.max(f.calls, facts.calls), triangles = Math.max(f.triangles, facts.triangles), scale = Math.min(f.scale, facts.scale);
      Object.assign(f, facts); f.calls = calls; f.triangles = triangles; f.scale = scale;
    }
    if (nowMs - this.began >= this.timing.warmUpMs + this.timing.measureMs && this.frames.length) this.finish(c);
  }

  private finish(c: BenchCase): void {
    this.results.push({
      ...c, ...summarise(this.frames), frames: this.frames.length,
      animMs: median(this.anim), drawMs: median(this.draw), gpuMs: this.gpu.length ? median(this.gpu) : null, ...this.facts, restarts: this.restarts,
    });
    this.index++; this.restarts = 0;
    // Minutes of the long test follow each other without a gap.
    const next = this.previous;
    this.reset();
    if (this.timing.warmUpMs === 0) this.began = this.previous = next;
  }

  private reset(): void { this.began = this.previous = NaN; this.frames = []; this.anim = []; this.draw = []; this.gpu = []; this.facts = { ...NOTHING }; }
}
