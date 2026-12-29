/** Lets one player tackle another the way the game does, and watches both bodies. */
import { Animator, newAgent, type Carry } from '../../../src/anim/animator';
import { closest, COUNT, createShapes, handGap, overlap, PART, PARTS, shapeOf } from '../../../src/anim/bodyShape';
import { BONE, BONES, LEVEL_BONES } from '../../../src/anim/skeleton';
import { timing } from '../../../src/config/timing';
import { HITS, paceAfterHit, type HitId } from '../../../src/core/hits';
import { smooth, wrapAngle } from '../../../src/core/math';
import { clips, DEG, moves, players, restingHeight } from './run';

export const shapes = createShapes(players);
export const HIT_IDS = Object.keys(HITS) as HitId[];
export const BUILD_INDEXES = players.builds.map((_, b) => b);
/** Every combination of the values. */
export const gridOf = (...lists: readonly (readonly unknown[])[]): never => lists.reduce<unknown[][]>((all, list) => all.flatMap(row => list.map(x => [...row, x])), [[]]) as never;

export interface PairSetup { carry?: Carry; seed?: number; /** Where the tackler is when it starts, away from the right place. */ off?: [number, number, number]; hz?: number; /** Seconds of running before the hit. */ before?: number; /** Whether an arm goes round the neck. */ high?: boolean }
/** A carrier and a tackler, the hit starting at time 0. */
export class PairRun {
  readonly a; readonly b; readonly animator: Animator;
  time = 0;
  /** Rotation of every drawn bone a frame ago. */
  private last: Float32Array | null = null;
  /** Most that a bone turned in one frame, degrees. */
  jump = 0; jumpAt = '';
  constructor(readonly id: HitId, carrier: number, tackler: number, readonly speed: number, { carry = 'both', seed = 1, off = [0.12, 0.2, 0.3], hz = 60, before = 0.7, high = false }: PairSetup = {}) {
    const h = HITS[id];
    this.a = newAgent({ speed, build: carrier }); this.b = newAgent({ build: tackler, crouch: 0.6 });
    this.animator = new Animator(clips, moves, players, 2, seed);
    this.animator.carry(0, carry);
    // The tackler arrives from their own side, at a run.
    this.b.speed = h.side === 'front' ? 2.5 : Math.min(8.5, speed + 1);
    const heading = h.side === 'front' ? h.turn : h.side === 'behind' ? 0 : h.turn * 0.4;
    for (let t = -before; t < -1e-9; t += 1 / hz) {
      this.a.z = -speed * t;
      const x = h.x + off[0] * Math.sign(h.x), z = h.z + off[1] * Math.sign(h.z || 1);
      this.b.heading = heading + off[2] * 0; this.b.x = x + Math.sin(heading) * this.b.speed * t * (h.side === 'behind' ? 0 : 1); this.b.z = z - (h.side === 'behind' ? speed : Math.cos(heading) * this.b.speed) * t;
      this.animator.update(1 / hz, [this.a, this.b]);
    }
    this.a.z = 0;
    this.from = [this.b.x, this.b.z, this.b.heading];
    this.animator.hit(0, 1, id, 0, high);
  }
  private readonly from: number[];
  /** Moves the pair as the rules do: the carrier slows down, the tackler goes to their place. */
  step(dt: number): void {
    const h = HITS[this.id], { a, b } = this, s = paceAfterHit(this.speed, this.time + dt / 2);
    this.time += dt;
    a.accel = (s - a.speed) / dt; a.speed = b.speed = s; a.z -= s * dt; b.accel = 0; b.crouch = 0;
    const w = smooth(this.time / timing.align), start = this.from, travelled = a.z;
    b.x = start[0] + (h.x - start[0]) * w; b.z = travelled + start[1] + (h.z - start[1]) * w; b.heading = start[2] + wrapAngle(h.turn - start[2]) * w;
    this.animator.update(dt, [a, b]);
    this.watch();
  }
  private watch(): void {
    const { pose } = this.animator, N = pose.length / 24;
    if (pose.some(Number.isNaN)) throw new Error('the pose holds something that is not a number');
    // Nothing is attached to the root itself.
    if (this.last) for (const i of [0, 1]) for (const bone of LEVEL_BONES[0]) if (bone) {
      let trace = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[(i * N + bone) * 12 + r * 4 + c] * this.last[(i * N + bone) * 12 + r * 4 + c];
      const turn = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG;
      if (turn > this.jump) { this.jump = turn; this.jumpAt = `${i ? 'tackler' : 'carrier'} ${BONES[bone].name} at ${this.time.toFixed(2)}`; }
    }
    this.last = pose.slice();
  }
  /** Deepest cut between the two, metres, and which parts. */
  deepest(): { depth: number; parts: string } {
    const one = shapeOf(shapes, this.animator, 0), two = shapeOf(shapes, this.animator, 1), near = new Float64Array(6);
    let worst = { depth: 0, parts: '' };
    for (let i = 0; i < COUNT; i++) for (let j = 0; j < COUNT; j++) {
      closest(one, i * 6, two, j * 6, near);
      const depth = shapes[this.a.build].radius[i] + shapes[this.b.build].radius[j] - near[3];
      if (depth > worst.depth) worst = { depth, parts: `carrier's ${PARTS[i]}, tackler's ${PARTS[j]}` };
    }
    return worst;
  }
  joint(agent: number, name: string): [number, number, number] { const p = new Float32Array(3); this.animator.jointWorld(agent, BONE[name], p); return [p[0], p[1], p[2]]; }
}

