/**
 * Moves around the breakdown and at set pieces. Players who bind are keyed on their own, with their hands about where the other
 * body will be: the game lays the palms on whoever is really there, see `src/anim/pairs.ts`. Hips are over the player's spot.
 */
import { BALL } from '../../src/core/ball';
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import { GRIP, gripTurn, HOLD } from './carry';
import type { BuiltMove } from './pack';
import { buildMove, type Key, type Reach, type Step } from './poseKit';
import { mirrorTake, settle, standingHips, travel, type Take } from './take';

const WIDE = BALL.width / 2;
const chest = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'chest', elbow, palm, fingers });
const model = (at: Vec3, elbow?: Vec3, palm?: Vec3): Reach => ({ at, space: 'model', elbow, palm });
/** `back` is metres behind the player's spot. */
const foot = (x: number, back: number, more: Partial<Step> & { up?: number } = {}): Step => { const { up = 0, ...rest } = more; return { at: [x, up, back], heading: x < 0 ? -8 : 8, down: up === 0, ...rest }; };

/** Bent low with a flat back and the head up. */
const LOW: Pick<Key, 'pelvis' | 'pelvisTurn' | 'spine' | 'chest' | 'head'> = { pelvis: [0, 0.76, 0], pelvisTurn: [62, 0, 0], spine: [8, 0, 0], chest: [2, 0, 0], head: [-34, 0, 0] };
/** Coming in at a crouch, hands ready. */
const COMING: Omit<Key, 't'> = { pelvis: [0, 0.94, 0.06], pelvisTurn: [22, 0, 0], spine: [8, 0, 0], chest: [4, 0, 0], head: [-18, 0, 0], handL: chest([-0.24, -0.12, -0.36]), handR: chest([0.24, -0.12, -0.36]), curl: [0.2, 0.2] };
/** Back up on both feet. */
const UP: Omit<Key, 't'> = { pelvis: [0, 1.0, 0.04], pelvisTurn: [8, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-4, 0, 0], handL: chest([-0.27, -0.32, -0.25]), handR: chest([0.27, -0.32, -0.25]), curl: [0.3, 0.3] };

/**
 * Short, quick steps from `from` to `to`: each foot is down for two thirds of the time and comes back to its place under the body,
 * which moves `pace` m/s.
 */
function steps(from: number, to: number, places: [Step, Step], pace = 0, beat = 0.24): Key[] {
  const keys: Key[] = [], swing = beat * 0.72, ride = (s: Step, at: number, more: Partial<Step> = {}): Step => ({ ...s, at: [s.at[0], s.at[1], s.at[2] - pace * at], ...more });
  (['footL', 'footR'] as const).forEach((name, k) => {
    let at = from + (k ? beat : 0), last = ride(places[k], from);
    keys.push({ t: from, [name]: last });
    for (; at + swing <= to; at += beat * 2) {
      const next = ride(places[k], at + swing + beat * 0.6), mid: Step = { ...next, at: [next.at[0], 0.085, (last.at[2] + next.at[2]) / 2], pitch: (next.pitch ?? 0) + 14, down: false };
      if (at > from) keys.push({ t: at, [name]: { ...last, pitch: (last.pitch ?? 0) + 8 } });
      keys.push({ t: at + swing / 2, [name]: mid }, { t: at + swing, [name]: next });
      last = next;
    }
    keys.push({ t: to, [name]: last });
  });
  return keys;
}
/** Keys in order of time, those of one moment put together. */
const merged = (keys: Key[]): Key[] => {
  const all = new Map<number, Key>();
  for (const k of keys) { const t = Math.round(k.t * 1e4) / 1e4; all.set(t, { ...all.get(t), ...k, t }); }
  return [...all.values()].sort((a, b) => a.t - b.t);
};
/** A body at work is never quite still: hips and back give and push with every step. */
const push = (from: number, to: number, beat = 0.24, base = LOW): Key[] => {
  const keys: Key[] = [];
  for (let t = from, n = 0; t <= to + 1e-6; t += beat, n++) {
    const s = n % 2 ? 1 : -1, [x, y, z] = base.pelvis!, [a, b, c] = base.pelvisTurn!;
    keys.push({ t, pelvis: [x + 0.012 * s, y - 0.008, z], pelvisTurn: [a, b + 2 * s, c + 2.5 * s], spine: [base.spine![0], base.spine![1] - 1.5 * s, base.spine![2] - 1.5 * s], chest: base.chest, head: base.head });
  }
  return keys;
};

