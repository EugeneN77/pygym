import { clamp, qApply, qBlend, qMul, qMulInv, smooth, type Floats } from '../core/math';
import type { Move, MoveSet } from './moves';
import { bendLimb, type Limb } from './reach';
import { BONE, BONES } from './skeleton';

/** How a player holds the ball. */
export type Carry = 'none' | 'left' | 'right' | 'both';

const N = BONES.length;
/** Lowest that the middle of the ball and the joints of the fingers go, metres. */
const ON_TURF = { ball: 0.095, finger: 0.012 };
/** Seconds an arm takes to come into or out of its hold, the grip to change, and the ball to change hands. */
const TIME = { arm: 0.2, grip: 0.2, second: 0.14, again: 0.4, swap: 0.24, settle: 0.12 };
/** How fast a hand sinks that the ball had kept up over the turf, m/s. */
const SINKS = 0.5;
const under = (top: string) => BONES.map((_, i) => i).filter(i => { for (let b = i; b >= 0; b = BONES[b].parent) if (BONES[b].name === top) return i !== BONE.ballSocket; return false; });
const ARMS = ['L', 'R'].map(s => under(`clavicle${s}`));
const HANDS = ['L', 'R'].map(s => BONE[`hand${s}`]);
const FINGERS = ['L', 'R'].map(s => under(`hand${s}`).slice(1));

/**
 * Lays holding arms over any movement and keeps the ball in them.
 *
 * One hand is the main one: the ball is fixed to it. A second hand is steered onto the ball, so
 * the two always agree and either can let go without the ball moving.
 */
export class Carrying {
  private readonly holds: Uint8Array; // for each hand
  private readonly tucked: Uint8Array;
  private readonly main: Uint8Array;
  private readonly next: Uint8Array; // side the ball is on its way to: 0 none, 1 left, 2 right
  private readonly swap: Float32Array;
  private readonly arm: Float32Array; // how far each arm is in its hold
  private readonly grip: Float32Array; // 0 tucked, 1 between the palms
  private readonly second: Float32Array; // how firmly the other hand is on the ball
  private readonly slow: Uint8Array; // 1 while the other hand comes back to the ball after a fall
  private readonly lifted: Float32Array; // how far the turf has the hand and the ball up, metres
  private readonly on: Uint8Array;
  private readonly coming: Uint8Array; // 1 until a ball from elsewhere has been taken into the hands
  private readonly fast: Uint8Array; // 1 while such a ball settles: it comes in at speed and slows down, where one that changes hands starts slowly
  private readonly stays: Float32Array; // how far a hand that has just become the main one was on the ball, 0 to 1, and there it stays
  private readonly at: Float64Array; // ball position and rotation
  private readonly left: Float64Array; // what is still to fade after changing hands: position, seconds so far, rotation
  private readonly poses: Float64Array[]; // tucked left, tucked right, both
  private readonly t = new Float64Array(20);

  constructor(count: number, private readonly moves: MoveSet, sample: (move: Move, out: Float64Array) => void) {
    this.holds = new Uint8Array(count * 2); this.tucked = new Uint8Array(count); this.main = new Uint8Array(count).fill(1);
    this.next = new Uint8Array(count); this.swap = new Float32Array(count); this.arm = new Float32Array(count * 2);
    this.grip = new Float32Array(count).fill(1); this.second = new Float32Array(count); this.on = new Uint8Array(count); this.slow = new Uint8Array(count); this.lifted = new Float32Array(count); this.coming = new Uint8Array(count); this.fast = new Uint8Array(count); this.stays = new Float32Array(count);
    this.at = new Float64Array(count * 7); this.left = new Float64Array(count * 8);
    this.poses = (['carryL', 'carryR', 'carryBoth'] as const).map(id => { const out = new Float64Array(N * 4); sample(moves.get(id), out); return out; });
  }

