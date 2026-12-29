/** Somebody who has landed with a leg in the air lowers it by themselves, until it lies on the turf or on whoever is below it. */
import { hypot, qApply, qAxis, qMul, type Floats } from '../core/math';
import { closest, COUNT, PART, type BodyShapes } from './bodyShape';

/** A body on the turf: which build, and where all its parts are and how they are turned, 13 × 3 and 13 × 4. */
export interface Lying { state: string; build: number; at: Float64Array; turn: Float64Array }
/** What a leg needs to know about a joint: axes as the parent and as the child have them, and how far it goes, radians. */
export interface LegJoint { child: number; parent: number; frame: Float64Array; reach: Float64Array }

/** Height of an ankle that lies on the turf, and from which a leg is in the air, metres. */
const LIES = 0.1, HANGS = 0.15;
/** How fast a leg turns at most, radians a second, and how soon it does, radians a second². */
const PACE = 2.6, HURRY = 14;
/** How deep legs may sink into the turf and into others, and into the rest of their own body, which is soft, metres. */
const SINKS = 0.004, OWN = 0.025;
/** How far a turn about one axis of the hip may take it beyond what it can do about the others, radians. */
const GIVES = 0.1;
/** A leg that comes down slower than this share of its pace has arrived. */
const ARRIVED = 0.04;
const LEGS = [[PART.thighL, PART.calfL, PART.footL], [PART.thighR, PART.calfR, PART.footR]] as const;

export class Settling {
  private readonly t = new Float64Array(40);
  private readonly near = new Float64Array(6);
  /** The leg as it might be: three places, three turns, and three capsules. And as it is. */
  private readonly at = new Float64Array(9); private readonly turn = new Float64Array(12);
  private readonly ends = new Float64Array(18); private readonly was = new Float64Array(18);
  /** For each way to move, how much a turn that way lowers the ankle, and the axis. */
  private readonly gains = new Float64Array(4); private readonly axes = new Float64Array(12);
  /** Whether somebody still falls. */
  private stirs = false;
  /** Everybody's capsules. */
  private readonly all: Float64Array;
  /** The hip and the knee of each leg, by build. */
  private readonly joints: readonly (readonly [LegJoint, LegJoint])[][];

  constructor(private readonly shapes: BodyShapes, joints: readonly (readonly LegJoint[])[], most: number) {
    this.all = new Float64Array(most * COUNT * 6);
    this.joints = joints.map(list => LEGS.map(([thigh, calf]) => [list.find(j => j.child === thigh)!, list.find(j => j.child === calf)!] as const));
  }

  /** Moves both legs of `me` on by `dt`. `paces` is how fast each goes, −1 once it lies. Tells whether anything moved. */
  lower(me: Lying, paces: Float64Array, others: readonly Lying[], dt: number): boolean {
    let moved = false, placed = false;
    for (let side = 0; side < 2; side++) {
      const foot = LEGS[side][2] * 3;
      if (paces[side] < 0) continue;
      if (paces[side] === 0 && me.at[foot + 1] < HANGS) { paces[side] = -1; continue; }
      if (!placed) { this.placeAll(others); placed = true; }
      moved = this.lowerOne(me, side, paces, others, dt) || moved;
    }
    return moved;
  }