const DRIVE: [Step, Step] = [foot(-0.23, 0.26, { pitch: 26 }), foot(0.23, 0.50, { pitch: 38 })];
const BIND = 0.36, LETS_GO = 1.62, ENDS = 1.96;
/** Into a low drive, hands on somebody at `BIND`, and up again at the end. */
function drive(body: RigBody, hands: Pick<Key, 'handL' | 'handR'>, base = LOW): Take {
  const [l, r] = DRIVE, low = 1.70;
  return buildMove(body, null, merged([
    { t: 0, ...COMING }, { t: 0, footL: foot(-0.15, 0.04), footR: foot(0.16, 0.30, { up: 0.10, pitch: 40 }) },
    { t: 0.14, footR: foot(0.19, 0.06) }, { t: 0.16, footL: foot(-0.15, 0.04, { pitch: 20 }) }, { t: 0.24, footL: foot(-0.19, 0.16, { up: 0.07, pitch: 40 }) }, { t: 0.32, footL: l },
    { t: 0.20, ...COMING, pelvis: [0, 0.84, 0.03], pelvisTurn: [44, 0, 0], head: [-30, 0, 0] },
    { t: 0.33, footR: foot(0.19, 0.06, { pitch: 24 }) }, { t: 0.42, footR: foot(0.20, 0.30, { up: 0.08, pitch: 44 }) }, { t: 0.50, footR: r },
    { t: BIND, ...base, ...hands, curl: [0.3, 0.3] },
    ...push(0.50, low, 0.24, base), ...steps(0.50, low, DRIVE), { t: LETS_GO, ...hands },
    { t: 1.84, handL: chest([-0.27, -0.28, -0.36]), handR: chest([0.27, -0.28, -0.36]) }, { t: 1.74, footR: { ...r, pitch: 46 } }, { t: 1.82, footR: foot(0.18, 0.24, { up: 0.09, pitch: 34 }) }, { t: 1.90, footR: foot(0.16, 0.02) }, { t: ENDS, ...UP, footL: { ...l, pitch: 6 }, footR: foot(0.16, 0.02) },
  ]), { seconds: ENDS, lag: 0.02 });
}
/** Head past the other's right shoulder: right arm over their back, left arm round the team-mate on that side. */
const clearOut = (body: RigBody): Take => drive(body, { handL: model([-0.46, 1.0, -0.14], [-0.8, 0.5, 0.2]), handR: model([0.50, 1.0, -0.92], [0.9, 0.1, 0.2]) });
/** From behind on the left of a team-mate: right arm over their back, left hand on the hip, head outside. */
const bindDrive = (body: RigBody): Take => drive(body, { handL: model([0.12, 0.65, -0.66], [-0.6, -0.8, 0.1]), handR: model([0.33, 0.95, -0.82], [0.8, 0.5, 0.2]) });

/** Hands on the ball from both sides, with fingers under it. */
const around = (out = WIDE): Pick<Key, 'handL' | 'handR'> => { const hand = (s: number): Reach => ({ at: [s * out, 0, -0.01], space: 'ball', palm: [-s, 0, 0.25], fingers: [0, 1, -0.2], elbow: [s * 0.8, -0.5, 0.4] }); return { handL: hand(-1), handR: hand(1) }; };

/** Over the ball with feet wide, hands on it, and pulling. */
function steal(body: RigBody): Take {
  const l = foot(-0.34, 0.10, { heading: -24 }), r = foot(0.34, 0.10, { heading: 24 }), ball = (y: number, z: number) => ({ at: [0, y, z] as Vec3, space: 'model' as const, turn: [88, 0, 0] as Vec3 });
  const over: Omit<Key, 't'> = { pelvis: [0, 0.70, 0.04], pelvisTurn: [66, 0, 0], spine: [22, 0, 0], chest: [10, 0, 0], head: [-34, 0, 0] };
  return buildMove(body, null, merged([
    { t: 0, ...COMING }, { t: 0, footL: foot(-0.15, 0.10), footR: foot(0.18, 0.40, { up: 0.12, pitch: 44 }) },
    { t: 0.13, footR: r, footL: foot(-0.15, 0.10, { pitch: 18 }) }, { t: 0.21, footL: foot(-0.26, 0.12, { up: 0.09, pitch: 24 }) }, { t: 0.29, footL: l },
    { t: 0.24, ...over, pelvis: [0, 0.80, 0.05], pelvisTurn: [54, 0, 0], ...around(0.15), ball: ball(0.12, -0.62), curl: [0.1, 0.1] },
    { t: 0.36, exact: true, ...over, ...around(), ball: ball(0.10, -0.62), curl: [0.34, 0.34] },
    { t: 0.60, ...over, pelvis: [0, 0.71, 0.09], pelvisTurn: [62, 0, 2], ball: ball(0.12, -0.60) },
    { t: 0.80, ...over, pelvis: [0.02, 0.70, 0.05], pelvisTurn: [66, 3, -2], ball: ball(0.105, -0.62) },
    { t: 1.05, ...over, pelvis: [-0.02, 0.71, 0.10], pelvisTurn: [61, -3, 3], ball: ball(0.13, -0.59) },
    { t: 1.30, ...over, pelvis: [0, 0.70, 0.06], pelvisTurn: [65, 0, 0], ...around(), ball: ball(0.11, -0.61), footL: l, footR: r },
    { t: 1.6, ...UP, ...GRIP, ball: HOLD.ball, footL: l, footR: r },
  ]), { seconds: 1.6 });
}