  /** `from` is where the ball is now, if it comes from somewhere: seven numbers. It settles into the hands from there. */
  set(i: number, how: Carry, from?: ArrayLike<number>): void {
    const { holds } = this, side = how === 'left' ? 0 : 1, held = holds[i * 2] + holds[i * 2 + 1];
    if (from && !held && how !== 'none') { for (let c = 0; c < 7; c++) this.at[i * 7 + c] = from[c]; this.coming[i] = 1; }
    this.next[i] = 0;
    if (how === 'none') { holds[i * 2] = holds[i * 2 + 1] = 0; return; }
    if (how === 'both') { if (!held) this.main[i] = 1; holds[i * 2] = holds[i * 2 + 1] = 1; this.tucked[i] = 0; return; }
    // From one side to the other the ball goes through both hands.
    if (held && !holds[i * 2 + side]) { holds[i * 2] = holds[i * 2 + 1] = 1; this.tucked[i] = 0; this.next[i] = side + 1; this.swap[i] = 0; return; }
    holds[i * 2 + side] = 1; holds[i * 2 + 1 - side] = 0; this.tucked[i] = 1;
    if (!held) { this.main[i] = side; this.grip[i] = 0; }
  }

  /** Empties the hands and forgets what they did. */
  clear(i: number): void {
    this.holds.fill(0, i * 2, i * 2 + 2); this.arm.fill(0, i * 2, i * 2 + 2); this.main[i] = 1; this.grip[i] = 1;
    this.tucked[i] = this.next[i] = this.second[i] = this.slow[i] = this.lifted[i] = this.on[i] = this.coming[i] = 0;
  }

  hold(i: number, hand: 0 | 1, on: boolean): void {
    const held = this.holds[i * 2] + this.holds[i * 2 + 1];
    if (on && !held) { this.main[i] = hand; this.tucked[i] = 0; this.grip[i] = 1; }
    this.holds[i * 2 + hand] = Number(on); this.next[i] = 0;
  }

  /** One hand throws the ball, so the other one goes. */
  throws(i: number, hand: 0 | 1): void { if (this.hands(i) > 0) { this.hold(i, hand, true); this.hold(i, (1 - hand) as 0 | 1, false); } }

  /** Arms that something else had moved go back into their hold from where they are. The ball stays in the hand. */
  loosen(i: number): void { this.arm[i * 2] = this.arm[i * 2 + 1] = this.second[i] = this.lifted[i] = 0; this.slow[i] = 1; }

  /** Lays the holding arms over the local rotations. A move may need arms for itself, `own`: 1 left, 2 right, 3 both. */
  pose(i: number, own: number, dt: number, local: Floats): void {
    const { holds, arm, grip, poses } = this;
    if (this.next[i] && (this.swap[i] += dt) > TIME.swap) { const side = this.next[i] - 1; this.next[i] = 0; holds[i * 2 + side] = 1; holds[i * 2 + 1 - side] = 0; this.tucked[i] = 1; }
    const wanted = this.tucked[i] && !(own & (1 << this.main[i])) ? 0 : 1;
    grip[i] += clamp(wanted - grip[i], -dt / TIME.grip, dt / TIME.grip);
    for (let h = 0; h < 2; h++) {
      const k = i * 2 + h, want = holds[k] && !(own & (1 << h)) ? 1 : 0;
      arm[k] += clamp(want - arm[k], -dt / TIME.arm, dt / TIME.arm);
      if (arm[k] <= 0) continue;
      const w = smooth(arm[k]), g = smooth(grip[i]);
      for (const b of ARMS[h]) {
        const j = b * 4;
        if (g <= 0) qBlend(local, j, local, j, poses[h], j, w);
        else { qBlend(this.t, 16, poses[h], j, poses[2], j, g); qBlend(local, j, local, j, this.t, 16, w); }
      }
    }
  }

