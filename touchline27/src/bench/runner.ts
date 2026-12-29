import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import { mean, median, slowest, summarise, type CaseResult } from './report';

export interface BenchCase {
  label: string; preset: QualityName; players: 14 | 30; weather: Weather;
  /** A real match between two computer teams instead of players who only run. */
  match?: boolean;
}
export interface Timing {
  /** Left out at the start of a case and after every interruption, while the phone gets up to speed. */
  warmUpMs: number;
  measureMs: number;
  /** The same for a match, in which more things happen that differ. */
  matchMs?: number;
  /** Cases follow each other without a new warm-up. */
  seamless?: boolean;
}
/** Milliseconds one frame took: moving players, drawing them, and the graphics chip if it can be timed. */
export interface FrameCost { animMs: number; drawMs: number; gpuMs?: number | null; /** A match only: the rules, and bodies that fall. */ simMs?: number; physicsMs?: number }
/** What was on screen. */
export type Facts = Pick<CaseResult, 'calls' | 'triangles' | 'width' | 'height' | 'textureMB' | 'scale' | 'goal'>;
const NOTHING: Facts = { calls: 0, triangles: 0, width: 0, height: 0, textureMB: 0, scale: 1 };

const one = (preset: QualityName, players: 14 | 30, weather: Weather): BenchCase => ({ label: '', preset, players, weather }), match = (label: string, players: 14 | 30 = 14, preset: QualityName = 'high'): BenchCase => ({ label, preset, players, weather: 'rain', match: true });

export const CASES: readonly BenchCase[] = [
  one('performance', 30, 'floodlit'), one('balanced', 14, 'floodlit'), one('balanced', 30, 'floodlit'),
  one('high', 14, 'rain'), one('high', 30, 'rain'), match('Match'), match('Match', 30), one('max', 30, 'rain'),
];
export const STANDARD: Timing = { warmUpMs: 2000, measureMs: 15000, matchMs: 60000 };

/** A whole match as it is played on this phone, measured minute by minute to show what heat does. */
export function longTest(preset: QualityName): { cases: BenchCase[]; timing: Timing } {
  return { cases: Array.from({ length: 14 }, (_, i) => match(`Minute ${i + 1}`, 14, preset)), timing: { warmUpMs: 2000, measureMs: 60000, seamless: true } };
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
  private warmUp = 0;
  private frames: number[] = [];
  private anim: number[] = [];
  private draw: number[] = [];
  private gpu: number[] = [];
  private sim: number[] = [];
  private physics: number[] = [];
  private busy: number[] = [];
  private facts = { ...NOTHING };

  constructor(private readonly cases: readonly BenchCase[] = CASES, private readonly timing: Timing = STANDARD) {}

  start(): void { this.results.length = 0; this.index = 0; this.restarts = 0; this.reset(); }

  get current(): BenchCase | null { return this.cases[this.index] ?? null; }
  get done(): boolean { return this.index >= this.cases.length; }
  /** Share of the whole test that is finished, 0 to 1. */
  get progress(): number {
    if (this.done) return 1;
    const within = Number.isNaN(this.began) ? 0 : (this.previous - this.began) / (this.warmUp + this.measure);
    return Math.min(1, (Math.max(0, this.index) + Math.min(1, within)) / this.cases.length);
  }

  private get measure(): number { return (this.current?.match && this.timing.matchMs) || this.timing.measureMs; }

  /** True while frames are not counted yet. */
  get settling(): boolean { return Number.isNaN(this.began) || this.previous - this.began < this.warmUp; }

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
    const took = nowMs - this.previous, warm = !this.settling;
    this.previous = nowMs;
    if (warm) {
      this.frames.push(took); this.anim.push(cost.animMs); this.draw.push(cost.drawMs);
      if (typeof cost.gpuMs === 'number') this.gpu.push(cost.gpuMs);
      if (c.match) { const { simMs = 0, physicsMs = 0 } = cost; this.sim.push(simMs); this.physics.push(physicsMs); this.busy.push(simMs + physicsMs + cost.animMs); }
      const f = this.facts, calls = Math.max(f.calls, facts.calls), triangles = Math.max(f.triangles, facts.triangles), scale = Math.min(f.scale, facts.scale), goal = f.goal && facts.goal ? Math.min(f.goal, facts.goal) as Facts['goal'] : facts.goal;
      Object.assign(f, facts); f.calls = calls; f.triangles = triangles; f.scale = scale; if (goal) f.goal = goal;
    }
    if (nowMs - this.began >= this.warmUp + this.measure && this.frames.length) this.finish(c);
  }

  private finish(c: BenchCase): void {
    this.results.push({
      ...c, ...summarise(this.frames), frames: this.frames.length,
      animMs: median(this.anim), drawMs: median(this.draw), gpuMs: this.gpu.length ? median(this.gpu) : null, ...this.facts, restarts: this.restarts,
      // What takes less than the browser's clock can tell shows only on average.
      ...(c.match && { animMs: mean(this.anim), simMs: mean(this.sim), physicsMs: mean(this.physics), worstMs: slowest(this.busy) }),
    });
    this.index++; this.restarts = 0;
    const next = this.previous;
    this.reset();
    if (this.timing.seamless) { this.began = this.previous = next; this.warmUp = 0; }
  }

  private reset(): void {
    this.began = this.previous = NaN; this.warmUp = this.timing.warmUpMs; this.frames = []; this.anim = []; this.draw = []; this.gpu = []; this.sim = []; this.physics = []; this.busy = []; this.facts = { ...NOTHING };
  }
}