/**
 * On the left side with the head to the right, the ball goes from the chest to arm's length on the own team's side. It starts with
 * the body half that way round, about as falls end.
 */
function present(body: RigBody): Take {
  const back: Vec3 = [0.42, 0.022, 0.54], lie = (t: number, way: number, bend: number, more: Partial<Key> = {}): Key => ({ t, pelvis: [0, 0.17, 0], pelvisTurn: [6, way + 80, -84], spine: [bend, 0, 0], chest: [bend * 0.6, 0, 0], head: [0, 0, 14], ...more });
  const leg = (hip: number, knee: number, out = 0) => ({ hip, knee, out, point: 40, hips: true });
  const t = buildMove(body, null, [
    lie(0, 30, 12, { ...GRIP, ball: { at: [0.14, -0.14, -0.34], space: 'chest', turn: [24, 0, 0] }, swingL: leg(18, 40), swingR: leg(34, 58, -4), curl: [0.34, 0.34] }),
    lie(0.35, 70, 16, { ball: { at: [0.12, -0.10, -0.36], space: 'chest', turn: [24, 0, 0] }, swingL: leg(24, 52), swingR: leg(44, 74, -4) }),
    lie(0.62, 96, 8, { exact: true, ...GRIP, ball: { at: back, space: 'model', turn: [90, -90, 0] }, swingL: leg(16, 40), swingR: leg(30, 56, -4) }),
    lie(1.0, 98, 6, { ...GRIP, ball: { at: back, space: 'model', turn: [90, -90, 0] }, swingL: leg(14, 36), swingR: leg(28, 52, -4), curl: [0.3, 0.3] }),
  ], { seconds: 1.0 });
  settle(t, body, false);
  return t;
}

/** Down to the ball beside the back foot, a step towards the target, and away to the left in one low sweep. */
function dig(body: RigBody): Take {
  const down = 0.26, go = 0.52, seen = (at: Vec3, right: Vec3, fingers: Vec3) => ({ at, space: 'chest' as const, turn: gripTurn(right, fingers) });
  const r = foot(0.20, -0.12, { heading: 14 }), l = foot(-0.30, -0.22, { heading: -46 });
  return buildMove(body, null, merged([
    { t: 0, ...COMING, handL: chest([-0.20, -0.36, -0.34]), handR: chest([0.20, -0.36, -0.34]), footR: foot(0.17, 0.14), footL: foot(-0.15, 0.06) },
    { t: 0.04, footR: foot(0.17, 0.14) }, { t: 0.10, footR: foot(0.19, 0.0, { up: 0.07, pitch: 14 }) }, { t: 0.17, footR: r },
    { t: 0.18, pelvis: [0.02, 0.70, 0.0], pelvisTurn: [50, 0, 0], spine: [24, 0, 0], chest: [8, 0, 0], head: [-24, 0, 0], ...around(0.15), ball: { at: [0.02, 0.11, -0.58], space: 'model', turn: [88, 0, 0] }, curl: [0.1, 0.1] },
    { t: down, exact: true, pelvis: [0.03, 0.64, -0.03], pelvisTurn: [54, 4, 0], spine: [28, 0, 0], chest: [12, 0, 0], head: [-24, -10, 0], ...around(), ball: { at: [0.02, 0.10, -0.58], space: 'model', turn: [88, 0, 0] }, curl: [0.3, 0.3] },
    { t: 0.22, footL: foot(-0.15, 0.06, { pitch: 18 }) }, { t: 0.31, footL: foot(-0.28, -0.14, { up: 0.09, pitch: 14, heading: -30 }) }, { t: 0.40, footL: l },
    { t: 0.40, pelvis: [-0.05, 0.62, -0.08], pelvisTurn: [50, -12, 0], ...GRIP, ball: seen([-0.02, -0.34, -0.44], [0.95, 0.2, -0.1], [-0.2, -0.3, -0.95]) },
    { t: go, exact: true, pelvis: [-0.12, 0.66, -0.12], pelvisTurn: [44, -26, -4], spine: [20, -8, 0], chest: [10, -16, -4], head: [-26, -30, 0], ...GRIP, ball: seen([-0.32, -0.12, -0.44], [0.5, 0.7, -0.5], [-0.85, -0.1, -0.5]), curl: [0.3, 0.3] },
    { t: go + 0.10, pelvis: [-0.15, 0.70, -0.13], pelvisTurn: [40, -30, -4], chest: [8, -24, -6], ball: seen([-1.0, -0.05, -0.62], [0.2, 0.92, -0.4], [-1, 0, -0.2]), handL: chest([-0.58, 0.02, -0.38], [-0.2, -1, 0.1], [0.45, 0.85, 0.2], [-1, 0.1, -0.35]), handR: chest([-0.30, 0.0, -0.46], [0.1, -1, 0], [-0.1, -0.98, 0.1], [-1, 0.1, -0.4]), curl: [0.12, 0.12] },
    { t: go + 0.26, pelvisTurn: [32, -26, -2], spine: [14, -6, 0], chest: [6, -20, -4], head: [-20, -26, 0], handL: chest([-0.54, -0.06, -0.38], [-0.2, -1, 0.1]), handR: chest([-0.24, -0.08, -0.46], [0.1, -1, 0]) },
    { t: 1.0, ...UP, pelvis: [-0.08, 0.98, -0.08], pelvisTurn: [8, -10, 0], footL: l, footR: r },
  ]), { seconds: 1.0 });
}