/** How near a tackler's hands and forearms come to the head and neck of the carrier, and how far above the shoulders a hand is then, metres, while the tackle is judged. */
export function neckOf(id: HitId, carrier: number, tackler: number, speed: number, high: boolean): { near: number; up: number } {
  const r = new PairRun(id, carrier, tackler, speed, { high }), near = new Float64Array(6), palm = new Float64Array(6), out = { near: 9, up: -9 }, head = PART.head * 6;
  while (r.time < 0.3 - 1e-6) {
    r.step(1 / 60); if (r.time < 0.15 - 1e-6) continue;
    const a = shapeOf(shapes, r.animator, 0), b = shapeOf(shapes, r.animator, 1), { radius } = shapes[carrier], neck = r.joint(0, 'neck1'), shoulders = (r.joint(0, 'upperArmL')[1] + r.joint(0, 'upperArmR')[1]) / 2;
    // The neck has no capsule of its own.
    const both = Float64Array.from([...a.slice(head, head + 3), ...neck]);
    for (const [hand, fore] of [['handL', PART.foreArmL], ['handR', PART.foreArmR]] as const) {
      const p = r.joint(1, hand); palm.set([...p, ...p]); let gap = Infinity;
      for (const [line, own] of [[palm, 0.03], [b.slice(fore * 6, fore * 6 + 6), shapes[tackler].radius[fore]]] as const) { closest(both, 0, line, 0, near); gap = Math.min(gap, near[3] - own - radius[PART.head] * (1 - 0.35 * near[4])); }
      if (gap < 0.12) out.up = Math.max(out.up, p[1] - shoulders); out.near = Math.min(out.near, gap);
    }
  }
  return out;
}

/** Plays one hit to its end. */
export function tackling(id: HitId, carrier: number, tackler: number, speed: number, setup: PairSetup = {}) {
  const r = new PairRun(id, carrier, tackler, speed, setup), hz = setup.hz ?? 60;
  const out = { worstHandGap: 0, handAt: '', worstOverlap: 0, overlapAt: '', largestJump: 0, jumpAt: '', lowestFoot: 9, highestStandingFoot: -9, speedAfterHit: 9 };
  let before = r.joint(0, 'pelvis');
  while (r.time < moves.get(id).seconds - 1e-6) {
    r.step(1 / hz);
    const t = r.time;
    // Arms that go up to the neck have further to go.
    if (t >= (setup.high ? 0.21 : timing.align) - 1e-6 && t <= timing.fallAfter + 1e-6) for (const h of [0, 1] as const) {
      const gap = handGap(shapes, r.animator, 1, h, 0);
      if (gap > out.worstHandGap) { out.worstHandGap = gap; out.handAt = `${h ? 'right' : 'left'} at ${t.toFixed(2)}`; }
    }
    if (t >= timing.align - 1e-6) {
      const { depth, parts } = r.deepest();
      if (depth > out.worstOverlap) { out.worstOverlap = depth; out.overlapAt = `${parts} at ${t.toFixed(2)}`; }
    }
    [0, 1].forEach(i => ['toeL', 'toeR'].forEach((n, k) => {
      const y = r.joint(i, n)[1] - restingHeight(i ? tackler : carrier);
      // The skin of the ball of the foot is this far under its joint.
      out.lowestFoot = Math.min(out.lowestFoot, y);
      if (r.animator.planted[i * 2 + k]) out.highestStandingFoot = Math.max(out.highestStandingFoot, y);
    }));
    const now = r.joint(0, 'pelvis');
    if (t > timing.align && t < timing.fallAfter) out.speedAfterHit = Math.min(out.speedAfterHit, Math.hypot(now[0] - before[0], now[2] - before[2]) * hz);
    before = now;
  }
  out.largestJump = r.jump; out.jumpAt = r.jumpAt;
  return out;
}
/** `overlap` is what the game itself measures. */
export { handGap, overlap };
