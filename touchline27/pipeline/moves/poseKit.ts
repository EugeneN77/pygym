/**
 * Builds movements from a few key poses, the way an animator would block them out: where the hips are,
 * how the trunk turns, where hands and feet go. Limbs are solved to fit. The trunk trails the hips and
 * the hands trail the trunk by a few hundredths of a second, which is what makes it look alive.
 */
import { MOVE_FPS } from '../../src/anim/moves';
import { palmOfBind } from '../../src/anim/bodyShape';
import { bendLimb, swingLimb } from '../../src/anim/reach';
import { BONE, BONES } from '../../src/anim/skeleton';
import { qaxis, qbetween, qinv, qmul, qrotate, type Quat, type Vec3 } from '../bvh';
import type { RigBody, Shape } from './body';
import { ease, keep, type Take } from './take';

const RAD = Math.PI / 180;
type Space = 'model' | 'chest' | 'ball';

/** Where a hand goes. `at` is the middle of the palm's skin. */
export interface Reach {
  at: Vec3;
  /** `chest`: from the breastbone, turning with it. `ball`: from the middle of the ball. */
  space: Space;
  /** Which way the elbow points, seen from the chest. */
  elbow?: Vec3;
  /** Which way the palm faces, and the fingers point. Left out, the hand follows the forearm. */
  palm?: Vec3; fingers?: Vec3;
}
/** Where a foot goes. `at` is under the ball of the foot, 0 high on the turf. */
export interface Step { at: Vec3; /** Degrees to the right. */ heading: number; /** Degrees the heel is up. */ pitch?: number; down: boolean; /** Height of the step on the way here, metres. */ lift?: number }

/**
 * A leg swinging freely, by its joints, in degrees: thigh forwards of straight down and out to the side, bend of the knee,
 * toes pointed down. `turn` swings the whole leg round to the right.
 */
export interface Swing { hip: number; out?: number; knee: number; point: number; turn?: number; /** Everything is told as the hips see it, for legs of someone who falls. Counts for all swings of that leg. */ hips?: boolean }

/** Whatever a key leaves out follows the curve through the keys that do have it, or the base movement. Turns are pitch (forwards), yaw (right) and roll (right), in degrees. */
export interface Key {
  t: number;
  /** Nothing trails here: every part is exactly where it is told. */
  exact?: boolean;
  pelvis?: Vec3; pelvisTurn?: Vec3; spine?: Vec3; chest?: Vec3; head?: Vec3;
  handL?: Reach; handR?: Reach; footL?: Step; footR?: Step;
  /** Takes over from the steps of that foot, from the last step before the first of these to the next step after the last. */
  swingL?: Swing; swingR?: Swing;
  ball?: { at: Vec3; space: 'model' | 'chest'; turn: Vec3 };
  /** Fingers of each hand, 0 flat to 1 a loose fist. */
  curl?: [number, number];
}

/** A movement to build on, at 60 fps. The last frame holds. */
export interface Base { rot: Quat[][]; root: Vec3[]; contact?: [boolean, boolean][] }

export interface BuildOptions {
  seconds: number;
  /** How far the chest trails the hips, seconds. The hands trail twice as much. */
  lag?: number;
  /** The player's own path over the pitch: x and z, and radians turned to the right. Hips are then keyed from that place, and it becomes the move's travel. */
  path?: (t: number) => [x: number, z: number, turn?: number];
}

export const turnOf = ([pitch, yaw, roll]: Vec3, share = 1): Quat =>
  qmul(qaxis([0, 1, 0], -yaw * RAD * share), qmul(qaxis([1, 0, 0], -pitch * RAD * share), qaxis([0, 0, 1], -roll * RAD * share)));
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => scale(a, 1 / Math.max(1e-9, Math.hypot(...a)));
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));
const quat = (q: Float64Array, i: number) => [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]] as Quat;
const point = (p: Float64Array, i: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] as Vec3;