  /** Fixes the ball to the main hand and brings the other one onto it. Bones are world rotations and positions. When `free`, as in a fall, the arms stay where they are and the ball goes with the main hand, unless a move `acts` with it. */
  place(i: number, build: number, free: boolean, acts: boolean, dt: number, q: Floats, p: Floats, bind: Floats, arms: readonly [Limb, Limb], hang: (bone: number) => void): void {
    const { holds, t, at, left, moves: { grips, clear } } = this, a = i * 7, l = i * 8;
    // A second hand comes away from where the ball was bit by bit, and a hand that had it over the turf goes down so, even if the ball has gone by then.
    const has = holds[i * 2] + holds[i * 2 + 1] > 0;
    if (!has && this.lifted[i] <= 0 && (free || this.second[i] <= 0)) { this.on[i] = this.second[i] = this.lifted[i] = 0; return; }
    const g = smooth(this.grip[i]);
    if (has && !holds[i * 2 + this.main[i]]) {
      // The other hand has it now. What it has to make up for fades out.
      this.main[i] = 1 - this.main[i];
      if (this.on[i]) {
        this.held(1 - this.main[i], g, q, p, 0); this.held(this.main[i], g, q, p, 8);
        // Nor may a ball jump that was still on its way into the first hand.
        const still = this.rest(i);
        for (let c = 0; c < 3; c++) left[l + c] = t[c] - t[8 + c] + left[l + c] * still;
        qMulInv(left, l + 4, t, 4, t, 12); left[l + 3] = 0; this.stays[i] = smooth(this.second[i]) * g; this.fast[i] = 0;
      }
    }
    if (!this.on[i]) left[l + 3] = 9;
    if (this.coming[i]) {
      this.held(this.main[i], g, q, p, 0);
      for (let c = 0; c < 3; c++) left[l + c] = at[a + c] - t[c];
      qMulInv(left, l + 4, at, a + 3, t, 4); left[l + 3] = 0; this.coming[i] = this.stays[i] = 0; this.fast[i] = 1;
    }
    this.on[i] = Number(has);
    const h = this.main[i], other = 1 - h, hand = HANDS[h], tuck = free ? 0 : (1 - g) * smooth(this.arm[i * 2 + h]);
    if (tuck > 0) {
      // Wider bodies hold a tucked ball further out.
      const k = (build * 2 + h) * 3;
      qApply(t, 0, q, BONE.spine4 * 4, clear[k] * tuck, clear[k + 1] * tuck, clear[k + 2] * tuck);
      for (let c = 0; c < 4; c++) t[4 + c] = q[hand * 4 + c];
      bendLimb(q, p, bind, arms[h], p[hand * 3] + t[0], p[hand * 3 + 1] + t[1], p[hand * 3 + 2] + t[2], 0.99);
      for (let c = 0; c < 4; c++) q[hand * 4 + c] = t[4 + c];
      for (const b of FINGERS[h]) hang(b);
    }
    this.held(h, g, q, p, 0);
    if (!free || acts || this.lifted[i] > 0) {
      // Ball and knuckles stay on top of the turf.
      const moved = has && (!free || acts);
      let deep = moved ? ON_TURF.ball - t[1] : this.lifted[i] - SINKS * dt;
      if (moved) for (const b of FINGERS[h]) deep = Math.max(deep, ON_TURF.finger - p[b * 3 + 1]);
      this.lifted[i] = Math.max(0, deep);
      if (deep > 0) {
        for (let c = 0; c < 4; c++) t[8 + c] = q[hand * 4 + c];
        bendLimb(q, p, bind, arms[h], p[hand * 3], p[hand * 3 + 1] + deep, p[hand * 3 + 2], 0.99);
        for (let c = 0; c < 4; c++) q[hand * 4 + c] = t[8 + c];
        for (const b of FINGERS[h]) hang(b);
        this.held(h, g, q, p, 0);
      }
    }
    left[l + 3] += dt; const rest = this.rest(i);
    if (rest > 0) {
      for (let c = 0; c < 3; c++) t[c] += left[l + c] * rest;
      t[8] = t[9] = t[10] = 0; t[11] = 1;
      qBlend(t, 8, t, 8, left, l + 4, rest); qMul(t, 4, t, 8, t, 4);
      // Both hands were on it, so the one that has it now stays there and comes away with the ball.
      if (this.stays[i]) {
        t[16] = -t[16]; t[17] = -t[17]; t[18] = -t[18]; qMul(t, 12, t, 4, t, 16);
        const from = h * 7, to = (2 + h) * 7, at = (c: number) => grips[from + c] + (grips[to + c] - grips[from + c]) * g;
        qBlend(t, 12, q, hand * 4, t, 12, this.stays[i]); qApply(t, 8, t, 12, at(0), at(1), at(2));
        const go = (c: number) => p[hand * 3 + c] + (t[c] - t[8 + c] - p[hand * 3 + c]) * this.stays[i];
        bendLimb(q, p, bind, arms[h], go(0), go(1), go(2), 0.99);
        for (let c = 0; c < 4; c++) q[hand * 4 + c] = t[12 + c];
        for (const b of FINGERS[h]) hang(b);
      }
    }
    for (let c = 0; c < 3; c++) at[a + c] = t[c];
    for (let c = 0; c < 4; c++) at[a + 3 + c] = t[4 + c];

    if (free) return;
    const both = holds[i * 2 + other];
    this.second[i] += clamp(both - this.second[i], -dt / TIME.second, dt / (this.slow[i] ? TIME.again : TIME.second));
    if (this.second[i] === both) this.slow[i] = 0;
    const w = smooth(this.second[i]) * g;
    if (w <= 0) return;
    // Turn the hand to its place on the ball first, then find the wrist that puts it there.
    const o = (2 + other) * 7, wrist = HANDS[other];
    t[8] = -grips[o + 3]; t[9] = -grips[o + 4]; t[10] = -grips[o + 5]; t[11] = grips[o + 6];
    qMul(t, 12, at, a + 3, t, 8); qBlend(t, 12, q, wrist * 4, t, 12, w);
    qApply(t, 8, t, 12, grips[o], grips[o + 1], grips[o + 2]);
    const go = (c: number) => p[wrist * 3 + c] + (at[a + c] - t[8 + c] - p[wrist * 3 + c]) * w;
    bendLimb(q, p, bind, arms[other], go(0), go(1), go(2), 0.99);
    for (let c = 0; c < 4; c++) q[wrist * 4 + c] = t[12 + c];
    for (const b of FINGERS[other]) hang(b);
  }

