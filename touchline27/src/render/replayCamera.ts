/** The cameras of a replay. For each look they find the side from which one sees best what matters, and then follow it. */
import { Vector3 } from 'three';
import { BONE } from '../anim/skeleton';
import { replays as c } from '../config/replay';
import { SHOTS, type Playback, type Subject } from '../config/tmo';
import { clamp, hypot, smooth, wrapAngle } from '../core/math';
import type { Footage } from '../game/footage';
import type { StadiumPlan } from '../world/stadiumPlan';
import { clearOfSeats, fromLine, posted } from './sight';

/** What is looked at, by whom, and when it happened, in seconds of the match. */
export interface Case { what: Subject; player: number; other: number; at: number }
export interface ReplayCamera {
  readonly eye: Vector3; readonly target: Vector3; readonly fov: number;
  /** Point on the turf that gets sharp shadows. */
  readonly focus: Vector3;
  /** Finds the best places for both looks. It uses the footage for that. */
  begin(about: Case, footage: Footage): void;
  /** Goes to where it is at that moment of the replay. */
  update(now: Playback): void;
}

const RAD = Math.PI / 180;
/** Sides that are tried, and moments of a look at which its way is written down. */
const SIDES = 24, STEPS = 32;
/** Bones that hide what is behind them, and how wide they are, metres. */
const WIDTHS: readonly (readonly [bone: number, wide: number])[] = [
  [BONE.pelvis, 0.19], [BONE.spine4, 0.21], [BONE.head, 0.13], [BONE.upperArmL, 0.1], [BONE.foreArmL, 0.08], [BONE.handL, 0.07], [BONE.upperArmR, 0.1], [BONE.foreArmR, 0.08], [BONE.handR, 0.07], [BONE.calfL, 0.09], [BONE.calfR, 0.09], [BONE.footL, 0.07], [BONE.footR, 0.07],
];
/** Moments of the run at which nobody should be in the way, and how much each counts. */
const RUN: readonly (readonly [time: number, counts: number])[] = [-2.6, -2.2, -1.8, -1.4, -1, -0.6, -0.2, 0.15].map(t => [t, 1] as const);
/** The same for the ball going down, which one wants to see until the end. */
const DOWN: typeof RUN = [[0.32, 4], [0, 3], [0.15, 1.5], [-0.15, 1], [-0.45, 0.5]];
/** Parts this near to the point are what one wants to see, metres. */
const PART_OF_IT = 0.17;

class Replaying implements ReplayCamera {
  readonly eye = new Vector3(); readonly target = new Vector3(); readonly focus = new Vector3(); fov: number = c.wideFov;
  /** What each look follows: x, y, z at `STEPS` + 1 moments. */
  private readonly way = [new Float64Array((STEPS + 1) * 3), new Float64Array((STEPS + 1) * 3)] as const; private readonly raw = new Float64Array((STEPS + 1) * 3);
  /** From which side, radians, and how high. A try has a way that somebody runs. */
  private heading = 0;
  private readonly side = [0, 0]; private readonly up = [0, 0]; private about: Case = { what: 'highTackle', player: 0, other: 0, at: 0 };
  private readonly j = new Float32Array(3); private readonly k = new Float32Array(3); private readonly spot = { x: 0, z: 0 };

  constructor(private readonly plan: StadiumPlan) {}

