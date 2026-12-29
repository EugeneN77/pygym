/** Drives one animated player the way the game does, and watches the body. */
import { Animator, newAgent, type AgentState } from '../../../src/anim/animator';
import type { MoveSet } from '../../../src/anim/moves';
import { BONE, BONES, LEVEL_BONES } from '../../../src/anim/skeleton';
import { clips } from './gait';
import { DEG, moves, players } from './human';

export { clips, DEG, moves, players };


/** Height of the ball of the foot when standing flat. */
export function restingHeight(build: number): number {
  let y = 0;
  for (let i = BONE.toeL; i >= 0; i = BONES[i].parent) y += players.bindLocal[(build * BONES.length + i) * 3 + 1];
  return y;
}

/** Moves one agent through a script and watches what its body does. */
export class Run {
  readonly a: AgentState;
  readonly animator: Animator;
  time = 0;
  maxFootSlide = 0; maxJointStepDeg = 0; anyNaN = false; highestPlant = 0; plantedFrames = 0; frames = 0; lowestToe = 9;
  private anchor: ([number, number] | null)[] = [null, null];
  private last: Float32Array | null = null;
  constructor(start: Partial<AgentState> = {}, seed = 1, set: MoveSet = moves) {
    this.a = newAgent(start);
    this.animator = new Animator(clips, set, players, 1, seed);
  }
  /** Same rules as the game: long frames only simulate a quarter of a second. */
  step(dt: number, drive?: (t: number, a: AgentState) => void) {
    const a = this.a, move = Math.min(dt, 0.25);
    const before = a.speed;
    this.time += move; drive?.(this.time, a);
    a.accel = (a.speed - before) / move;
    a.heading += a.turnRate * move;
    a.x += Math.sin(a.heading + a.drift) * a.speed * move; a.z -= Math.cos(a.heading + a.drift) * a.speed * move;
    this.animator.update(dt, [a]);
    this.watch();
  }
  watch() {
    const p = new Float32Array(3), { animator } = this;
    this.frames++;
    for (const [foot, bone] of [BONE.toeL, BONE.toeR].entries()) {
      animator.jointWorld(0, bone, p);
      this.lowestToe = Math.min(this.lowestToe, p[1]);
      if (!animator.planted[foot]) { this.anchor[foot] = null; continue; }
      this.plantedFrames++;
      const from = this.anchor[foot] ??= [p[0], p[2]];
      this.maxFootSlide = Math.max(this.maxFootSlide, Math.hypot(p[0] - from[0], p[2] - from[1]));
      this.highestPlant = Math.max(this.highestPlant, p[1]);
    }
    const pose = animator.pose;
    if (pose.some(Number.isNaN)) this.anyNaN = true;
    if (this.last) for (const b of LEVEL_BONES[this.a.level]) {
      let trace = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[b * 12 + r * 4 + c] * this.last[b * 12 + r * 4 + c];
      this.maxJointStepDeg = Math.max(this.maxJointStepDeg, Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG);
    }
    this.last = pose.slice();
  }
  go(seconds: number, hz = 60, drive?: (t: number, a: AgentState) => void): this {
    for (let i = 0; i < Math.round(seconds * hz); i++) this.step(1 / hz, drive);
    return this;
  }
}
