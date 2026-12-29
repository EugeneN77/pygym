/** Forms rucks, scrums and lineouts out of real players, and watches hands, bodies and feet. */
import { Animator, newAgent, type AgentState } from '../../../src/anim/animator';
import { BONE } from '../../../src/anim/skeleton';
import type { Move } from '../../../src/anim/moves';
import { HOLDS, type Slot } from '../../../src/core/holds';
import { ballOf } from './ball';
import { qinv, qrotate } from '../../../pipeline/bvh';
import { ballIn } from '../../../src/core/ball';
import { body, bone, shape, type V } from './human';
import { overlap, handGap, shapes } from './pair';
import { clips, moves, players, Run } from './run';

export type Kind = keyof typeof HOLDS;
export interface Bound { agent: number; hand: 0 | 1; on: number }
/** Bodies that usually play in each place, by the order of the slots. */
const USUAL: Record<Kind, readonly number[]> = { ruck: [3, 1, 3, 0, 1, 2, 3, 4], steal: [3, 1], scrum: [0, 1, 0, 0, 1, 0], lineout: [1, 2, 0, 1, 2, 0], pack: [0, 1, 0, 2, 2, 1, 1, 3, 0, 1, 0, 2, 2, 1, 1, 3], lineFront: [1, 0, 2, 0, 1, 2, 1, 3, 1, 0, 2, 0, 1, 2, 1, 3], lineMiddle: [1, 0, 2, 1, 0, 2, 1, 3, 1, 0, 2, 1, 0, 2, 1, 3] };
/** Seconds into the drive that follows a scrum's bind. */
const BIND = 1;

export interface FormedSetup { builds?: readonly number[]; hz?: number; seed?: number; /** Metres a second that all of them move together. */ speed?: number; /** Other places than those in `HOLDS`. */ slots?: readonly Slot[]; /** When a scrum starts to drive. */ drive?: number }
export class Formation {
  readonly agents: AgentState[]; readonly animator: Animator; readonly slots: readonly Slot[];
  readonly bound: Bound[] = []; readonly pairs: [number, number][] = [];
  time = 0;
  constructor(readonly kind: Kind, { builds = USUAL[kind], hz = 60, seed = 1, speed = 0, slots = HOLDS[kind], drive = BIND }: FormedSetup = {}) {
    this.drives = drive;
    this.slots = slots; this.hz = hz; this.speed = speed;
    this.agents = this.slots.map((s, i) => newAgent({ build: builds[i % builds.length], x: s.x, z: s.z, heading: s.turn, crouch: 0.4 }));
    this.animator = new Animator(clips, moves, players, this.slots.length, seed);
    for (let k = 0; k < hz / 2; k++) this.animator.update(1 / hz, this.agents);
    this.slots.forEach((s, i) => {
      this.start(s, i, s.move);
      if (s.on !== undefined) this.bound.push({ agent: i, hand: 0, on: s.on }, { agent: i, hand: 1, on: s.also ?? s.on });
      for (let j = 0; j < i; j++) this.pairs.push([j, i]);
    });
  }
  private readonly hz: number; private readonly speed: number; private readonly drives: number;
  private start(s: Slot, i: number, move: Slot['move']): void {
    if (move === 'idle') return;
    if (s.on === undefined) this.animator.play(i, move, { mirror: false }); else this.animator.bind(i, move, s.on, 0, s.also, s.grips);
  }
  step(): void {
    const dt = 1 / this.hz;
    if ((this.kind === 'scrum' || this.kind === 'pack') && this.time < this.drives && this.time + dt >= this.drives - 1e-9) this.slots.forEach((s, i) => this.start(s, i, s.move === 'packBind' ? 'packDrive' : 'scrumDrive'));
    this.time += dt;
    // Everybody who is bound goes the way of the first team, as in a drive.
    this.agents.forEach((a, i) => { if (this.slots[i].on !== undefined) a.z -= this.speed * dt; a.speed = 0; });
    this.animator.update(dt, this.agents);
    if (this.animator.pose.some(Number.isNaN)) throw new Error('the pose holds something that is not a number');
  }
  go(seconds: number): this { while (this.time < seconds - 1e-9) this.step(); return this; }
}
/** When everybody has hold of each other. */
export const READY: Record<Kind, number> = { ruck: 1.1, steal: 0.8, scrum: 1.6, lineout: 0.9, pack: 1.6, lineFront: 0.9, lineMiddle: 0.9 };
export const formed = (kind: Kind, setup?: FormedSetup): Formation => new Formation(kind, setup).go(READY[kind]);

/** The worst of a whole ruck, scrum or lineout, from hands on until just before they let go. */
export function worstOf(kind: Kind, setup: FormedSetup, from: number, to: number): { gap: number; gapAt: string; depth: number; depthAt: string } {
  const s = new Formation(kind, setup).go(from), worst = { gap: 0, gapAt: '', depth: 0, depthAt: '' }, name = (i: number) => `${s.slots[i].role} (${i})`;
  for (; s.time < to; s.step()) {
    for (const b of s.bound) { const g = handGap(shapes, s.animator, b.agent, b.hand, b.on); if (g > worst.gap) { worst.gap = g; worst.gapAt = `${b.hand ? 'right' : 'left'} hand of ${name(b.agent)} at ${s.time.toFixed(2)}`; } }
    for (const [a, b] of s.pairs) { const d = overlap(shapes, s.animator, a, b); if (d > worst.depth) { worst.depth = d; worst.depthAt = `${name(a)} and ${name(b)} at ${s.time.toFixed(2)}`; } }
  }
  return worst;
}

