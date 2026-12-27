/** One performance at 60 fps, and the clean-up that every move goes through: planted feet, nothing under the turf, travel. */
import { MOVE_FPS } from '../../src/anim/moves';
import { bendLimb } from '../../src/anim/reach';
import { BONE, BONES } from '../../src/anim/skeleton';
import { qaxis, qinv, qmul, qrotate, qslerp, type Quat, type Vec3 } from '../bvh';
import type { Motion } from '../retarget';
import type { RigBody, Shape } from './body';

const N = BONES.length;
const UP: Vec3 = [0, 1, 0];

export interface Take {
  /** Frames × 71 local rotations. */
  rot: Quat[][];
  /** Pelvis position over the pitch, metres. */
  root: Vec3[];
  /** Fingers of the left and right hand, 0 flat to 1 a loose fist. */
  curl: [number, number][];
  /** Whether each foot is planted. */
  contact: [boolean, boolean][];
  /** Where the player counts as standing: right, back, and turned to the right in radians. */
  travel: Vec3[];
  /** Where the ball is, for moves that handle it. */
  ball?: { at: Vec3; turn: Quat }[];
}

export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Bell-shaped average over time. Beyond the ends, values hold, or carry on at the same speed with `onward`. */
export function soften(values: readonly number[], frames: number, onward = false): number[] {
  const reach = Math.ceil(frames * 2.5), last = values.length - 1;
  return values.map((_, f) => {
    let sum = 0, total = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-0.5 * (k / frames) ** 2);
      const at = f + k, inside = Math.min(last, Math.max(0, at)), back = Math.min(last, Math.max(0, 2 * inside - at));
      sum += w * (onward && at !== inside ? 2 * values[inside] - values[back] : values[inside]); total += w;
    }
    return sum / total;
  });
}

/** Reads a recording at new times: `at(u)` gives the source frame for 0–1 through the move. */
export function resample(m: Motion, seconds: number, at: (u: number) => number, curl: [number, number]): Take {
  const frames = Math.round(seconds * MOVE_FPS) + 1, last = m.rot.length - 1;
  const take: Take = { rot: [], root: [], curl: [], contact: [], travel: [] };
  for (let f = 0; f < frames; f++) {
    const s = Math.min(last, Math.max(0, at(f / (frames - 1)))), a = Math.floor(s), b = Math.min(last, a + 1);
    take.rot.push(m.rot[a].map((q, i) => qslerp(q, m.rot[b][i], s - a)));
    take.root.push(mix(m.root[a], m.root[b], s - a));
    take.curl.push([...curl]); take.contact.push([false, false]); take.travel.push([0, 0, 0]);
  }
  return take;
}