  begin(about: Case, footage: Footage): void {
    this.about = about; const looks = SHOTS[about.what];
    for (const n of [0, 1] as const) {
      const { raw } = this, way = this.way[n], { from, to } = looks[n], step = (to - from) / STEPS, near = Math.round(c.steady / step / 2);
      for (let s = 0; s <= STEPS; s++) { footage.show(about.at + from + s * step, about.at); this.matters(n, footage); raw.set(this.j, s * 3); }
      for (let s = 0; s <= STEPS; s++) for (let k = 0; k < 3; k++) { let sum = 0, all = 0; for (let m = Math.max(0, s - near); m <= Math.min(STEPS, s + near); m++) { sum += raw[m * 3 + k]; all++; } way[s * 3 + k] = sum / all; }
      // At the moment that matters it is where it should be, however suddenly the ball went there.
      const key = Math.round(this.along(n, 0)); for (let k = 0; k < 3; k++) { const off = raw[key * 3 + k] - way[key * 3 + k]; for (let s = 0; s <= STEPS; s++) way[s * 3 + k] += off * smooth(clamp(1 - Math.abs(s - key) * step / c.steady, 0, 1)); }
      this.up[n] = n === 0 ? (about.what === 'try' ? c.runUp : c.wideUp) : about.what === 'highTackle' ? c.neckUp : about.what === 'grounding' || about.what === 'try' ? c.groundUp : c.handsUp;
    }
    const isTry = about.what === 'try'; if (isTry) this.runs(footage);
    // The second look is the one that has to show it, so it chooses first.
    for (const n of [1, 0] as const) {
      const cost = new Float64Array(SIDES), { from, to } = looks[n];
      for (const [time, counts] of n ? isTry ? DOWN : [[0, 5], [-0.12, 1.5], [-0.3, 0.7]] : isTry ? RUN : [[0, 3], [from * 0.5, 1], [Math.min(to, 0.3), 1], [from, 0.5]]) {
        footage.show(about.at + time, about.at); for (let s = 0; s < SIDES; s++) cost[s] += this.hidden(n, s / SIDES * 2 * Math.PI, time, footage) * counts;
      }
      // Nobody runs into it at any time.
      for (let s = 0; s <= STEPS; s += 3) { const time = from + s / STEPS * (to - from); footage.show(about.at + time, about.at); for (let k = 0; k < SIDES; k++) cost[k] += this.close(n, k / SIDES * 2 * Math.PI, time, footage); }
      footage.show(about.at, about.at); const line = isTry ? this.heading : this.line(footage); let best = 0, least = Infinity;
      for (let s = 0; s < SIDES; s++) {
        const a = s / SIDES * 2 * Math.PI, off = n ? 180 : Math.abs(wrapAngle(a - this.side[1])) / RAD, front = Math.abs(wrapAngle(a - this.heading)) / RAD;
        const all = cost[s] + (isTry && !n ? Math.max(0, front - c.runOff - 15) / 4 + Math.max(0, c.runOff - 15 - front) / 15 : Math.max(0, 1 - off / c.apart) * 6 + c.sideOn * Math.abs(Math.cos(a - line)));
        if (all < least - 1e-9) { least = all; best = a; }
      }
      this.side[n] = best;
    }
  }

  update({ shot, time }: Playback): void {
    const { eye, target, focus } = this; this.place(shot, this.side[shot], time); eye.set(this.spot.x, this.up[shot], this.spot.z);
    const s = this.along(shot, time), way = this.way[shot], at = (k: number): number => { const n = Math.min(STEPS - 1, Math.floor(s)); return way[n * 3 + k] + (way[n * 3 + 3 + k] - way[n * 3 + k]) * (s - n); };
    target.set(at(0), at(1), at(2)); focus.set(target.x, 0, target.z); this.fov = shot ? c.nearFov : this.about.what === 'try' ? c.runFov : c.wideFov;
  }

  /** How far away a look is from what it follows. */
  private away(n: 0 | 1): number { return n ? c.nearAway : this.about.what === 'try' ? c.runAway : c.wideAway; }
  /** How far along the way of a look a moment is, 0 to `STEPS`. */
  private along(n: 0 | 1, time: number): number { const { from, to } = SHOTS[this.about.what][n]; return clamp((time - from) / (to - from), 0, 1) * STEPS; }
  /** Where a camera on that side is at a moment. The wide one goes only part of the way with the play. */
  private place(n: 0 | 1, side: number, time: number): void {
    const way = this.way[n], s = Math.round(this.along(n, time) * 1e6) / 1e6, i = Math.min(STEPS - 1, Math.floor(s)), key = Math.round(this.along(n, 0)) * 3, share = n || this.about.what === 'try' ? 1 : c.wideFollows, away = this.away(n);
    const at = (k: number): number => { const here = way[i * 3 + k] + (way[i * 3 + 3 + k] - way[i * 3 + k]) * (s - i); return way[key + k] + (here - way[key + k]) * share; };
    clearOfSeats(this.plan, at(0) + Math.sin(side) * away, at(2) - Math.cos(side) * away, this.spot);
  }