  private placeAll(others: readonly Lying[]): void {
    this.stirs = false;
    for (let n = 0; n < others.length; n++) {
      const o = others[n];
      if (o.state === 'falling') this.stirs = true;
      if (lies(o)) for (let k = 0; k < COUNT; k++) this.capsule(o.build, k, o.at, o.turn, k, this.all, (n * COUNT + k) * 6);
    }
  }
  private lowerOne(me: Lying, side: number, paces: Float64Array, others: readonly Lying[], dt: number): boolean {
    const { at, turn } = me, { t, gains } = this, leg = LEGS[side], [thigh, calf, foot] = leg, H = thigh * 3, K = calf * 3, A = foot * 3, top = at[A + 1];
    const [hip, knee] = this.joints[me.build][side], flat = Math.max(0.15, hypot(at[A] - at[H], at[A + 2] - at[H + 2]));
    const pace = Math.min(paces[side] + HURRY * dt, PACE, 0.7 * Math.sqrt(2 * HURRY * Math.max(0, top - LIES) / flat));
    // What each way to move does for the ankle: the hip folds, turns and goes sideways, and the knee folds.
    qMul(t, 0, turn, hip.parent * 4, hip.frame, 0); qMul(t, 4, turn, calf * 4, knee.frame, 4);
    let all = 0;
    for (let n = 0; n < 4; n++) {
      const J = n < 3 ? H : K, o = 12 + n * 3;
      qApply(t, o, t, n < 3 ? 0 : 4, n % 3 === 0 ? 1 : 0, n === 1 ? 1 : 0, n === 2 ? 1 : 0);
      gains[n] = t[o] * (at[A + 2] - at[J + 2]) - t[o + 2] * (at[A] - at[J]); all = Math.max(all, Math.abs(gains[n]));
      for (let c = 0; c < 3; c++) this.axes[n * 3 + c] = t[o + c];
    }
    const self = others.indexOf(me);
    for (let k = 0; k < 3; k++) this.capsule(me.build, leg[k], at, turn, leg[k], this.was, k * 6);
    // Each does its part as far as it can, so that a leg slides along whatever stops one of them. The others then do more.
    let able = 0;
    for (let n = 0; n < 4; n++) if (this.turned(me, side, n, pace * dt * gains[n] / Math.max(0.05, all), others, self)) able = Math.max(able, Math.abs(gains[n])); else gains[n] = 0;
    if (able > 0.05) for (let n = 0; n < 4; n++) this.turned(me, side, n, pace * dt * gains[n] * (1 / able - 1 / Math.max(0.05, all)), others, self);
    const went = (top - at[A + 1]) / dt;
    paces[side] = pace;
    // Whoever is in the way may still be falling and leave.
    if (went < ARRIVED * pace * flat || top - LIES < 0.005) paces[side] = top - LIES >= 0.005 && this.stirs ? 0 : -1;
    return went !== 0;
  }