/** Feet of a front row: narrow, because the next player's are close. */
const PACKED: [Step, Step] = [foot(-0.16, 0.26, { pitch: 26 }), foot(0.16, 0.50, { pitch: 38 })];
/** The front row goes down together and meets the other one. `arms` differ between hooker and props. */
function scrum(body: RigBody, arms: Pick<Key, 'handL' | 'handR'>): { bind: Take; drive: Take } {
  const crouch: Omit<Key, 't'> = { pelvis: [0, 0.82, 0.10], pelvisTurn: [48, 0, 0], spine: [10, 0, 0], chest: [2, 0, 0], head: [-34, 0, 0] }, [l, r] = PACKED, still = 0.5;
  const bind = buildMove(body, null, merged([
    { t: 0, ...COMING, pelvis: [0, 1.0, 0.24], pelvisTurn: [12, 0, 0], footL: foot(-0.15, 0.20), footR: foot(0.15, 0.30) },
    { t: 0.38, ...arms, pelvis: [0, 0.98, 0.24], pelvisTurn: [16, 0, 0] }, { t: 0.42, footL: foot(-0.15, 0.20), footR: foot(0.15, 0.30) },
    { t: 0.60, ...crouch, pelvis: [0, 0.82, 0.16] }, { t: 0.72, ...crouch, pelvis: [0, 0.81, 0.16] },
    { t: 0.60, footR: foot(0.16, 0.50, { pitch: 16 }) }, { t: 0.72, footL: foot(-0.15, 0.20, { pitch: 10 }) },
    { t: 0.90, ...LOW, footL: l, footR: r }, { t: 1.0, ...LOW, ...arms, footL: l, footR: r, curl: [0.3, 0.3] },
  ]), { seconds: 1.0, lag: 0.02 });
  const path = (t: number): [number, number] => [0, -still * t];
  const go = buildMove(body, null, merged([{ t: 0, ...LOW, ...arms, curl: [0.3, 0.3] }, ...push(0.12, 1.56, 0.24), ...steps(0, 1.6, PACKED, still), { t: 1.6, ...LOW, ...arms }]), { seconds: 1.6, lag: 0.02, path });
  return { bind, drive: go };
}
/** The left prop's outside arm goes under the arm of the prop opposite, the right prop's over it. Told as the left prop sees it. */
const PROP = (over: boolean): Pick<Key, 'handL' | 'handR'> => ({ handL: over ? model([0.04, 0.98, -0.90], [-0.9, 0.2, 0.2]) : model([-0.02, 0.74, -0.86], [-0.6, -0.8, 0.2]), handR: model([0.36, 0.80, -0.06], [0.5, -0.8, 0.5]) });
const HOOKER: Pick<Key, 'handL' | 'handR'> = { handL: model([-0.62, 1.03, -0.36], [-0.8, 0.6, 0.3]), handR: model([0.62, 1.03, -0.36], [0.8, 0.6, 0.3]) };

