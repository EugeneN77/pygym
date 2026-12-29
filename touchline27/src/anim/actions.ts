import type { Move } from './moves';

/** Whoever holds on to others for long leans in and gives way a little: by so many seconds of the move, and how long that takes. */
const SWAY = { by: 0.07, takes: 1.4 };

/** Which move each player is in, how far into it they are, and what they were doing before. */
export class Actions {
  readonly move: (Move | null)[];
  /** Seconds since the move began. */
  readonly time: Float64Array;
  /** The movement before the last change, which carries on underneath while the new one fades in. */
  readonly previous: (Move | null)[];
  readonly previousTime: Float64Array;
  private readonly rate: Float64Array;
  private readonly previousRate: Float64Array;
  /** Set while a player lies on the ground: their move stays at its end until another one takes over. */
  readonly down: Uint8Array;
  /** Seconds into the move at which it waits until another one takes over, swaying a little, and seconds that it has waited so far. */
  private readonly waits: Float64Array;
  private readonly waited: Float64Array;
  /** Set when a different move, or none, has taken over since the last frame. */
  private readonly changed: Uint8Array;

  constructor(count: number) {
    this.move = Array<Move | null>(count).fill(null); this.previous = Array<Move | null>(count).fill(null);
    this.time = new Float64Array(count); this.previousTime = new Float64Array(count);
    this.rate = new Float64Array(count).fill(1); this.previousRate = new Float64Array(count).fill(1);
    this.waits = new Float64Array(count).fill(Infinity); this.waited = new Float64Array(count);
    this.changed = new Uint8Array(count); this.down = new Uint8Array(count);
  }

  play(agent: number, move: Move, at: number, rate: number): void {
    this.change(agent, move);
    this.time[agent] = at; this.rate[agent] = rate;
  }

  stop(agent: number): void { if (this.move[agent]) this.change(agent, null); }
  /** Has the move wait once it has got so far. */
  wait(agent: number, at: number): void { this.waits[agent] = at; this.waited[agent] = 0; }
  /** Forgets everything about a player. */
  clear(agent: number): void { this.move[agent] = this.previous[agent] = null; this.changed[agent] = this.down[agent] = 0; this.waits[agent] = Infinity; }

  /** Moves on by `dt`, however long that is, and says whether the player is now in a different move than at the last frame. */
  advance(agent: number, dt: number): boolean {
    const move = this.move[agent];
    this.previousTime[agent] += dt * this.previousRate[agent];
    if (move && (this.time[agent] += dt * this.rate[agent]) > move.seconds) {
      if (this.down[agent] || move.stays) this.time[agent] = move.seconds; else this.change(agent, null);
    } else if (move && this.time[agent] - this.sway(agent) > this.waits[agent]) { this.waited[agent] += dt; this.time[agent] = this.waits[agent] + this.sway(agent); }
    const changed = this.changed[agent] === 1;
    this.changed[agent] = 0;
    return changed;
  }

  private sway(agent: number): number { return SWAY.by * (1 - Math.cos(this.waited[agent] * 2 * Math.PI / SWAY.takes)) / 2; }

  /** How far into the movement before the last change the player was one step of `dt` ago. */
  before(agent: number, dt: number): number { return this.previousTime[agent] - dt * this.previousRate[agent]; }

  private change(agent: number, to: Move | null): void {
    // Several changes within one frame count as one, from what was last on screen.
    if (!this.changed[agent]) {
      this.previous[agent] = this.move[agent]; this.previousTime[agent] = this.time[agent]; this.previousRate[agent] = this.rate[agent];
    }
    this.move[agent] = to; this.changed[agent] = 1; this.waits[agent] = Infinity;
  }
}
