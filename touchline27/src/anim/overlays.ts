import type { Floats } from '../core/math';
import { qBlend, smooth } from '../core/math';
import { sampleMove, type Move } from './moves';
import { BONES } from './skeleton';

/** Seconds in which the arms go over to such a move and come back from it. */
const TIME = { in: 0.12, out: 0.35 };
/** For each player: the newest move, and the one before it while it fades out. */
const SLOTS = 2;
const none = new Float64Array(3);

/** Upper-body moves of somebody who is being tackled or is on the ground, such as an offload. They have the arms, and the body goes on falling. */
export class Overlays {
  private readonly moves: (Move | null)[];
  private readonly time: Float64Array;
  private readonly rate: Float64Array;
  private readonly weight: Float64Array;
  private readonly ends: Uint8Array;
  private readonly act = new Float64Array(BONES.length * 4);

  /** `arms` says which bones they have. */
  constructor(count: number, private readonly arms: readonly boolean[]) {
    const n = count * SLOTS;
    this.moves = Array<Move | null>(n).fill(null); this.time = new Float64Array(n); this.rate = new Float64Array(n); this.weight = new Float64Array(n); this.ends = new Uint8Array(n);
  }

  play(i: number, move: Move, at: number, rate: number): void {
    const { moves, time, weight, ends } = this, k = i * SLOTS;
    if (moves[k]) { moves[k + 1] = moves[k]; time[k + 1] = time[k]; this.rate[k + 1] = this.rate[k]; weight[k + 1] = weight[k]; ends[k + 1] = 1; }
    moves[k] = move; time[k] = at; this.rate[k] = rate; weight[k] = 0; ends[k] = 0;
  }
  /** Gives the arms back bit by bit. */
  drop(i: number): void { this.ends.fill(1, i * SLOTS, (i + 1) * SLOTS); }
  /** Gives them back at once. */
  clear(i: number): void { this.moves.fill(null, i * SLOTS, (i + 1) * SLOTS); this.weight.fill(0, i * SLOTS, (i + 1) * SLOTS); }

  advance(i: number, dt: number): void {
    const { moves, time, weight, ends } = this;
    for (let k = i * SLOTS; k < (i + 1) * SLOTS; k++) {
      const move = moves[k];
      if (!move) continue;
      time[k] += dt * this.rate[k];
      if (time[k] > move.seconds - TIME.out) ends[k] = 1;
      weight[k] = ends[k] ? weight[k] - dt / TIME.out : Math.min(1, weight[k] + dt / TIME.in);
      if (weight[k] <= 0) { moves[k] = null; weight[k] = 0; }
    }
  }

  /** How much of the arms such moves have now, 0–1. */
  share(i: number): number { const k = i * SLOTS; return 1 - (1 - smooth(this.weight[k])) * (1 - smooth(this.weight[k + 1])); }
  /** Arms that they need for themselves even while those carry the ball: 1 left, 2 right, 3 both. */
  owned(i: number): number { const k = i * SLOTS; return this.ends[k] ? 0 : this.moves[k]?.arms ?? 0; }

  /** Lays the arms over the local rotations. */
  apply(i: number, bones: readonly number[], local: Floats): void {
    for (let s = SLOTS - 1; s >= 0; s--) {
      const k = i * SLOTS + s, move = this.moves[k], w = smooth(this.weight[k]);
      if (!move || w <= 0) continue;
      sampleMove(move, this.time[k], bones, this.act, none);
      for (let n = 0; n < bones.length; n++) { const b = bones[n]; if (this.arms[b]) qBlend(local, b * 4, local, b * 4, this.act, b * 4, w); }
    }
  }
}