const WRIST = 75 * Math.PI / 180;
/** Recordings sometimes wring a hand right round. Keeps wrists within what a wrist can do, without flips. */
export function tameWrists(t: Take): Take {
  for (const bone of [BONE.handL, BONE.handR]) {
    let last: Quat = [0, 0, 0, 1];
    const turns = t.rot.map(frame => {
      let q = frame[bone];
      if (q[0] * last[0] + q[1] * last[1] + q[2] * last[2] + q[3] * last[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
      last = q;
      const s = Math.hypot(q[0], q[1], q[2]), angle = 2 * Math.atan2(s, q[3]), size = s < 1e-6 ? 0 : WRIST * Math.tanh(angle / WRIST) / s;
      return [q[0] * size, q[1] * size, q[2] * size];
    });
    const smooth = [0, 1, 2].map(c => soften(turns.map(v => v[c]), 1.5));
    t.rot.forEach((frame, f) => {
      const v = smooth.map(c => c[f]), angle = Math.hypot(...v);
      frame[bone] = angle < 1e-6 ? [0, 0, 0, 1] : qaxis([v[0] / angle, v[1] / angle, v[2] / angle], angle);
    });
  }
  return t;
}

/** Turns the whole performance about a point on the pitch. Positive is to the right. */
export function turnTake(t: Take, right: number, x = 0, z = 0): void {
  const q = qaxis(UP, -right);
  t.root = t.root.map(r => { const v = qrotate(q, [r[0] - x, r[1], r[2] - z]); return [v[0] + x, v[1], v[2] + z]; });
  for (const frame of t.rot) frame[BONE.pelvis] = qmul(q, frame[BONE.pelvis]);
}
export function shiftTake(t: Take, x: number, z: number): void {
  t.root = t.root.map(r => [r[0] + x, r[1], r[2] + z]);
}

/** Moves the hips by `by(seconds)`, right, up and back, and leans the whole body to the right by `lean(seconds)` degrees. */
export function warp(t: Take, by: (s: number) => Vec3, lean: (s: number) => number = () => 0): Take {
  t.root = t.root.map((r, f) => { const d = by(f / MOVE_FPS); return [r[0] + d[0], r[1] + d[1], r[2] + d[2]]; });
  t.rot.forEach((frame, f) => { frame[BONE.pelvis] = qmul(qaxis([0, 0, 1], -lean(f / MOVE_FPS) * Math.PI / 180), frame[BONE.pelvis]); });
  return t;
}

const MIRROR = BONES.map(b => BONE[b.name.replace(/[LR]$/, s => (s === 'L' ? 'R' : 'L'))] ?? BONE[b.name]);
export function mirrorTake(t: Take): Take {
  return {
    rot: t.rot.map(frame => frame.map((_, i) => { const o = frame[MIRROR[i]]; return [o[0], -o[1], -o[2], o[3]] as Quat; })),
    root: t.root.map(r => [-r[0], r[1], r[2]]),
    curl: t.curl.map(([l, r]) => [r, l]), contact: t.contact.map(([l, r]) => [r, l]),
    travel: t.travel.map(([x, z, turn]) => [0 - x, z, 0 - turn]),
    ball: t.ball?.map(({ at, turn: [x, y, z, w] }) => ({ at: [-at[0], at[1], at[2]], turn: [x, -y, -z, w] })),
  };
}

/**
 * Plays `b` after `a`, fading over `fade` seconds. `b` is moved and turned so that its hips continue from `a`,
 * pointing the same way: along the body with `lying`, else straight ahead.
 */
export function join(a: Take, b: Take, fade: number, lying = false): Take {
  const n = Math.round(fade * MOVE_FPS), end = a.rot.length - 1, start = end - n;
  const way = (t: Take, f: number) => {
    if (!lying) return heading(t.rot[f]);
    const along = qrotate(t.rot[f][BONE.pelvis], UP);
    return Math.atan2(along[0], -along[2]);
  };
  turnTake(b, way(a, end) - way(b, n));
  shiftTake(b, a.root[end][0] - b.root[n][0], a.root[end][2] - b.root[n][2]);
  const out: Take = { rot: a.rot.slice(0, start), root: a.root.slice(0, start), curl: a.curl.slice(0, start), contact: [], travel: [] };
  for (let f = 0; f < b.rot.length; f++) {
    const t = ease(f / n), k = Math.min(a.rot.length - 1, start + f);
    out.rot.push(b.rot[f].map((q, i) => qslerp(a.rot[k][i], q, t)));
    out.root.push(mix(a.root[k], b.root[f], t));
    out.curl.push([0, 1].map(s => a.curl[k][s] + (b.curl[f][s] - a.curl[k][s]) * t) as [number, number]);
  }
  out.contact = out.rot.map(() => [false, false]); out.travel = out.rot.map(() => [0, 0, 0]);
  return out;
}

/** The way the hips point over the ground, turned right from straight ahead. A lying body points along its spine. */
export function heading(rot: Quat[]): number {
  const ahead = qrotate(rot[BONE.pelvis], [0, 0, -1]), up = qrotate(rot[BONE.pelvis], UP);
  // Lying down, "ahead" points at the sky or the ground, so use the way the feet or head point instead.
  const s = Math.sign(ahead[1]) * Math.min(1, Math.abs(ahead[1]) * 1.2) * -1;
  const x = ahead[0] + up[0] * s, z = ahead[2] + up[2] * s;
  return Math.atan2(x, -z);
}

export const shapeAt = (body: RigBody, t: Take, f: number): Shape => body.stand(Float64Array.from(t.rot[f].flat()), t.root[f]);
/** Writes a solved shape back as local rotations. */
export function keep(t: Take, f: number, { q, p }: Shape): void {
  const world = (i: number) => [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]] as Quat;
  t.rot[f] = BONES.map((b, i) => (b.parent < 0 ? [0, 0, 0, 1] : qmul(qinv(world(b.parent)), world(i))));
  t.root[f] = [p[3], p[4], p[5]];
}

export interface Clean {
  /** Feet that touch the ground under this height (metres above standing) and speed (m/s) are planted. */
  footHeight?: number; footSpeed?: number;
  /** Planted times of each foot in seconds, if the caller knows better than the detector. */
  plants?: [[number, number][], [number, number][]];
  /** Whether hands that rest on the ground are held still too. */
  hands?: boolean;
  /** Pull a body that lies near the ground down onto it. */
  lies?: boolean;
}

interface Span { from: number; to: number; at: Vec3 }

/** Plants feet, keeps skin above the turf and lets the hips sink where a leg would not reach. */
export function clean(t: Take, body: RigBody, { footHeight = 0.045, footSpeed = 0.45, plants, hands = false, lies = false }: Clean = {}): Take {
  const frames = t.rot.length, ends = ['L', 'R'] as const;
  settle(t, body, lies);

  // Where each planted foot stays.
  const spans: Span[][] = ends.map((s, k) => {
    const bone = BONE[`toe${s}`], path = t.rot.map((_, f) => { const { p } = shapeAt(body, t, f); return [p[bone * 3], p[bone * 3 + 1], p[bone * 3 + 2]] as Vec3; });
    const down = plants
      ? path.map((_, f) => plants[k].some(([a, b]) => f / MOVE_FPS >= a - 1e-6 && f / MOVE_FPS <= b + 1e-6))
      : path.map((p, f) => p[1] < body.ground + footHeight && speedOf(path, f) < footSpeed);
    return runs(down, plants ? 1 : 4).map(([from, to]) => {
      const stay = path.slice(from, to + 1), middle = (c: number) => stay.map(p => p[c]).sort((a, b) => a - b)[stay.length >> 1];
      return { from, to, at: [middle(0), body.ground, middle(2)] };
    });
  });
  t.contact = t.rot.map((_, f) => ends.map((_, k) => spans[k].some(s => f >= s.from && f <= s.to)) as [boolean, boolean]);

  const pull = ends.map((s, k) => offsets(t, body, BONE[`toe${s}`], spans[k]));
  // Sink the hips where a planted leg is too short, smoothly.
  const short = t.rot.map((_, f) => {
    const shape = shapeAt(body, t, f);
    return Math.max(...ends.map((s, k) => (t.contact[f][k] ? shortBy(shape, body, k, ankleFor(shape, body, s, pull[k][f])) : 0)));
  });
  const sink = envelope(short, 5);
  t.root = t.root.map((r, f) => [r[0], r[1] - sink[f], r[2]]);

  const rests = hands ? ends.map(s => {
    const bone = BONE[`hand${s}`], shapes = t.rot.map((_, f) => shapeAt(body, t, f));
    const path = shapes.map(({ p }) => [p[bone * 3], p[bone * 3 + 1], p[bone * 3 + 2]] as Vec3);
    const down = shapes.map((shape, f) => body.lowest(shape, 'hands', s) < 0.05 && speedOf(path, f) < 0.7);
    return runs(down, 6).map(([from, to]) => {
      const stay = path.slice(from, to + 1), middle = (c: number) => stay.map(p => p[c]).sort((a, b) => a - b)[stay.length >> 1];
      return { from, to, at: [middle(0), NaN, middle(2)] as Vec3 };
    });
  }) : [];
  const hold = rests.map((r, k) => offsets(t, body, BONE[`hand${ends[k]}`], r));

  const planted = ends.map((_, k) => soften(t.contact.map(c => Number(c[k])), 3));
  for (let f = 0; f < frames; f++) {
    const shape = shapeAt(body, t, f), { q, p } = shape, { bind } = body.rig;
    ends.forEach((s, k) => {
      const foot = BONE[`foot${s}`], toe = BONE[`toe${s}`];
      const to = ankleFor(shape, body, s, pull[k][f]);
      flatToe(shape, foot, toe, planted[k][f]);
      bendLimb(q, p, bind, body.legs[k], to[0], to[1], to[2]);
      body.hang(q, p, toe);
      // Whatever still pokes through the turf comes up.
      for (let n = 0; n < 2; n++) {
        const low = body.lowest(shape, 'feet', s);
        if (low >= -0.004) break;
        bendLimb(q, p, bind, body.legs[k], p[foot * 3], p[foot * 3 + 1] - low - 0.002, p[foot * 3 + 2]); body.hang(q, p, toe);
      }
      const arm = body.arms[k], hand = arm.end * 3;
      if (hands) { const o = hold[k][f]; bendLimb(q, p, bind, arm, p[hand] + o[0], p[hand + 1], p[hand + 2] + o[2]); fingers(shape, body, s); }
      for (let n = 0; n < 2; n++) {
        const low = body.lowest(shape, 'hands', s);
        if (low >= -0.004) break;
        bendLimb(q, p, bind, arm, p[hand], p[hand + 1] - low - 0.002, p[hand + 2]); fingers(shape, body, s);
      }
    });
    keep(t, f, shape);
  }
  return t;
}

function fingers({ q, p }: Shape, body: RigBody, s: 'L' | 'R'): void {
  for (let i = BONE[`hand${s}`] + 1; i < N && /^(thumb|index|middle|ring|little)/.test(BONES[i].name); i++) body.hang(q, p, i);
}

/** Straightens up into `pose` over the last `seconds`, with the feet staying where they are. */
export function standUp(t: Take, body: RigBody, pose: Quat[], height: number, seconds: number): Take {
  const last = t.rot.length - 1, from = last - Math.round(seconds * MOVE_FPS), { bind } = body.rig;
  const turn = qaxis(UP, -heading(t.rot[last])), aim = pose.map((q, i) => (i === BONE.pelvis ? qmul(turn, q) : q));
  const feet = shapeAt(body, t, last).p, x = (feet[BONE.footL * 3] + feet[BONE.footR * 3]) / 2, z = (feet[BONE.footL * 3 + 2] + feet[BONE.footR * 3 + 2]) / 2;
  const ahead = qrotate(turn, [0, 0, standingHips(body)[1] + body.rig.bind[BONE.toeL * 3 + 2] - body.rig.bind[BONE.footL * 3 + 2] + 0.05]);
  const mixed: { shape: Shape; old: Shape; short: number }[] = [];
  for (let f = from; f <= last; f++) {
    const u = ease((f - from) / (last - from)), old = shapeAt(body, t, f);
    t.rot[f] = t.rot[f].map((q, i) => qslerp(q, aim[i], u));
    t.root[f] = mix(t.root[f], [x + ahead[0], height, z + ahead[2]], u);
    const shape = shapeAt(body, t, f);
    mixed.push({ shape, old, short: Math.max(...[0, 1].map(k => { const n = body.legs[k].end * 3; return shortBy(shape, body, k, [old.p[n], old.p[n + 1], old.p[n + 2]]); })) });
  }
  const sink = envelope(mixed.map(m => m.short), 4);
  mixed.forEach(({ shape, old }, i) => {
    const f = from + i;
    t.root[f][1] -= sink[i];
    Object.assign(shape, shapeAt(body, t, f));
    (['L', 'R'] as const).forEach((s, k) => {
      const foot = BONE[`foot${s}`], toe = BONE[`toe${s}`];
      bendLimb(shape.q, shape.p, bind, body.legs[k], old.p[foot * 3], old.p[foot * 3 + 1], old.p[foot * 3 + 2]);
      shape.q.set(old.q.subarray(foot * 4, foot * 4 + 4), foot * 4); shape.q.set(old.q.subarray(toe * 4, toe * 4 + 4), toe * 4);
      body.hang(shape.q, shape.p, toe);
    });
    keep(t, f, shape);
  });
  return t;
}

/** Standing hips sit this far behind the player's spot, as in the standing loops. */
export const standingHips = (body: RigBody): [number, number] => [0, -body.rig.bind[BONE.toeL * 3 + 2] - 0.05];

const TOE_BEND = 60 * Math.PI / 180;
/** Bends the toes back while the heel of a planted foot is up, so they stay on the turf. */
function flatToe({ q }: Shape, foot: number, toe: number, share: number): void {
  const read = (i: number) => [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]] as Quat;
  const pitch = Math.asin(Math.min(1, Math.max(0, -qrotate(read(foot), [0, 0, -1])[1])));
  q.set(qmul(read(foot), qaxis([1, 0, 0], Math.min(TOE_BEND, pitch) * share)), toe * 4);
}