/** Lower than a front row, so that the head goes in between the hips of two in front, and the shoulders under them. */
const UNDER: Pick<Key, 'pelvis' | 'pelvisTurn' | 'spine' | 'chest' | 'head'> = { pelvis: [0, 0.63, 0], pelvisTurn: [76, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-14, 0, 0] };
/** Locks, flankers and the number eight wait on one knee's height behind the front row, bind, go in with it, and push. */
function pack(body: RigBody, arms: Pick<Key, 'handL' | 'handR'>): { bind: Take; drive: Take } {
  const [l, r] = PACKED, still = 0.5, wait: Omit<Key, 't'> = { pelvis: [0, 0.70, 0.16], pelvisTurn: [56, 0, 0], spine: [8, 0, 0], chest: [2, 0, 0], head: [-26, 0, 0] };
  const bind = buildMove(body, null, merged([
    { t: 0, ...COMING, pelvis: [0, 0.96, 0.24], pelvisTurn: [16, 0, 0], footL: foot(-0.15, 0.24), footR: foot(0.15, 0.36) },
    { t: 0.38, ...arms, ...wait, pelvis: [0, 0.78, 0.18] }, { t: 0.42, footL: foot(-0.15, 0.24, { pitch: 12 }), footR: foot(0.15, 0.36, { pitch: 24 }) },
    { t: 0.60, ...wait }, { t: 0.72, ...wait, pelvis: [0, 0.69, 0.16] },
    { t: 0.60, footR: foot(0.16, 0.50, { pitch: 30 }) }, { t: 0.72, footL: foot(-0.15, 0.24, { pitch: 16 }) },
    { t: 0.90, ...UNDER, footL: l, footR: r }, { t: 1.0, ...UNDER, ...arms, footL: l, footR: r, curl: [0.3, 0.3] },
  ]), { seconds: 1.0, lag: 0.02 });
  const go = buildMove(body, null, merged([{ t: 0, ...UNDER, ...arms, curl: [0.3, 0.3] }, ...push(0.12, 1.56, 0.24, UNDER), ...steps(0, 1.6, PACKED, still), { t: 1.6, ...UNDER, ...arms }]), { seconds: 1.6, lag: 0.02, path: t => [0, -still * t] });
  return { bind, drive: go };
}
/** On the left: outer arm round the prop in front, inner arm over the back of the one beside. In the middle at the back: both arms round the locks. */
const SECOND: Pick<Key, 'handL' | 'handR'> = { handL: model([-0.43, 0.56, -0.68], [-0.8, -0.5, 0.2]), handR: model([0.52, 0.92, -0.34], [0.5, 0.8, 0.3]) };
const LAST: Pick<Key, 'handL' | 'handR'> = { handL: model([-0.40, 0.55, -0.80], [-0.9, -0.3, 0.2]), handR: model([0.40, 0.55, -0.80], [0.9, -0.3, 0.2]) };