  /** The point that a look is about, as the footage has it now, into `j`: the neck of whoever was tackled, the ball, or first of all the whole of them. */
  private matters(n: 0 | 1, { still, ball }: Footage): void {
    const { j, k, about: { what, player, other } } = this;
    if (what === 'highTackle') { still.jointWorld(other, BONE.spine4, j); still.jointWorld(other, n ? BONE.head : BONE.pelvis, k); const w = n ? 0.6 : 0.5; for (let i = 0; i < 3; i++) j[i] += (k[i] - j[i]) * w; return; }
    if (n) { j[0] = ball[0]; j[1] = ball[1]; j[2] = ball[2]; return; }
    still.jointWorld(player, BONE.pelvis, j); j[1] = Math.max(0.6, j[1] * 0.9);
  }
  /** Which way the scorer runs to the line, radians: straight on, if they hardly do. */
  private runs(footage: Footage): void {
    const { j, about: { player, at } } = this; footage.show(at - 0.2, at); footage.still.jointWorld(player, BONE.pelvis, j); const x = j[0], z = j[2]; footage.show(at - 1.4, at); footage.still.jointWorld(player, BONE.pelvis, j);
    this.heading = hypot(x - j[0], z - j[2]) > 2 ? Math.atan2(x - j[0], j[2] - z) : z > 0 ? Math.PI : 0;
  }
  /** Which way the two of them face each other, radians. */
  private line({ still }: Footage): number { const { j, k, about: { player, other } } = this; still.jointWorld(player, BONE.pelvis, j); still.jointWorld(other, BONE.pelvis, k); return Math.atan2(j[0] - k[0], k[2] - j[2]); }

  /** How badly a camera on that side sees it at a moment: people and posts in between, others right in front of the lens, seats behind it. */
  private hidden(n: 0 | 1, side: number, time: number, footage: Footage): number {
    const { j, k, spot, about: { what, player, other } } = this, { still } = footage, y = this.up[n]; this.place(n, side, time); this.matters(n, footage);
    const { x, z } = spot, want = this.away(n), px = j[0], py = j[1], pz = j[2], away = hypot(x - px, z - pz);
    // Pushed in by the stand it may end up on top of them.
    let sum = Math.max(0, want * 0.75 - away) * 3 + posted(x, z, px, pz) * 2 + this.past(still, x, y, z, px, py, pz);
    // Nobody else in front of the two of them, either.
    for (const who of what === 'try' ? [player] : [player, other]) for (const bone of [BONE.spine4, BONE.pelvis]) { still.jointWorld(who, bone, k); sum += this.past(still, x, y, z, k[0], k[1], k[2], true) * (what === 'try' ? 1 : 0.4); }
    // Of a tackle one wants to see the arm as well.
    if (n && what === 'highTackle') { still.jointWorld(player, BONE.handL, k); sum += this.past(still, x, y, z, k[0], k[1], k[2]) * 0.8; }
    if (n && what === 'holdingOn') { still.jointWorld(other, BONE.handL, k); sum += this.past(still, x, y, z, k[0], k[1], k[2]) * 0.4; }
    return sum;
  }
  /** How much too near anybody is to a camera on that side at a moment, or right in front of it. */
  private close(n: 0 | 1, side: number, time: number, { still }: Footage): number {
    const { k, spot } = this, way = this.way[n], key = Math.round(this.along(n, time)) * 3, px = way[key], pz = way[key + 2]; this.place(n, side, time); const { x, z } = spot; let sum = 0;
    for (let i = 0; i < still.count; i++) { still.jointWorld(i, BONE.pelvis, k); const d = hypot(k[0] - x, k[2] - z); if (d < c.room) sum += 4 + (c.room - d) * 4; else if (d < c.room * 1.8 && fromLine(x, 0, z, px, 0, pz, k[0], 0, k[2]) < 0.8) sum += 0.5; }
    return sum;
  }
  /** What is between a camera and a point: 1 for each part of somebody that hides it. The two whom it is about may count, or only `others`. */
  private past(still: Footage['still'], x: number, y: number, z: number, px: number, py: number, pz: number, others = false): number {
    const k = past, { what, player, other } = this.about; let sum = 0;
    for (let i = 0; i < still.count; i++) {
      if (others && (i === player || i === other && what !== 'try')) continue;
      still.jointWorld(i, BONE.pelvis, k); if (fromLine(x, 0, z, px, 0, pz, k[0], 0, k[2]) > 1.3) continue;
      for (const [bone, wide] of WIDTHS) {
        still.jointWorld(i, bone, k); if (hypot(k[0] - px, k[1] - py, k[2] - pz) < PART_OF_IT) continue;
        sum += clamp((wide + 0.06 - fromLine(x, y, z, px, py, pz, k[0], k[1], k[2])) / 0.08, 0, 1);
      }
    }
    return sum;
  }
}
const past = new Float32Array(3);

export const createReplayCamera = (plan: StadiumPlan): ReplayCamera => new Replaying(plan);