  /** Turns a leg by as much of this angle as it can about the `n`-th of its axes. False when it cannot at all. */
  private turned(me: Lying, side: number, n: number, angle: number, others: readonly Lying[], self: number): boolean {
    const { at, turn } = me, leg = LEGS[side], { axes } = this;
    for (let part = 1; part > 0.2 && Math.abs(angle * part) > 1e-5; part /= 2) {
      for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) this.at[k * 3 + c] = at[leg[k] * 3 + c]; for (let c = 0; c < 4; c++) this.turn[k * 4 + c] = turn[leg[k] * 4 + c]; }
      this.spin(n < 3 ? 0 : 1, axes[n * 3], axes[n * 3 + 1], axes[n * 3 + 2], angle * part);
      for (let k = 0; k < 3; k++) this.capsule(me.build, leg[k], this.at, this.turn, k, this.ends, k * 6);
      if (!this.healthy(me, side, n) || !this.free(me, side, others)) continue;
      for (let k = 0; k < 3; k++) {
        for (let c = 0; c < 3; c++) at[leg[k] * 3 + c] = this.at[k * 3 + c];
        for (let c = 0; c < 4; c++) turn[leg[k] * 4 + c] = this.turn[k * 4 + c];
        for (let e = 0; e < 6; e++) { this.was[k * 6 + e] = this.ends[k * 6 + e]; if (self >= 0) this.all[(self * COUNT + leg[k]) * 6 + e] = this.ends[k * 6 + e]; }
      }
      return true;
    }
    return false;
  }
  /** Turns the leg from its `from`-th part on about that part's joint. */
  private spin(from: number, x: number, y: number, z: number, angle: number): void {
    const { t, at, turn } = this;
    qAxis(t, 8, x, y, z, angle);
    for (let k = from; k < 3; k++) {
      qMul(turn, k * 4, t, 8, turn, k * 4);
      if (k === from) continue;
      qApply(t, 12, t, 8, at[k * 3] - at[from * 3], at[k * 3 + 1] - at[from * 3 + 1], at[k * 3 + 2] - at[from * 3 + 2]);
      for (let c = 0; c < 3; c++) at[k * 3 + c] = at[from * 3 + c] + t[12 + c];
    }
  }
  /** Whether the hip can turn about its `axis`-th axis like that, or the knee fold: 3. A joint that was bent too far may not go further. */
  private healthy(me: Lying, side: number, axis: number): boolean {
    const { t } = this, joint = this.joints[me.build][side][axis < 3 ? 0 : 1], { reach } = joint, k = axis < 3 ? 0 : 4;
    this.bent(joint, axis < 3 ? me.turn : this.turn, axis < 3 ? joint.parent * 4 : 0, this.turn, k, 0); this.bent(joint, me.turn, joint.parent * 4, me.turn, joint.child * 4, 3);
    for (let c = 0; c < 3; c++) {
      const give = c === axis % 3 ? 0 : axis < 3 ? GIVES : 9, now = t[24 + c], was = t[27 + c];
      if (now < Math.min(reach[c * 2] - give, was - 1e-6) || now > Math.max(reach[c * 2 + 1] + give, was + 1e-6)) return false;
    }
    return true;
  }
  /** How far a joint is folded, turned and bent sideways, radians, into t[24 + o]. */
  private bent({ frame }: LegJoint, P: Floats, p: number, C: Floats, c: number, o: number): void {
    const { t } = this;
    qMul(t, 0, P, p, frame, 0); qMul(t, 4, C, c, frame, 4); t[0] = -t[0]; t[1] = -t[1]; t[2] = -t[2]; qMul(t, 8, t, 0, t, 4);
    const sign = t[11] < 0 ? -2 : 2;
    for (let k = 0; k < 3; k++) t[24 + o + k] = sign * Math.asin(Math.max(-1, Math.min(1, t[8 + k])));
  }
  /** Whether nothing is in the way: the turf, the rest of the body, or somebody else. What was too deep already may not get deeper. */
  private free(me: Lying, side: number, others: readonly Lying[]): boolean {
    const { ends, was, all, near } = this, leg = LEGS[side], mine = this.shapes[me.build].radius;
    for (let k = 0; k < 3; k++) {
      const r = mine[leg[k]];
      for (const e of [1, 4]) if (ends[k * 6 + e] < Math.min(r - SINKS, was[k * 6 + e] - 1e-6)) return false;
      for (let n = 0; n < others.length; n++) {
        const o = others[n]; if (!lies(o)) continue;
        const { radius } = this.shapes[o.build];
        for (let j = 0; j < COUNT; j++) {
          if (o === me && (j === leg[0] || j === leg[1] || j === leg[2] || k === 0 && j === PART.pelvis)) continue;
          const J = (n * COUNT + j) * 6, room = r + radius[j] - (o === me ? OWN : SINKS);
          closest(ends, k * 6, all, J, near);
          if (near[3] >= room) continue;
          const now = near[3]; closest(was, k * 6, all, J, near);
          if (now < near[3] - 1e-6) return false;
        }
      }
    }
    return true;
  }
  /** Both ends of the capsule of a part whose place and turn are the `k`-th of `at` and `turn`. */
  private capsule(build: number, part: number, at: Float64Array, turn: Float64Array, k: number, out: Float64Array, o: number): void {
    const { ends } = this.shapes[build];
    for (let e = 0; e < 6; e += 3) {
      qApply(out, o + e, turn, k * 4, ends[part * 6 + e], ends[part * 6 + e + 1], ends[part * 6 + e + 2]);
      for (let c = 0; c < 3; c++) out[o + e + c] += at[k * 3 + c];
    }
  }
}
const lies = (o: Lying): boolean => o.state === 'resting' || o.state === 'falling';