/** Lifts a body out of the ground, or lays it down on it. */
export function settle(t: Take, body: RigBody, lies: boolean): void {
  const lift = t.rot.map((_, f) => {
    const low = body.lowest(shapeAt(body, t, f), 'rest');
    if (low < 0) return -low;
    return lies ? -low * (1 - ease((low - 0.06) / 0.06)) : 0;
  });
  const smooth = soften(lift, 1.5);
  // Never leave skin under the turf because of the smoothing.
  const under = envelope(lift.map((l, f) => Math.max(0, l - smooth[f])), 2);
  t.root = t.root.map((r, f) => [r[0], r[1] + smooth[f] + under[f], r[2]]);
}

/** A smooth curve that is never below the values. */
export function envelope(values: readonly number[], frames: number): number[] {
  const reach = Math.ceil(frames * 2.5), last = values.length - 1;
  const peak = values.map((_, f) => { let m = 0; for (let k = -reach; k <= reach; k++) m = Math.max(m, values[Math.min(last, Math.max(0, f + k))]); return m; });
  return soften(peak, frames);
}

const speedOf = (path: Vec3[], f: number) => {
  const a = path[Math.max(0, f - 1)], b = path[Math.min(path.length - 1, f + 1)];
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * MOVE_FPS / (Math.min(path.length - 1, f + 1) - Math.max(0, f - 1));
};
function runs(on: boolean[], least: number): [number, number][] {
  const out: [number, number][] = [];
  for (let f = 0; f < on.length; f++) {
    if (!on[f]) continue;
    let to = f;
    while (to + 1 < on.length && on[to + 1]) to++;
    // Short touches count only where the move begins or ends.
    if (to - f + 1 >= least || f === 0 || to === on.length - 1) out.push([f, to]);
    f = to;
  }
  return out;
}