/** Ball back over the head, then both arms forwards and off the fingers. Feet never leave the turf. */
function throwIn(body: RigBody): Take {
  const go = 0.62, feet = { footL: foot(-0.13, -0.04), footR: foot(0.13, 0.02) }, high: typeof GRIP = { handL: { ...GRIP.handL, elbow: [-0.6, 0.35, -0.7] }, handR: { ...GRIP.handR, elbow: [0.6, 0.35, -0.7] } }, seen = (at: Vec3, fingers: Vec3) => ({ at, space: 'chest' as const, turn: gripTurn([1, 0, 0], fingers) });
  return buildMove(body, null, [
    { t: 0, ...HOLD, pelvis: [0, 1.01, 0.05], pelvisTurn: [2, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [-4, 0, 0], ...feet },
    { t: 0.22, ...high, ball: seen([0, 0.42, -0.36], [0, 0.8, -0.6]) },
    { t: 0.40, pelvis: [0, 0.97, 0.0], pelvisTurn: [-8, 0, 0], spine: [-10, 0, 0], chest: [-8, 0, 0], head: [-2, 0, 0], ...high, ball: seen([0, 0.58, 0.02], [0, 0.72, 0.7]) },
    { t: go, exact: true, pelvis: [0, 1.0, 0.03], pelvisTurn: [8, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0], ...high, ball: seen([0, 0.68, -0.34], [0, 0.95, -0.32]), curl: [0.28, 0.28] },
    { t: go + 0.10, pelvisTurn: [14, 0, 0], spine: [12, 0, 0], chest: [8, 0, 0], ball: seen([0, 0.72, -1.1], [0, 0.6, -0.8]), handL: chest([-0.15, 0.40, -0.50], [-0.5, -0.8, 0.1], [0.4, -0.5, -0.7], [0.1, 0.5, -0.9]), handR: chest([0.15, 0.40, -0.50], [0.5, -0.8, 0.1], [-0.4, -0.5, -0.7], [-0.1, 0.5, -0.9]), curl: [0.12, 0.12] },
    { t: go + 0.26, pelvis: [0, 1.0, 0.02], pelvisTurn: [12, 0, 0], handL: chest([-0.17, 0.18, -0.54], [-0.5, -0.8, 0.1]), handR: chest([0.17, 0.18, -0.54], [0.5, -0.8, 0.1]) },
    { t: 1.15, ...UP, ...feet },
  ], { seconds: 1.15 });
}

const TAKE = 0.80, TOP = 0.90;
/** Height of a lifted jumper's hips above standing. */
const rise: [number, number][] = [[0, -0.02], [0.28, -0.20], [0.42, 0.04], [0.55, 0.42], [0.68, 0.80], [TAKE, TOP], [0.95, TOP + 0.02], [1.10, TOP - 0.06], [1.28, 0.56], [1.42, 0.14], [1.50, -0.06], [1.62, -0.16], [1.9, -0.03]];
/** Straight up from both feet, held up by the lifter, ball in both hands at the top, and let down again. */
function jump(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], keys: Key[] = rise.map(([t, up]) => ({ t, pelvis: [0, base + up, 0.05] as Vec3 })), high = (y: number, z: number, t: Vec3 = [-10, 0, 0]) => ({ at: [0, y, z] as Vec3, space: 'chest' as const, turn: t });
  const ready = (out: number): Pick<Key, 'handL' | 'handR'> => { const hand = (s: number): Reach => ({ at: [s * out, 0.01, 0.03], space: 'ball', palm: [-s, 0, -0.35], elbow: [s * 0.5, -1, 0.15] }); return { handL: hand(-1), handR: hand(1) }; };
  const l = foot(-0.14, 0), r = foot(0.14, 0), air = (t: number, x: number, below: number, z: number, pitch: number): Step => ({ at: [x, base + at(t) - below, z], heading: x * 30, pitch, down: false });
  return buildMove(body, null, merged([...keys,
    { t: 0, pelvisTurn: [4, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [-10, 0, 0], handL: chest([-0.24, -0.16, -0.34]), handR: chest([0.24, -0.16, -0.34]), curl: [0.3, 0.3], footL: l, footR: r },
    { t: 0.28, pelvis: [0, base - 0.20, 0.10], pelvisTurn: [22, 0, 0], spine: [8, 0, 0], head: [-34, 0, 0], handL: chest([-0.24, -0.26, -0.28]), handR: chest([0.24, -0.26, -0.28]), footL: l, footR: r },
    { t: 0.38, footL: { ...l, pitch: 40 }, footR: { ...r, pitch: 40 } }, { t: 0.42, pelvisTurn: [2, 0, 0], spine: [0, 0, 0], footL: { ...l, pitch: 56 }, footR: { ...r, pitch: 56 } },
    { t: 0.55, footL: air(0.55, -0.12, 1.0, 0.04, 60), footR: air(0.55, 0.12, 1.0, 0.04, 60), ...ready(0.17), ball: high(0.60, -0.34) },
    { t: 0.70, ...ready(0.14), ball: high(0.71, -0.24), chest: [-5, 0, 0], head: [-32, 0, 0], curl: [0.1, 0.1] },
    { t: TAKE, exact: true, pelvisTurn: [0, 0, 0], spine: [-2, 0, 0], ...GRIP, ball: high(0.72, -0.24), chest: [-6, 0, 0], head: [-32, 0, 0], curl: [0.26, 0.26], footL: air(TAKE, -0.11, 0.98, 0.02, 52), footR: air(TAKE, 0.11, 0.98, 0.0, 52) },
    { t: 1.06, ...HOLD, ball: high(0.16, -0.40, [10, 0, 0]), chest: [2, 0, 0], head: [2, 0, 0], footL: air(1.06, -0.12, 0.97, 0.0, 44), footR: air(1.06, 0.12, 0.97, 0.0, 44) },
    { t: 1.28, footL: air(1.28, -0.14, 0.94, -0.02, 32), footR: air(1.28, 0.14, 0.94, 0.0, 32) },
    { t: 1.45, footL: foot(-0.16, 0, { pitch: 20 }), footR: foot(0.16, 0.02, { pitch: 20 }) }, { t: 1.52, footL: foot(-0.16, 0), footR: foot(0.16, 0.02) },
    { t: 1.62, pelvisTurn: [16, 0, 0], spine: [8, 0, 0], ...HOLD }, { t: 1.9, pelvisTurn: [3, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...HOLD, footL: foot(-0.16, 0), footR: foot(0.16, 0.02) },
  ]), { seconds: 1.9 });
}
/** How high the jumper is at `t`, as the straight line through `rise` has it. */
const at = (t: number): number => { const i = Math.max(1, rise.findIndex(([s]) => s >= t)), [a, x] = rise[i - 1], [b, y] = rise[i]; return x + (y - x) * Math.min(1, (t - a) / (b - a)); };
/** Behind the jumper: hands on the backs of the thighs, up with straight legs and arms, and down as gently as they went up. */
function lift(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], l = foot(-0.24, -0.10, { heading: -16 }), r = foot(0.24, 0.10, { heading: 16 });
  const hold = (t: number): Pick<Key, 'handL' | 'handR'> => { const y = base - 0.20 + at(t); return { handL: model([-0.15, y, -0.42], [-0.9, -0.5, 0], [0.3, 0.3, -1]), handR: model([0.15, y, -0.42], [0.9, -0.5, 0], [-0.3, 0.3, -1]) }; };
  return buildMove(body, null, merged([
    { t: 0, pelvis: [0, base - 0.06, 0.04], pelvisTurn: [12, 0, 0], spine: [6, 0, 0], chest: [2, 0, 0], head: [-10, 0, 0], handL: chest([-0.22, -0.20, -0.36]), handR: chest([0.22, -0.20, -0.36]), curl: [0.2, 0.2], footL: l, footR: r },
    { t: 0.22, pelvis: [0, base - 0.30, 0.10], pelvisTurn: [30, 0, 0], spine: [8, 0, 0], head: [-20, 0, 0], ...hold(0.22) },
    ...[0.28, 0.35, 0.42, 0.48, 0.55, 0.61, 0.68, 0.74, TAKE, 0.95, 1.1, 1.19, 1.28, 1.35, 1.42, 1.5].map(t => ({ t, ...hold(t) })),
    { t: 0.42, pelvis: [0, base - 0.22, 0.06], pelvisTurn: [18, 0, 0], spine: [6, 0, 0], head: [-16, 0, 0], curl: [0.35, 0.35] },
    { t: 0.62, pelvis: [0, base - 0.05, 0.03], pelvisTurn: [4, 0, 0], spine: [0, 0, 0], head: [-28, 0, 0] },
    { t: 0.85, pelvis: [0, base - 0.02, 0.02], pelvisTurn: [0, 0, 0], spine: [-4, 0, 0], chest: [-2, 0, 0], head: [-34, 0, 0] },
    { t: 1.12, pelvis: [0, base - 0.03, 0.02], pelvisTurn: [0, 0, 0], spine: [-4, 0, 0], chest: [-2, 0, 0], head: [-32, 0, 0] },
    { t: 1.45, pelvis: [0, base - 0.24, 0.07], pelvisTurn: [22, 0, 0], spine: [6, 0, 0], chest: [2, 0, 0], head: [-14, 0, 0], curl: [0.3, 0.3] },
    { t: 1.9, ...UP, footL: l, footR: r },
  ]), { seconds: 1.9 });
}

/** One of two lifters, in front of the jumper or behind: with a straight back and further away, so that heads and knees have room between them, and closer under the jumper at the top. */
function liftBetween(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], l = foot(-0.33, 0.08, { heading: -30 }), r = foot(0.33, 0.0, { heading: 30 });
  const hold = (t: number): Pick<Key, 'handL' | 'handR'> => { const y = base - 0.22 + at(t); return { handL: model([-0.13, y, -0.50], [-0.9, -0.6, 0.1], [0.3, 0.3, -1]), handR: model([0.13, y, -0.50], [0.9, -0.6, 0.1], [-0.3, 0.3, -1]) }; };
  return buildMove(body, null, merged([
    { t: 0, pelvis: [0, base - 0.05, 0.06], pelvisTurn: [8, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-6, 0, 0], handL: chest([-0.20, -0.22, -0.40]), handR: chest([0.20, -0.22, -0.40]), curl: [0.2, 0.2], footL: l, footR: r },
    { t: 0.17, ...hold(0.17) }, { t: 0.22, pelvis: [0, base - 0.27, 0.02], pelvisTurn: [23, 0, 14], spine: [5, 0, 9], head: [-18, 0, 0], ...hold(0.22) },
    ...[0.28, 0.35, 0.42, 0.48, 0.55, 0.61, 0.68, 0.74, TAKE, 0.95, 1.1, 1.19, 1.28, 1.35, 1.42, 1.5].map(t => ({ t, ...hold(t) })),
    { t: 0.42, pelvis: [0, base - 0.18, -0.075], pelvisTurn: [16, 0, 8], spine: [2, 0, 4], head: [-20, 0, 0], curl: [0.35, 0.35] },
    { t: 0.62, pelvis: [0, base - 0.05, -0.09], pelvisTurn: [3, 0, 0], spine: [0, 0, 0], head: [-26, 0, 0] },
    { t: 0.85, pelvis: [0, base - 0.02, -0.12], pelvisTurn: [-2, 0, 0], spine: [-4, 0, 0], chest: [-2, 0, 0], head: [-32, 0, 0] },
    { t: 1.12, pelvis: [0, base - 0.03, -0.11], pelvisTurn: [-2, 0, 0], spine: [-4, 0, 0], chest: [-2, 0, 0], head: [-30, 0, 0] },
    { t: 1.28, pelvis: [0, base - 0.10, -0.02], pelvisTurn: [4, 0, 0], spine: [0, 0, 0], head: [-16, 0, 0] },
    { t: 1.45, pelvis: [0, base - 0.22, 0.10], pelvisTurn: [12, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-8, 0, 0], curl: [0.3, 0.3] },
    { t: 1.9, ...UP, footL: l, footR: r },
  ]), { seconds: 1.9 });
}

