/** Players whom a test moves and gives moves to by hand, frame by frame, with an eye on every bone and foot. */
import { Animator, newAgent, type AgentState } from '../../../src/anim/animator';
import { BONE, BONES, LEVEL_BONES } from '../../../src/anim/skeleton';
import type { Falls } from '../../../src/anim/falls';
import { handGap, shapes } from './pair';
import { clips, DEG, moves, players } from './run';

const N = BONES.length;
export class Live {
  readonly agents: AgentState[]; readonly animator: Animator;
  time = 0; jump = 0; jumpAt = ''; slide = 0;
  drive: ((time: number, dt: number) => void) | null = null;
  private last: Float32Array | null = null;
  private anchors: ([number, number] | null)[];
  constructor(agents: Partial<AgentState>[], { seed = 1, falls = null }: { seed?: number; falls?: Falls | null } = {}) {
    this.agents = agents.map(a => newAgent(a)); this.animator = new Animator(clips, moves, players, agents.length, seed); this.animator.setFalls(falls); this.anchors = Array(agents.length * 2).fill(null);
  }
  step(dt = 1 / 60): void { this.time += dt; this.drive?.(this.time, dt); this.animator.update(dt, this.agents); this.watch(); }
  go(seconds: number): this { for (let n = Math.round(seconds * 60); n > 0; n--) this.step(); return this; }
  /** Forgets the last pose, so that the next one may be anywhere. */
  fresh(): void { this.last = null; this.jump = 0; this.anchors.fill(null); }
  joint(i: number, name: string): [number, number, number] { const p = new Float32Array(3); this.animator.jointWorld(i, BONE[name], p); return [p[0], p[1], p[2]]; }
  hips(i: number): number { return this.joint(i, 'pelvis')[1]; }
  /** How far a joint is from where another world has it. */
  apart(i: number, name: string, other: Live): number { const a = this.joint(i, name), b = other.joint(i, name); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  private watch(): void {
    const { pose, planted } = this.animator;
    if (pose.some(Number.isNaN)) throw new Error('the pose holds something that is not a number');
    if (this.last) for (let i = 0; i < this.agents.length; i++) for (const bone of LEVEL_BONES[this.agents[i].level]) if (bone) {
      const k = (i * N + bone) * 12; let trace = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[k + r * 4 + c] * this.last[k + r * 4 + c];
      const turn = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG;
      if (turn > this.jump) { this.jump = turn; this.jumpAt = `${i} ${BONES[bone].name} at ${this.time.toFixed(2)}`; }
    }
    this.last = pose.slice();
    for (let f = 0; f < this.anchors.length; f++) {
      const p = this.joint(f >> 1, f % 2 ? 'toeR' : 'toeL'); if (!planted[f]) { this.anchors[f] = null; continue; }
      const from = this.anchors[f] ??= [p[0], p[2]]; this.slide = Math.max(this.slide, Math.hypot(p[0] - from[0], p[2] - from[1]));
    }
  }
}
/** How far a hand is from another player's body. */
export const shapesGap = (w: Live, player: number, hand: 0 | 1, other: number): number => handGap(shapes, w.animator, player, hand, other);