/** Where a bone of somebody is. */
export const partOf = (s: Formation, agent: number, name: string): V => place(s, agent, name);
const place = (s: Formation, agent: number, name: string): V => { const o = new Float64Array(7); s.animator.bone(agent, BONE[name], o); return [o[0], o[1], o[2]]; };
export const hipHeightOf = (s: Formation, agent: number): number => place(s, agent, 'pelvis')[1];
/** How much higher the shoulders are than the hip joints. */
export const shoulderOverHip = (s: Formation, agent: number): number =>
  (place(s, agent, 'upperArmL')[1] + place(s, agent, 'upperArmR')[1] - place(s, agent, 'thighL')[1] - place(s, agent, 'thighR')[1]) / 2;

/** One player doing a move while the game takes them forwards at a steady speed. */
export function driving(id: 'scrumDrive' | 'bindDrive' | 'clearOut', speed: number, build = 3): Run {
  const r = new Run({ build, speed: 0 }).go(0.5);
  r.a.x = r.a.z = 0; r.animator.play(0, id); r.maxFootSlide = 0;
  return Object.assign(r, { pace: speed });
}
/** Steps through a drive and measures the distance between the places where each foot lands. */
export function steps(r: Run): { longest: number; count: number; slip: number } {
  const pace = (r as Run & { pace: number }).pace, m = moves.get(r.animator.current(0)!), p = new Float32Array(3), landed: ([number, number] | null)[] = [null, null], down = [true, true];
  let longest = 0, count = 0;
  for (let f = 0; f < Math.floor(m.seconds * 60) - 1; f++) {
    r.a.z -= pace / 60; r.animator.update(1 / 60, [r.a]); r.watch();
    [BONE.toeL, BONE.toeR].forEach((b, k) => {
      const on = r.animator.planted[k] === 1;
      if (on && !down[k]) {
        r.animator.jointWorld(0, b, p); count++;
        if (landed[k]) longest = Math.max(longest, Math.hypot(p[0] - landed[k]![0], p[2] - landed[k]![1]));
      }
      if (on) { r.animator.jointWorld(0, b, p); landed[k] = [p[0], p[2]]; }
      down[k] = on;
    });
  }
  return { longest, count, slip: r.maxFootSlide };
}

/** How far the ball ends up behind the line from hips to breastbone, as the player who is down faces, metres. */
export function ballBehindBody(m: Move): number {
  const s = shape(m, m.seconds), ball = ballOf(m, s).at;
  return ball[2] - Math.max(bone(s, 'pelvis')[2], bone(s, 'spine4')[2]);
}
/** How far the boot is from the skin of a ball that is still in the hands, metres. */
export function bootToHeldBall(m: Move, t: number): number {
  const s = shape(m, t), ball = ballOf(m, s), skin = body.points(s, 'feet'), un = qinv(ball.turn);
  let deep = -9;
  for (let i = 0; i < skin.length; i += 3) deep = Math.max(deep, ballIn(...qrotate(un, [skin[i] - ball.at[0], skin[i + 1] - ball.at[1], skin[i + 2] - ball.at[2]])));
  return Math.abs(deep);
}
/** Where the ball lies that the player who is down has laid back. */
export function ballOnGround(s: Formation, agent: number): { at: V; turn: ReturnType<typeof ballOf>['turn'] } {
  const m = moves.get('presentBall'), { at, turn } = ballOf(m, shape(m, m.seconds)), slot = s.slots[agent];
  if (slot.turn !== 0) throw new Error('only for somebody who faces ahead');
  return { at: [at[0] + slot.x, at[1], at[2] + slot.z], turn };
}
/** How far the palm of a hand is from the skin of a ball, metres. */
export function palmToBall(s: Formation, agent: number, hand: 0 | 1, ball: ReturnType<typeof ballOnGround>): number {
  const o = new Float64Array(7), p = shapes[s.agents[agent].build].palm;
  s.animator.bone(agent, hand ? BONE.handR : BONE.handL, o);
  const palm = qrotate([o[3], o[4], o[5], o[6]], [p[hand * 6], p[hand * 6 + 1], p[hand * 6 + 2]]);
  return Math.abs(ballIn(...qrotate(qinv(ball.turn), [o[0] + palm[0] - ball.at[0], o[1] + palm[1] - ball.at[1], o[2] + palm[2] - ball.at[2]])));
}
/** Milliseconds that so many players who run cost in each frame together with a ruck or a scrum of eight, the middle one of many. */
export function holdCost(kind: 'ruck' | 'pack', run: number): number {
  const costs: number[] = [];
  for (let n = 0; n < 4; n++) {
    const slots: readonly Slot[] = HOLDS[kind], agents = [...slots.map((s, i) => newAgent({ build: i % 6, x: s.x, z: s.z, heading: s.turn })), ...Array.from({ length: run }, (_, i) => newAgent({ build: i % 6, x: 5 + i * 2, speed: 6 }))];
    const a = new Animator(clips, moves, players, agents.length, 3);
    for (let f = 0; f < 30; f++) a.update(1 / 60, agents);
    slots.forEach((s, i) => { if (s.on === undefined) a.play(i, s.move as 'digPass', { mirror: false }); else a.bind(i, s.move as 'clearOut', s.on, 0, s.also, s.grips); });
    for (let f = 0; f < 96; f++) { const t = performance.now(); a.update(1 / 60, agents); if (n) costs.push(performance.now() - t); }
  }
  return costs.sort((x, y) => x - y)[costs.length >> 1];
}