/** Heights of the ball and of the boot below it. */
const BOOT = [0.68, 0.46];
/** A touch of the boot on a ball that stays between the hands, and off. */
function tapGo(body: RigBody): Take {
  const base = body.rig.bind[3 + 1], tap = 0.30, l = foot(-0.12, -0.02), ahead = (x: number, m: number, more = {}) => foot(x, -m, more);
  return travel(buildMove(body, null, merged([
    { t: 0, ...HOLD, pelvis: [0, base - 0.03, 0.05], pelvisTurn: [2, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [6, 0, 0], footL: l, footR: foot(0.13, 0.04) },
    { t: 0.10, footR: foot(0.13, 0.04, { pitch: 20 }) },
    { t: tap, exact: true, pelvis: [-0.04, base - 0.15, 0.07], pelvisTurn: [30, 0, -2], spine: [30, 0, 0], chest: [14, 0, 0], head: [-8, 0, 0], ...GRIP, ball: { at: [0.08, BOOT[0], -0.50], space: 'model', turn: [70, 0, 0] }, footR: { at: [0.10, BOOT[1], -0.44], heading: 4, pitch: 0, down: false } },
    { t: 0.44, ...HOLD, ball: { at: [0.02, -0.18, -0.36], space: 'chest', turn: [30, 0, 0] }, pelvis: [0, base - 0.07, -0.12], pelvisTurn: [12, 0, 0], spine: [12, 0, 0], chest: [4, 0, 0], head: [-6, 0, 0], footL: { ...l, pitch: 24 }, footR: ahead(0.13, 0.36, { up: 0.12, pitch: 8 }) },
    { t: 0.54, footR: ahead(0.13, 0.52) }, { t: 0.56, pelvis: [0, base - 0.10, -0.34], pelvisTurn: [18, 0, 0], footL: ahead(-0.12, 0.02, { up: 0.14, pitch: 60 }) },
    { t: 0.68, footR: ahead(0.13, 0.52, { pitch: 36 }), footL: ahead(-0.12, 0.72, { up: 0.16, pitch: 30 }) }, { t: 0.76, footR: ahead(0.13, 0.62, { up: 0.14, pitch: 64 }), footL: ahead(-0.12, 1.18) },
    { t: 0.76, pelvis: [0, base - 0.08, -0.92], pelvisTurn: [16, 0, 0], spine: [6, 0, 0], chest: [2, 0, 0], head: [-4, 0, 0] },
    { t: 0.90, footL: ahead(-0.12, 1.18, { pitch: 36 }), footR: ahead(0.13, 1.46, { up: 0.18, pitch: 34 }) },
    { t: 1.0, ...HOLD, pelvis: [0, base - 0.05, -1.93], pelvisTurn: [12, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [0, 0, 0], footL: ahead(-0.12, 1.34, { up: 0.16, pitch: 62 }), footR: ahead(0.13, 2.05) },
  ]), { seconds: 1.0 }), { hips: standingHips(body) });
}

export function holdMoves(body: RigBody): BuiltMove[] {
  const full = { part: 'full', blend: 'contact' } as const, out: BuiltMove[] = [], bind = { bind: BIND, letGo: LETS_GO };
  /** A move that also exists the other way round. */
  const both = (id: BuiltMove['id'], marks: Record<string, number>, take: Take, more: Partial<BuiltMove> = {}) => out.push({ id, ...full, marks, take, ...more }, { id, track: 'mirror', ...full, marks, take: mirrorTake(take), ...more });
  both('presentBall', { place: 0.62 }, present(body), { arms: 3, blend: 'getUp' });
  out.push({ id: 'clearOut', ...full, marks: bind, take: clearOut(body) });
  both('bindDrive', bind, bindDrive(body));
  out.push({ id: 'stealAttempt', ...full, arms: 3, blend: 'ball', marks: { grab: 0.36 }, take: steal(body) });
  both('digPass', { gather: 0.26, release: 0.52 }, dig(body), { arms: 3, blend: 'ball' });
  const propL = scrum(body, PROP(false)), propR = scrum(body, PROP(true)), hooker = scrum(body, HOOKER);
  out.push({ id: 'scrumBind', ...full, marks: { bind: 0.38 }, take: propL.bind }, { id: 'scrumBind', track: 'mirror', ...full, marks: { bind: 0.38 }, take: mirrorTake(propR.bind) });
  out.push({ id: 'scrumDrive', ...full, marks: { bind: 0 }, take: propL.drive }, { id: 'scrumDrive', track: 'mirror', ...full, marks: { bind: 0 }, take: mirrorTake(propR.drive) });
  out.push({ id: 'scrumBind', track: 'partner', ...full, marks: { bind: 0.38 }, take: hooker.bind }, { id: 'scrumDrive', track: 'partner', ...full, marks: { bind: 0 }, take: hooker.drive });
  const second = pack(body, SECOND), last = pack(body, LAST);
  both('packBind', { bind: 0.38 }, second.bind); both('packDrive', { bind: 0 }, second.drive);
  out.push({ id: 'packBind', track: 'partner', ...full, marks: { bind: 0.38 }, take: last.bind }, { id: 'packDrive', track: 'partner', ...full, marks: { bind: 0 }, take: last.drive });
  out.push({ id: 'lineoutThrow', ...full, arms: 3, blend: 'ball', marks: { release: 0.62 }, take: throwIn(body) });
  out.push({ id: 'lineoutJump', ...full, blend: 'ball', marks: { catch: TAKE }, take: jump(body) }, { id: 'lineoutJump', track: 'partner', ...full, blend: 'ball', marks: { bind: 0.22, letGo: 1.48 }, take: lift(body) });
  out.push({ id: 'lineoutLift', ...full, blend: 'ball', marks: { bind: 0.17, letGo: 1.48 }, take: liftBetween(body) });
  out.push({ id: 'tapAndGo', ...full, arms: 3, blend: 'ball', marks: { tap: 0.30 }, take: tapGo(body) });
  return out;
}