  /** How much is left of what a ball that has just come to a hand has to make up for, 1 to 0. */
  private rest(i: number): number { const gone = this.left[i * 8 + 3] / TIME.settle; return this.fast[i] ? Math.max(0, 1 - gone) ** 2 : 1 - smooth(gone); }

  /** Where the ball is in one hand: position and rotation into `t` from slot `o`. */
  private held(h: number, g: number, q: Floats, p: Floats, o: number): void {
    const { t, moves: { grips } } = this, from = h * 7, to = (2 + h) * 7, hand = HANDS[h];
    const at = (c: number) => grips[from + c] + (grips[to + c] - grips[from + c]) * g;
    qApply(t, o, q, hand * 4, at(0), at(1), at(2));
    for (let c = 0; c < 3; c++) t[o + c] += p[hand * 3 + c];
    qBlend(t, 16, grips, from + 3, grips, to + 3, g); qMul(t, o + 4, q, hand * 4, t, 16);
  }

  /** The hand that the ball does not depend on. */
  helper(i: number): 0 | 1 { return this.main[i] === 0 ? 1 : 0; }
  /** Whether this hand is at the ball, or on its way to it. */
  busy(i: number, hand: 0 | 1): boolean { return this.on[i] === 1 && (hand === this.main[i] || this.second[i] > 0); }
  /** How many hands are on the ball. */
  hands(i: number): number { return this.holds[i * 2] + this.holds[i * 2 + 1]; }
  /** World position and rotation of the ball. False when nobody holds it. */
  ball(i: number, out: Float64Array): boolean {
    if (!this.on[i]) return false;
    for (let c = 0; c < 7; c++) out[c] = this.at[i * 7 + c];
    return true;
  }
}