const RELEASE = 9;
/** How far to move a joint each frame so that it stays put during its spans, and comes back smoothly between them. */
function offsets(t: Take, body: RigBody, bone: number, spans: Span[]): Vec3[] {
  const at = t.rot.map((_, f) => { const { p } = shapeAt(body, t, f); return [p[bone * 3], p[bone * 3 + 1], p[bone * 3 + 2]] as Vec3; });
  const off = (s: Span, f: number) => s.at.map((x, c) => (Number.isNaN(x) ? 0 : x - at[f][c])) as Vec3;
  return at.map((_, f) => {
    const held = spans.find(s => f >= s.from && f <= s.to);
    if (held) return off(held, f);
    const before = spans.filter(s => s.to < f).pop(), after = spans.find(s => s.from > f);
    const gap = before && after ? after.from - before.to : Infinity;
    const share = Math.min(RELEASE, gap);
    const a = before ? 1 - ease((f - before.to) / share) : 0, b = after ? 1 - ease((after.from - f) / share) : 0;
    const x = before ? off(before, before.to) : [0, 0, 0], y = after ? off(after, after.from) : [0, 0, 0];
    return [0, 1, 2].map(c => x[c] * a + y[c] * b) as Vec3;
  });
}

/** Where the ankle belongs for the ball of the foot to move by `by`. */
function ankleFor({ p }: Shape, _body: RigBody, s: 'L' | 'R', by: Vec3): Vec3 {
  const foot = BONE[`foot${s}`] * 3;
  return [p[foot] + by[0], p[foot + 1] + by[1], p[foot + 2] + by[2]];
}
/** How far the hips must come down for the leg to reach. */
function shortBy({ p }: Shape, body: RigBody, k: number, to: Vec3): number {
  const h = body.legs[k].upper * 3, long = body.legLength * 0.998, flat = Math.hypot(to[0] - p[h], to[2] - p[h + 2]);
  return flat < long ? Math.max(0, p[h + 1] - to[1] - Math.sqrt(long * long - flat * flat)) : 0;
}