interface Hand { bone: number; /** Middle of the palm's skin from the wrist. */ centre: Vec3; normal: Vec3; fingers: Vec3 }
const handsOf = new WeakMap<RigBody, [Hand, Hand]>();
/** The hands of a body as they are built: in the hand bone's own axes. */
export function hands(body: RigBody): [Hand, Hand] {
  const known = handsOf.get(body);
  if (known) return known;
  const made = (['L', 'R'] as const).map(s => ({ bone: BONE[`hand${s}`], ...palmOfBind(body.rig.bind, s) })) as unknown as [Hand, Hand];
  handsOf.set(body, made);
  return made;
}
/** Middle of the palm, the way it faces and the way its fingers point, in the world. */
export function palmOf(body: RigBody, { q, p }: Shape, side: 0 | 1): { at: Vec3; normal: Vec3; fingers: Vec3 } {
  const h = hands(body)[side], turn = quat(q, h.bone);
  return { at: add(point(p, h.bone), qrotate(turn, h.centre)), normal: qrotate(turn, h.normal), fingers: qrotate(turn, h.fingers) };
}

/** A smooth curve through values at uneven times. Flat at the ends and wherever `rest` says so. */
export function curve(times: number[], values: number[][], rest: boolean[] = []): (t: number) => number[] {
  const n = times.length, slopes = values.map((v, i) => v.map((x, c) => {
    if (i === 0 || i === n - 1 || rest[i]) return 0;
    const a = times[i] - times[i - 1], b = times[i + 1] - times[i], l = (x - values[i - 1][c]) / a, r = (values[i + 1][c] - x) / b;
    // Never swing past a key that is a turning point.
    if (l * r <= 0) return 0;
    const s = (l * b + r * a) / (a + b), most = 3 * Math.min(Math.abs(l), Math.abs(r));
    return Math.sign(s) * Math.min(Math.abs(s), most);
  }));
  return t => {
    if (t <= times[0]) return values[0];
    if (t >= times[n - 1]) return values[n - 1];
    let i = 0;
    while (times[i + 1] < t) i++;
    const h = times[i + 1] - times[i], u = (t - times[i]) / h, u2 = u * u, u3 = u2 * u;
    return values[i].map((x, c) => (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * slopes[i][c] + (3 * u2 - 2 * u3) * values[i + 1][c] + (u3 - u2) * h * slopes[i + 1][c]);
  };
}
type Curve = (t: number) => number[];
function channel<T>(keys: Key[], get: (k: Key) => T | undefined, read: (v: T) => number[]): Curve | null {
  const used = keys.filter(k => get(k) !== undefined);
  return used.length ? curve(used.map(k => k.t), used.map(k => read(get(k)!))) : null;
}

/** Arms hanging and legs straight, the starting point where nothing else is given. */
export function neutral(body: RigBody): { rot: Quat[]; root: Vec3 } {
  const rot = BONES.map(() => [0, 0, 0, 1] as Quat);
  for (const [s, k] of [['L', 1], ['R', -1]] as const) { rot[BONE[`upperArm${s}`]] = qaxis([0, 0, 1], 0.56 * k); rot[BONE[`foreArm${s}`]] = qaxis([1, 0, 0], 0.12); }
  return { rot, root: [0, body.rig.bind[BONE.pelvis * 3 + 1] - 0.02, 0.04] };
}
const STANCE: [Step, Step] = [{ at: [-0.14, 0, 0], heading: -10, down: true }, { at: [0.14, 0, 0], heading: 10, down: true }];
const ELBOW: [Vec3, Vec3] = [[-0.55, -0.8, 0.35], [0.55, -0.8, 0.35]];

export function buildMove(body: RigBody, base: Base | null, keys: Key[], { seconds, lag = 0.033, path: way }: BuildOptions): Take {
  const frames = Math.round(seconds * MOVE_FPS) + 1, plain = neutral(body), { bind } = body.rig;
  const track = {
    pelvis: channel(keys, k => k.pelvis, v => v), pelvisTurn: channel(keys, k => k.pelvisTurn, v => v),
    spine: channel(keys, k => k.spine, v => v), chest: channel(keys, k => k.chest, v => v), head: channel(keys, k => k.head, v => v),
    curl: channel(keys, k => k.curl, v => v),
    ballTurn: channel(keys, k => k.ball?.turn, v => v),
  };
  const exact = keys.filter(k => k.exact).map(k => k.t);
  const every = [...new Set(keys.map(k => k.t))], clocks = new Map<number, Curve>();
  /**
   * `t` as seen by a part that trails by `by`. Every key reaches that part later than the hips, but less so near an exact
   * key, which reaches it on time. In between, its clock runs smoothly, so nothing rushes in or stalls afterwards.
   */
  const late = (t: number, by: number): number => {
    if (by === 0 || every.length < 2) return t;
    if (!clocks.has(by)) {
      const due = every.map((k, i) => (i === 0 ? k : k + by * exact.reduce((w, e) => Math.min(w, ease(Math.abs(k - e) / 0.25)), 1)));
      clocks.set(by, curve([...due, due[due.length - 1] + 1], [...every, every[every.length - 1] + 1].map(k => [k])));
    }
    return clocks.get(by)!(t)[0];
  };
  const three = (c: Curve | null, t: number): Vec3 => (c ? c(t) as Vec3 : [0, 0, 0]);

  /** Hips, trunk and head at time `t`. */
  const trunk = (t: number, trail: number): { rot: Quat[]; shape: Shape } => {
    const f = Math.min((base?.rot.length ?? 1) - 1, Math.max(0, Math.round(t * MOVE_FPS)));
    const rot = (base ? base.rot[f] : plain.rot).slice(), root = [...(track.pelvis ? three(track.pelvis, t) : base ? base.root[f] : plain.root)] as Vec3;
    if (way) { const [x, z] = way(t); root[0] += x; root[2] += z; }
    const chestAt = late(t, trail), headAt = late(t, -trail * 0.5);
    if (track.pelvisTurn) rot[BONE.pelvis] = qmul(turnOf(three(track.pelvisTurn, t)), rot[BONE.pelvis]);
    if (track.spine) for (const b of ['spine1', 'spine2', 'spine3']) rot[BONE[b]] = qmul(turnOf(three(track.spine, late(t, trail * 0.5)), 1 / 3), rot[BONE[b]]);
    if (track.chest) for (const b of ['spine3', 'spine4']) rot[BONE[b]] = qmul(turnOf(three(track.chest, chestAt), 0.5), rot[BONE[b]]);
    if (track.head) for (const [b, k] of [['neck1', 0.35], ['neck2', 0.3], ['head', 0.35]] as const) rot[BONE[b]] = qmul(turnOf(three(track.head, headAt), k), rot[BONE[b]]);
    return { rot, shape: body.stand(Float64Array.from(rot.flat()), root) };
  };

  // Hands: every key is also written down as seen from the chest, for the stretches between different spaces.
  interface Frame { at: Vec3; turn: Quat }
  const chestOf = ({ q, p }: Shape): Frame => ({ at: point(p, BONE.spine4), turn: quat(q, BONE.spine4) });
  const model: Frame = { at: [0, 0, 0], turn: [0, 0, 0, 1] };
  const out = (f: Frame, v: Vec3) => add(f.at, qrotate(f.turn, v)), into = (f: Frame, v: Vec3) => qrotate(qinv(f.turn), sub(v, f.at));
  const chests = new Map(keys.map(k => [k, chestOf(trunk(k.t, 0).shape)]));

  type Spot = { at: Vec3; space: Space };
  /** The path of something that keys place in one space or another, as a world position at `t`. */
  const path = (spots: { key: Key; spot: Spot }[], frameOf: (space: Space, k: Key) => Frame): (t: number, now: (space: Space) => Frame) => Vec3 => {
    const times = spots.map(s => s.key.t), seen = new Map<Space, Curve>();
    const world = spots.map(({ key, spot }) => out(frameOf(spot.space, key), spot.at));
    for (const space of ['model', 'chest', 'ball'] as const) if (space === 'chest' || spots.some(s => s.spot.space === space))
      seen.set(space, curve(times, spots.map(({ key, spot }, i) => (spot.space === space ? spot.at : into(frameOf(space, key), world[i])))));
    return (t, now) => {
      let i = 0;
      while (i < spots.length - 2 && times[i + 1] < t) i++;
      const a = spots[i].spot.space, b = spots[Math.min(spots.length - 1, i + 1)].spot.space;
      const space = t <= times[0] ? spots[0].spot.space : t >= times[times.length - 1] ? spots[spots.length - 1].spot.space : a === b ? a : 'chest';
      return out(now(space), seen.get(space)!(t) as Vec3);
    };
  };

  const balls = keys.filter(k => k.ball), ballSpots = balls.map(key => ({ key, spot: key.ball! as Spot }));
  const ballPath = ballSpots.length ? path(ballSpots, (s, k) => (s === 'chest' ? chests.get(k)! : model)) : null;
  // The ball's own turn is told as seen from the chest or the pitch, like its place.
  const ballNow = (t: number, chest: Frame): Frame => {
    if (!ballPath) return model;
    const inChest = balls.reduce((near, k) => (Math.abs(k.t - t) < Math.abs(near.t - t) ? k : near)).ball!.space === 'chest';
    const turn = turnOf(three(track.ballTurn, t));
    // From one of those to the other it turns the shortest way, as the chest sees it.
    const n = balls.findIndex(k => k.t > t), a = balls[n - 1], b = balls[n];
    if (n > 0 && (a.ball!.space === 'chest') !== (b.ball!.space === 'chest')) {
      const [from, to] = [a, b].map(k => { const own = turnOf(k.ball!.turn ?? [0, 0, 0]); return k.ball!.space === 'chest' ? own : qmul(qinv(chests.get(k)!.turn), own); });
      return { at: ballPath(t, s => (s === 'chest' ? chest : model)), turn: qmul(chest.turn, blendTurn(from, to, ease((t - a.t) / (b.t - a.t)))) };
    }
    return { at: ballPath(t, s => (s === 'chest' ? chest : model)), turn: inChest ? qmul(chest.turn, turn) : turn };
  };
  const reaches = (['handL', 'handR'] as const).map((name, side) => {
    const used = keys.filter(k => k[name]);
    if (!used.length) return null;
    const spots = used.map(key => ({ key, spot: key[name]! as Spot })), frameOf = (s: Space, k: Key) => (s === 'chest' ? chests.get(k)! : s === 'ball' ? ballNow(k.t, chests.get(k)!) : model);
    /** Directions are turned into the chest's view at each key, so that they blend. */
    const aim = (get: (r: Reach) => Vec3 | undefined, own: boolean) => {
      const some = used.filter(k => get(k[name]!));
      return some.length ? curve(some.map(k => k.t), some.map(k => { const r = k[name]!, v = unit(get(r)!); return own ? v : qrotate(qinv(chests.get(k)!.turn), qrotate(frameOf(r.space, k).turn, v)); })) : null;
    };
    const told = channel(used, k => (k[name]!.palm ? 1 : 0), v => [v])!;
    return { place: path(spots, frameOf), elbow: aim(r => r.elbow ?? ELBOW[side], true)!, palm: aim(r => r.palm, false), fingers: aim(r => r.fingers, false), told };
  });

  const steps = (['footL', 'footR'] as const).map((name, k) => {
    const used = keys.filter(key => key[name]).map(key => ({ t: key.t, step: key[name]! }));
    return used.length ? used : base ? null : [{ t: 0, step: STANCE[k] }];
  });

  const swings = (['swingL', 'swingR'] as const).map((name, k) => {
    const used = keys.filter(key => key[name]), path = channel(used, key => key[name], s => [s.hip, s.out ?? 0, s.knee, s.point, s.turn ?? 0]);
    if (!path) return null;
    const a = used[0].t, b = used[used.length - 1].t, on = keys.filter(key => key[k ? 'footR' : 'footL']).map(key => key.t);
    const from = on.filter(t => t < a).pop() ?? a - 0.1, to = on.find(t => t > b) ?? b + 0.1;
    return { path, hips: used.some(key => key[name]!.hips), share: (t: number) => (t < a ? ease((t - from) / (a - from)) : t > b ? 1 - ease((t - b) / (to - b)) : 1) };
  });

  const take: Take = { rot: [], root: [], curl: [], contact: [], travel: [], ball: ballPath ? [] : undefined };
  for (let f = 0; f < frames; f++) {
    const t = f / MOVE_FPS, { shape } = trunk(t, lag), { q, p } = shape, hand = late(t, lag * 2);
    // Hands are dragged along by the chest: they go where it was turned a moment ago.
    const chest: Frame = { at: point(p, BONE.spine4), turn: chestOf(trunk(late(t, lag), lag).shape).turn };
    const ball = ballNow(hand, chest), now = (s: Space) => (s === 'chest' ? chest : s === 'ball' ? ball : model);
    take.ball?.push(ball);
    reaches.forEach((r, side) => {
      if (!r) return;
      const h = hands(body)[side], limb = body.arms[side], at = r.place(hand, now), turnTo = (v: number[]) => qrotate(chest.turn, unit(v as Vec3));
      raiseShoulder(shape, body, side, at);
      const elbow = turnTo(r.elbow(hand)), told = r.palm ? r.told(hand)[0] : 0;
      for (let n = 0; n < 4; n++) {
        const wrist = within(point(p, limb.upper), sub(at, qrotate(quat(q, h.bone), h.centre)), body.armLength);
        bendLimb(q, p, bind, limb, wrist[0], wrist[1], wrist[2], 0.995);
        swingLimb(q, p, bind, limb, elbow[0], elbow[1], elbow[2]);
        // The wrist follows the forearm, turned as far as the palm is told.
        let turn = quat(q, limb.lower);
        if (told > 0) {
          const palm = turnTo(r.palm!(hand)), along = r.fingers ? turnTo(r.fingers(hand)) : qrotate(turn, h.fingers);
          turn = blendTurn(turn, facing(h, palm, along), told);
        }
        q.set(turn, h.bone * 4);
      }
      hangHand(shape, body, h.bone);
    });

    const contact: [boolean, boolean] = [false, false];
    steps.forEach((list, k) => {
      if (!list) { contact[k] = base?.contact?.[Math.min(base.rot.length - 1, f)]?.[k] ?? false; return; }
      const limb = body.legs[k], toe = BONE[k ? 'toeR' : 'toeL'];
      let i = 0;
      while (i < list.length - 1 && list[i + 1].t <= t + 1e-6) i++;
      const a = list[i], b = list[Math.min(list.length - 1, i + 1)], u = b.t > a.t ? Math.max(0, (t - a.t) / (b.t - a.t)) : 0;
      const still = Math.hypot(...sub(a.step.at, b.step.at)) < 0.01, far = Math.hypot(a.step.at[0] - b.step.at[0], a.step.at[2] - b.step.at[2]);
      contact[k] = a.step.down && (u < 1e-6 || still && b.step.down) || b.step.down && still && u >= 1 - 1e-6;
      const w = a.step.down && b.step.down ? ease(u) : u, place = curveStep(list, i, t, w);
      if (a.step.down && b.step.down && !still) place[1] += (b.step.lift ?? Math.min(0.16, 0.05 + far * 0.14)) * Math.sin(Math.PI * Math.min(1, u ** 0.85));
      const heading = a.step.heading + (b.step.heading - a.step.heading) * ease(u), up = (a.step.pitch ?? 0) + ((b.step.pitch ?? 0) - (a.step.pitch ?? 0)) * ease(u);
      // Pushing off tips the foot onto its toes, swinging through lets them hang.
      const swing = a.step.down && b.step.down && !still ? Math.sin(Math.PI * Math.min(1, u * 1.35)) * (u * 1.35 < 1 ? 28 : 0) : 0;
      const turn = qmul(qaxis([0, 1, 0], -heading * RAD), qaxis([1, 0, 0], -(up + swing) * RAD));
      const ankle = sub([place[0], place[1] + body.ground, place[2]], qrotate(turn, sub(point(bind as unknown as Float64Array, toe), point(bind as unknown as Float64Array, limb.end))));
      // Knees point where hips and foot point. Lying down, that is wherever the belly faces.
      const ahead = qrotate(quat(q, BONE.pelvis), [0, 0, -1]), knee = unit(add(ahead, scale([Math.sin(heading * RAD), 0.25, -Math.cos(heading * RAD)], 1 - Math.abs(ahead[1]))));
      bendLimb(q, p, bind, limb, ankle[0], ankle[1], ankle[2]);
      swingLimb(q, p, bind, limb, knee[0], knee[1], knee[2]);
      q.set(turn, limb.end * 4); body.hang(q, p, toe);
      q.set(qmul(turn, qaxis([1, 0, 0], Math.max(0, Math.min(60, up + swing)) * RAD * (1 - 0.5 * ease(place[1] / 0.12)))), toe * 4); // toes let go of the turf last
      const free = swings[k], share = free?.share(t) ?? 0;
      if (!free || share <= 0) return;
      contact[k] = false;
      const [hip, side, bent, tip, round] = free.path(t), own: Quat = free.hips ? quat(q, BONE.pelvis) : [0, 0, 0, 1], thigh = qmul(qmul(own, qaxis([0, 1, 0], -round * RAD)), qmul(qaxis([0, 0, 1], (k ? side : -side) * RAD), qaxis([1, 0, 0], hip * RAD)));
      const shin = qmul(thigh, qaxis([1, 0, 0], -bent * RAD)), sole = qmul(shin, qaxis([1, 0, 0], -tip * RAD));
      for (const [b, to] of [[limb.upper, thigh], [limb.lower, shin], [limb.end, sole], [toe, sole]] as [number, Quat][]) {
        q.set(blendTurn(quat(q, b), to, share), b * 4);
        if (b !== limb.upper) body.hang(q, p, b);
      }
    });
    take.rot.push([]); take.root.push([0, 0, 0]); take.travel.push(way ? [way(t)[0], way(t)[1], way(t)[2] ?? 0] : [0, 0, 0]);
    contact.forEach((down, k) => { if (!down && (steps[k] || swings[k])) clearTurf(shape, body, k); });
    keep(take, f, shape);
    take.curl.push((track.curl ? track.curl(hand) : [0.3, 0.3]) as [number, number]); take.contact.push(contact);
  }
  return take;
}

/** A foot in the air never brushes through the turf. */
function clearTurf(shape: Shape, body: RigBody, k: number): void {
  const { q, p } = shape, limb = body.legs[k], toe = BONE[k ? 'toeR' : 'toeL'], low = body.lowest(shape, 'feet', k ? 'R' : 'L') - 0.004;
  if (low >= 0) return;
  const foot = quat(q, limb.end), at = limb.end * 3;
  bendLimb(q, p, body.rig.bind, limb, p[at], p[at + 1] - low, p[at + 2]);
  q.set(foot, limb.end * 4); body.hang(q, p, toe);
}

/** Straight between planted steps, along a curve through steps in the air. */
function curveStep(list: { t: number; step: Step }[], i: number, t: number, w: number): Vec3 {
  const a = list[i].step, b = list[Math.min(list.length - 1, i + 1)].step;
  if (a.down && b.down) return mix(a.at, b.at, w);
  return curve(list.map(s => s.t), list.map(s => s.step.at), list.map(s => s.step.down))(t) as Vec3;
}

/** A straight arm locks: the last bit of reach costs more and more, so that elbows ease out instead of snapping. */
function within(shoulder: Vec3, wrist: Vec3, long: number): Vec3 {
  const v = sub(wrist, shoulder), far = Math.hypot(...v) / long, from = 0.92, most = 0.985;
  return far <= from ? wrist : add(shoulder, scale(v, (from + (most - from) * (1 - Math.exp(-(far - from) / (most - from)))) / far));
}

/** The hand turned so that its palm faces `palm`, with fingers as near to `along` as that allows. */
function facing(h: Hand, palm: Vec3, along: Vec3): Quat {
  const fingers = unit(sub(along, scale(palm, dot(along, palm)))), first = qbetween(h.fingers, fingers), now = qrotate(first, h.normal);
  return qmul(qaxis(fingers, Math.atan2(dot(cross(now, palm), fingers), dot(now, palm))), first);
}
function blendTurn(a: Quat, b: Quat, t: number): Quat {
  const s = dot4(a, b) < 0 ? -1 : 1, q = a.map((x, c) => x * (1 - t) + b[c] * s * t), n = Math.hypot(...q);
  return q.map(x => x / n) as Quat;
}
const dot4 = (a: Quat, b: Quat) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

/** Lifts and pushes the shoulder towards a hand that goes high, far forward or across. */
function raiseShoulder(shape: Shape, body: RigBody, side: number, at: Vec3): void {
  const { q, p } = shape, s = side ? 'R' : 'L', bone = BONE[`clavicle${s}`], arm = BONE[`upperArm${s}`], out = side ? 1 : -1;
  const v = qrotate(qinv(quat(q, BONE.spine4)), sub(at, point(p, arm))), far = Math.min(1.2, Math.hypot(...v) / body.armLength);
  const up = far * Math.max(-4, 26 * v[1] / Math.max(0.2, Math.hypot(...v))), ahead = far * Math.max(-12, 20 * -v[2] / Math.max(0.2, Math.hypot(...v)));
  const turn = qmul(qaxis([0, 1, 0], ahead * out * RAD), qaxis([0, 0, 1], up * out * RAD));
  const chest = quat(q, BONE.spine4);
  q.set(qmul(chest, qmul(turn, qmul(qinv(chest), quat(q, bone)))), bone * 4);
  body.hang(q, p, arm); // the arm hangs from the shoulder's new place
  const fore = BONE[`foreArm${s}`], hand = BONE[`hand${s}`];
  body.hang(q, p, fore); body.hang(q, p, hand);
}

/** Moves the fingers along with their hand. */
export function hangHand({ q, p }: Shape, body: RigBody, bone: number): void {
  for (let i = bone + 1; i < BONES.length && /^(thumb|index|middle|ring|little)/.test(BONES[i].name); i++) { q.set(quat(q, BONES[i].parent), i * 4); body.hang(q, p, i); }
}