/**
 * Sets the player's own path over the pitch: a softened version of the hips' path, starting at 0.
 * `standing` is where the hips are relative to the player at the end, or at the start for moves that begin on their feet.
 * The player turns with their `hips`, with the `path` they run, or not at all.
 */
export function travel(t: Take, { soft = 6, turn = 'none', hips = [0, 0] }: { soft?: number; turn?: 'none' | 'hips' | 'path'; hips?: [number, number] } = {}): Take {
  const x = soften(t.root.map(r => r[0]), soft, true), z = soften(t.root.map(r => r[2]), soft, true);
  let last = 0;
  const end = x.length - 1, way = (f: number) => { const a = Math.max(0, f - 3), b = Math.min(end, f + 3); return Math.atan2(x[b] - x[a], z[a] - z[b]); };
  const yaw = turn === 'none' ? t.rot.map(() => 0) : soften(t.rot.map((r, f) => {
    let h = turn === 'path' ? way(f) : heading(r);
    if (f > 0) h = last + Math.atan2(Math.sin(h - last), Math.cos(h - last));
    return (last = h);
  }), soft, true);
  t.travel = x.map((_, f) => [x[f] - hips[0], z[f] - hips[1], yaw[f]]);
  const [x0, z0] = t.travel[0];
  t.travel = t.travel.map(([a, b, c]) => [a - x0, b - z0, c]);
  shiftTake(t, -x0, -z0);
  return t;
}
