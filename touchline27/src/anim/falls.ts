/**
 * Players who go to ground, as thirteen capsules a body in a physics world. Muscles pull every joint towards the pose that the
 * move has in mind, so a falling player braces instead of going limp. How a fall looks is decided here, who falls and where to
 * is not.
 */
import type * as Rapier from '@dimforge/rapier3d-compat';
import { anim } from '../config/anim';
import { clamp, hypot, qApply, qAxis, qBetween, qBlend, qMul, qMulInv, smooth, type Floats } from '../core/math';
import { COUNT, createShapes, PART, PART_BONE, PARTS, type BodyShapes, type PartName } from './bodyShape';
import type { PlayerPack } from './playerPack';
import { armLimbs } from './reach';
import { BONE, BONES } from './skeleton';

type Physics = typeof Rapier;

/** Most bodies in the physics at once. */
export const MAX_FALLS = 6;
/** Most players on their feet that the physics takes notice of. */
const POSTS = 8;
const N = BONES.length, STEP = 1 / 60, RAD = Math.PI / 180;
/** How often the physics goes over all joints and contacts in a step, and how thoroughly. With less, knees under a heavy body bend the wrong way. */
const ROUNDS = 8, DEPTH = 2;
/** Share of the body's weight in each part. Limbs get more than they have: under a heavy body, light ones bend the wrong way. */
const WEIGHT: Record<string, number> = { head: 0.06, chest: 0.2, pelvis: 0.14, upperArm: 0.045, foreArm: 0.045, thigh: 0.115, calf: 0.065, foot: 0.03 };
/** Kilograms in a cubic metre of capsules, which leave out some of the trunk. */
const DENSITY = 1350;
const GRIP = 0.75;
/** Bodies sink in a little, so the ground is this much higher for them, metres. */
const SOFT = 0.005;
/** A fall is abandoned when any part is faster than this, m/s, or this deep in the turf, metres. */
const LOST = { speed: 15, depth: 0.3 };
/** A body rests once every part has been slower than this, m/s and radians a second, for this long, seconds. */
const STILL = { speed: 0.15, spin: 4, time: 0.15 };
/** Seconds after which any part that is still stays put. A limb that is wedged in would tremble otherwise. */
const PIN = 1.0;
/** Seconds after the start at which muscles begin to relax, and at which the last movements die away, and how long each takes. */
const CALM = { from: 0.45, over: 0.45 }, REST = { from: 0.75, over: 0.2, keep: 0.1 };
/** The ball, for falls: a sphere, metres and kilograms. */
const BALL = { radius: 0.1, mass: 0.44 };
/** Fastest that a part turns, radians a second. */
const MOST_SPIN = 18;
/** Hardest push along the ground towards the place where the fall should end, m/s², until when, seconds, and how close is good enough, metres. */
const GUIDE = { push: 9, until: 0.7, near: 0.06 };
/** Seconds in which hands, feet and neck go from where they were to where the move has them. */
const EASE = 0.3;
/** How much further than it can an elbow is bent before the second hand slips off the ball, radians. */
const SLIP = 0.1;

/** Resistance of each part, with what hangs on it, to being turned. The heavier side of a joint moves less. */
const LAZY: Record<string, number> = { head: 0.06, chest: 1.6, pelvis: 1.2, upperArm: 0.14, foreArm: 0.05, thigh: 0.7, calf: 0.2, foot: 0.02 };
/**
 * How far each joint goes, degrees: folding, turning about the limb, and sideways, each from and to. Right side of the body.
 * Zero is the way the body was modelled, with elbows bent by 46 and knees by 6. Folding is backwards for the trunk, forwards for hip and foot, and the only way that knees and elbows go.
 */
const REACH: Record<string, readonly number[]> = {
  chest: [-50, 25, -35, 35, -28, 28], head: [-42, 40, -50, 50, -32, 32], upperArm: [-92, 92, -75, 75, -92, 92], foreArm: [-42, 102, -55, 55, -5, 5],
  thigh: [-28, 115, -40, 40, -18, 48], calf: [-4, 138, -9, 9, -4, 4], foot: [-40, 40, -14, 14, -14, 14],
};
interface Joint {
  child: number; parent: number;
  /** Share of a turn between the two that the child takes. */
  share: number;
  /** Axes of the joint as the parent and as the child have them: folding, along the limb, sideways. Two quaternions. */
  frame: Float64Array;
  /** Radians, in the order of `REACH`. */
  reach: Float64Array;
}
const plain = (part: PartName) => part.replace(/[LR]$/, '');

function jointsOf(bind: Float64Array): Joint[] {
  const to = (a: string, b: string) => { const v = [0, 1, 2].map(c => bind[BONE[b] * 3 + c] - bind[BONE[a] * 3 + c]), n = Math.hypot(...v); return v.map(x => x / n); };
  const arms = armLimbs(bind);
  const make = (child: PartName, parent: PartName, fold: readonly number[], along: number[], rest?: number[]): Joint => {
    const a = LAZY[plain(child)], b = LAZY[plain(parent)], left = child.endsWith('L'), frame = new Float64Array(8), t = new Float64Array(12);
    // Square axes: along the limb, then folding, then sideways.
    const d = fold.reduce((sum, x, c) => sum + x * along[c], 0), flat = fold.map((x, c) => x - along[c] * d), n = Math.hypot(...flat), x = flat.map(v => v / n);
    qBetween(t, 0, 1, 0, 0, x[0], x[1], x[2]); qApply(t, 4, t, 0, 0, 1, 0);
    const cx = t[5] * along[2] - t[6] * along[1], cy = t[6] * along[0] - t[4] * along[2], cz = t[4] * along[1] - t[5] * along[0];
    qAxis(t, 8, x[0], x[1], x[2], Math.atan2(cx * x[0] + cy * x[1] + cz * x[2], t[4] * along[0] + t[5] * along[1] + t[6] * along[2]));
    qMul(frame, 4, t, 8, t, 0);
    const reach = Float64Array.from(REACH[plain(child)], v => v * RAD);
    // Angles are counted from the middle of what the joint can do: the physics is firm there and lets go near half a turn.
    const middle = (reach[0] + reach[1]) / 2; reach[0] -= middle; reach[1] -= middle;
    if (rest) qBetween(t, 0, along[0], along[1], along[2], rest[0], rest[1], rest[2]); else qAxis(t, 0, x[0], x[1], x[2], middle);
    qMul(frame, 0, t, 0, frame, 4);
    if (left && !rest) { [reach[4], reach[5]] = [-reach[5], -reach[4]]; }
    return { child: PART[child], parent: PART[parent], share: b / (a + b), frame, reach };
  };
  return [make('chest', 'pelvis', [1, 0, 0], [0, 1, 0]), make('head', 'chest', [1, 0, 0], [0, 1, 0]), ...(['L', 'R'] as const).flatMap((s, k) => {
    const out = k ? 0.6 : -0.6;
    return [
      make(`upperArm${s}`, 'chest', arms[k].hinge, to(`upperArm${s}`, `foreArm${s}`), [out, 0, -0.8]), make(`foreArm${s}`, `upperArm${s}`, arms[k].hinge, to(`foreArm${s}`, `hand${s}`)),
      make(`thigh${s}`, 'pelvis', [1, 0, 0], [0, 1, 0]), make(`calf${s}`, `thigh${s}`, [-1, 0, 0], to(`calf${s}`, `foot${s}`)), make(`foot${s}`, `calf${s}`, [1, 0, 0], [0, 1, 0]),
    ];
  })];
}
/** A joint's frame and limits, which the typings of the physics leave out. */
interface RawJoints { jointSetLimits(joint: number, axis: number, min: number, max: number): void }
const JOINTS = 12, FIRST_AXIS = 3;
/** Fastest that a joint which starts beyond its reach is brought back, radians a second. */
const EASE_IN = 4;
/** How far beyond its reach a joint may stay when the body comes to rest, radians. */
const SETTLE = 0.12;

interface Build { bind: Float64Array; joints: Joint[]; weight: number }
interface Slot {
  agent: number; state: 'free' | 'falling' | 'resting' | 'lost';
  bodies: Rapier.RigidBody[]; joints: Rapier.ImpulseJoint[];
  /** The ball on one forearm, and what keeps the other hand on it. */
  ball: Rapier.Collider | null; clasp: Rapier.ImpulseJoint | null;
  /** How far every joint may go now, radians: 12 × 6. */
  reach: Float64Array;
  build: number;
  /** Seconds since the start, and how long the body has been still. */
  time: number; still: number;
  /** Where the hips should come to rest, world x and z. */
  toX: number; toZ: number;
  /** Now and a step ago: 13 × 3 and 13 × 4. */
  at: Float64Array; turn: Float64Array; atWas: Float64Array; turnWas: Float64Array;
  speed: Float64Array; spin: Float64Array;
  /** How the move wants every part turned. */
  aim: Float64Array;
  /** Local rotations at the start, for bones that no capsule carries. */
  first: Float64Array;
}

/** Positions of the pivot between two parts that have more bones between them than the physics: the middle of the bend. */
const BACK_PIVOT = [BONE.spine2, BONE.spine3], NECK_PIVOT = [BONE.neck2, BONE.neck2];
const SPINE = [BONE.spine1, BONE.spine2, BONE.spine3, BONE.spine4], NECK = [BONE.neck1, BONE.neck2, BONE.head];
/** The capsule that turns each bone, −1 for none. */
const CARRIES = BONES.map((_, b) => PART_BONE.indexOf(b));
/**
 * Who bumps into whom, as 16 bits: the turf, then a bit for each body and one for its forearms with the ball. The parts of a
 * body pass through each other, but forearms and ball stay outside their own trunk.
 */
const TURF_BIT = 1, bodyBit = (slot: number) => 2 << slot, armBit = (slot: number) => 2 << MAX_FALLS + slot;
const groupsOf = (slot: number, part: number): number =>
  part === PART.foreArmL || part === PART.foreArmR ? armBit(slot) << 16 | 0xffff & ~armBit(slot)
    : bodyBit(slot) << 16 | 0xffff & ~(part === PART.chest || part === PART.pelvis ? bodyBit(slot) : bodyBit(slot) | armBit(slot));

/** Whoever stands nearby is an upright post: how thick, how high, how far from the fall it starts to count, metres, and how fast it may walk, m/s. */
const POST = { radius: 0.17, high: 1.5, near: 2, clear: 0.05, pace: 4 }, POST_BIT = 1 << 13;
interface Post { agent: number; body: Rapier.RigidBody; collider: Rapier.Collider; x: number; z: number; solid: boolean; seen: boolean }

/** `falls` turns the physics on. The file is large, so ask for it when there is time. */
export async function loadFalls(pack: PlayerPack): Promise<Falls> {
  const physics = await import('@dimforge/rapier3d-compat');
  await physics.init();
  return new Falls(physics, pack);
}

export class Falls {
  world!: Rapier.World;
  /** How hard bodies hold the pose of the fall: 0 limp, 1 rigid. */
  stiffness = anim.fallStiffness;
  private readonly slots: Slot[];
  private readonly posts: Post[] = [];
  private readonly shapes: BodyShapes;
  private readonly builds: Build[];
  /** How far the physics is ahead of what is shown, seconds. */
  private ahead = 0;
  /** How far the moment that is shown lies between the last two steps, 0–1. */
  private share = 1;
  private readonly t = new Float64Array(40);
  private readonly vec = { x: 0, y: 0, z: 0 };
  private readonly quat = { x: 0, y: 0, z: 0, w: 1 };

  constructor(private readonly physics: Physics, pack: PlayerPack) {
    this.shapes = createShapes(pack);
    this.builds = pack.builds.map((_, b) => {
      const bind = new Float64Array(N * 3);
      BONES.forEach((bone, i) => { for (let c = 0; c < 3; c++) bind[i * 3 + c] = pack.bindLocal[(b * N + i) * 3 + c] + (bone.parent < 0 ? 0 : bind[bone.parent * 3 + c]); });
      const { ends, radius } = this.shapes[b]; let volume = 0;
      for (let k = 0; k < COUNT; k++) volume += Math.PI * radius[k] ** 2 * (Math.hypot(...[0, 1, 2].map(c => ends[k * 6 + 3 + c] - ends[k * 6 + c])) + 4 / 3 * radius[k]);
      return { bind, joints: jointsOf(bind), weight: volume * DENSITY };
    });
    this.slots = Array.from({ length: MAX_FALLS }, () => ({
      agent: -1, state: 'free', bodies: [], joints: [], ball: null, clasp: null, reach: new Float64Array(JOINTS * 6), build: 0, time: 0, still: 0, toX: 0, toZ: 0, at: new Float64Array(COUNT * 3), turn: new Float64Array(COUNT * 4), atWas: new Float64Array(COUNT * 3),
      turnWas: new Float64Array(COUNT * 4), speed: new Float64Array(COUNT * 3), spin: new Float64Array(COUNT * 3), aim: new Float64Array(COUNT * 4), first: new Float64Array(N * 4),
    }));
    this.reset();
  }

  /** Forgets everybody and starts with an empty pitch. */
  reset(): void {
    const { physics } = this;
    for (const s of this.slots) { s.agent = -1; s.state = 'free'; s.bodies.length = s.joints.length = 0; s.ball = s.clasp = null; }
    try { this.world?.free(); } catch { /* a world that broke cannot be tidied up */ }
    this.world = new physics.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP; this.world.numSolverIterations = ROUNDS; this.world.numInternalPgsIterations = DEPTH;
    this.world.createCollider(physics.ColliderDesc.cuboid(500, 5, 500).setTranslation(0, SOFT - 5, 0).setFriction(GRIP).setCollisionGroups(TURF_BIT << 16 | 0xffff));
    this.posts.length = 0;
    for (let k = 0; k < POSTS; k++) {
      const body = this.world.createRigidBody(physics.RigidBodyDesc.kinematicPositionBased()), long = POST.high / 2 - POST.radius;
      const collider = this.world.createCollider(physics.ColliderDesc.capsule(long, POST.radius).setTranslation(0, POST.high / 2, 0).setFriction(0.2).setRestitution(0).setCollisionGroups(POST_BIT << 16 | 0xffff & ~TURF_BIT & ~POST_BIT).setEnabled(false), body);
      this.posts.push({ agent: -1, body, collider, x: 0, z: 0, solid: false, seen: false });
    }
    this.ahead = 0;
  }

  /** True while somebody is falling. */
  get busy(): boolean { for (const s of this.slots) if (s.state === 'falling') return true; return false; }
  /** Tells where somebody on their feet is, every frame while anybody falls. Whoever falls against them is stopped, and they are not pushed. */
  stand(agent: number, x: number, z: number, dt: number): void {
    let near = 9, post: Post | null = null;
    for (const s of this.slots) if (s.state === 'falling') for (let k = 0; k < COUNT; k++) near = Math.min(near, hypot(s.at[k * 3] - x, s.at[k * 3 + 2] - z) - this.shapes[s.build].radius[k]);
    for (const p of this.posts) if (p.agent === agent) post = p;
    if (near > POST.near) return;
    if (!post) for (const p of this.posts) if (p.agent < 0) { post = p; post.agent = agent; post.x = x; post.z = z; break; }
    if (!post) return;
    const { vec } = this, slow = hypot(x - post.x, z - post.z) <= POST.pace * dt;
    // Nobody becomes solid inside somebody else, and a runner who is too fast to stop goes over the top.
    const solid = slow && (post.solid || near > POST.radius + POST.clear);
    vec.x = post.x = x; vec.y = 0; vec.z = post.z = z;
    if (post.solid && solid) post.body.setNextKinematicTranslation(vec); else post.body.setTranslation(vec, false);
    if (solid !== post.solid) { post.solid = solid; post.collider.setEnabled(solid); }
    post.seen = true;
  }
  /** Posts that nobody asked for in this frame are free again. */
  private tidy(): void {
    for (const p of this.posts) { if (!p.seen && p.agent >= 0) { p.agent = -1; if (p.solid) { p.solid = false; p.collider.setEnabled(false); } } p.seen = false; }
  }

  private slot(agent: number): Slot | null { for (const s of this.slots) if (s.agent === agent) return s; return null; }
  /** Keeps a place for a player. False when all are taken. */
  reserve(agent: number): boolean {
    if (this.slot(agent)) return true;
    const s = this.slot(-1);
    if (!s) return false;
    s.agent = agent; s.state = 'free';
    return true;
  }
  /** What has become of a player's fall. `free` is one that has a place but has not begun. */
  state(agent: number): Slot['state'] | null { return this.slot(agent)?.state ?? null; }

  release(agent: number): void {
    const s = this.slot(agent);
    if (!s) return;
    this.clear(s); s.agent = -1; s.state = 'free';
  }

  /**
   * Hands a body to the physics as it is drawn now: `q` and `p` are its bones, `turns` and `joints` the same `dt` ago. `vx` and
   * `vz` are how fast the player as a whole goes, and the hips should end up at `toX`, `toZ`.
   */
  begin(agent: number, build: number, q: Floats, p: Floats, turns: Floats, joints: Floats, dt: number, vx: number, vz: number, toX: number, toZ: number): void {
    const s = this.slot(agent)!, { physics, world, t } = this, { joints: list, weight } = this.builds[build], { ends, radius } = this.shapes[build], from = agent * N;
    const place = this.slots.indexOf(s);
    if (!this.slots.some(o => o.state === 'falling')) this.ahead = 0;
    s.build = build; s.time = 0; s.still = 0; s.toX = toX; s.toZ = toZ; s.state = 'falling';
    for (let b = 1; b < N; b++) { const P = BONES[b].parent * 4; t[0] = -q[P]; t[1] = -q[P + 1]; t[2] = -q[P + 2]; t[3] = q[P + 3]; qMul(s.first, b * 4, t, 0, q, b * 4); }
    let mx = 0, mz = 0;
    for (let k = 0; k < COUNT; k++) {
      const b = PART_BONE[k], share = WEIGHT[plain(PARTS[k])];
      for (let c = 0; c < 3; c++) { s.at[k * 3 + c] = p[b * 3 + c]; s.speed[k * 3 + c] = (p[b * 3 + c] - joints[(from + b) * 3 + c]) / dt; }
      for (let c = 0; c < 4; c++) s.turn[k * 4 + c] = s.aim[k * 4 + c] = q[b * 4 + c];
      qMulInv(t, 0, q, b * 4, turns, (from + b) * 4); this.vector(t, 0, 4);
      const spin = hypot(t[4], t[5], t[6]) / dt, fit = (spin > MOST_SPIN ? MOST_SPIN / spin : 1) / dt;
      for (let c = 0; c < 3; c++) s.spin[k * 3 + c] = t[4 + c] * fit;
      mx += s.speed[k * 3] * share; mz += s.speed[k * 3 + 2] * share;
    }
    s.atWas.set(s.at); s.turnWas.set(s.turn);
    for (let k = 0; k < COUNT; k++) {
      const e = k * 6, x = ends[e + 3] - ends[e], y = ends[e + 4] - ends[e + 1], z = ends[e + 5] - ends[e + 2], long = Math.max(0.01, hypot(x, y, z)), S = k * 3, Q = k * 4;
      // The body as a whole goes as fast as the game says, and no part of it much faster.
      const wide = clamp(s.speed[S] - mx, -4, 4), high = clamp(s.speed[S + 1], -4, 3), deep = clamp(s.speed[S + 2] - mz, -4, 4);
      const body = world.createRigidBody(physics.RigidBodyDesc.dynamic().setTranslation(s.at[S], s.at[S + 1], s.at[S + 2]).setRotation({ x: s.turn[Q], y: s.turn[Q + 1], z: s.turn[Q + 2], w: s.turn[Q + 3] })
        .setLinvel(wide + vx, high, deep + vz).setAngvel({ x: s.spin[S], y: s.spin[S + 1], z: s.spin[S + 2] }).setCanSleep(false));
      qBetween(t, 0, 0, 1, 0, x / long, y / long, z / long);
      world.createCollider(physics.ColliderDesc.capsule(long / 2, radius[k]).setTranslation((ends[e] + ends[e + 3]) / 2, (ends[e + 1] + ends[e + 4]) / 2, (ends[e + 2] + ends[e + 5]) / 2)
        .setRotation({ x: t[0], y: t[1], z: t[2], w: t[3] }).setMass(weight * WEIGHT[plain(PARTS[k])]).setFriction(GRIP).setRestitution(0).setCollisionGroups(groupsOf(place, k)), body);
      s.bodies.push(body);
    }
    list.forEach((j, n) => {
      const b = PART_BONE[j.child], pivot = j.child === PART.chest ? BACK_PIVOT : j.child === PART.head ? NECK_PIVOT : [b, b], { frame, reach } = j;
      for (let c = 0; c < 3; c++) t[c] = (p[pivot[0] * 3 + c] + p[pivot[1] * 3 + c]) / 2;
      const seen = (k: number) => {
        const Q = k * 4; t[4] = -s.turn[Q]; t[5] = -s.turn[Q + 1]; t[6] = -s.turn[Q + 2]; t[7] = s.turn[Q + 3];
        qApply(t, 8, t, 4, t[0] - s.at[k * 3], t[1] - s.at[k * 3 + 1], t[2] - s.at[k * 3 + 2]);
        return { x: t[8], y: t[9], z: t[10] };
      };
      const joint = world.createImpulseJoint(physics.JointData.spherical(seen(j.parent), seen(j.child)), s.bodies[j.parent], s.bodies[j.child], true);
      joint.setContactsEnabled(false); s.joints.push(joint);
      joint.setFrameX1({ x: frame[0], y: frame[1], z: frame[2], w: frame[3] }); joint.setFrameX2({ x: frame[4], y: frame[5], z: frame[6], w: frame[7] });
      // Somebody whose tackler bent them further than is healthy is let back slowly.
      this.bent(s, j);
      for (let c = 0; c < 3; c++) {
        const now = t[24 + c], o = n * 6 + c * 2;
        s.reach[o] = Math.min(reach[c * 2], now - 0.01); s.reach[o + 1] = Math.max(reach[c * 2 + 1], now + 0.01);
        this.limit(joint, c, s.reach[o], s.reach[o + 1]);
      }
    });
  }
  /** Gives a falling player the ball, whose middle is at `at`, in one hand or both, or takes it away: 0 hands. */
  hold(agent: number, hands: number, at: ArrayLike<number>): void {
    const s = this.slot(agent), { physics, world, t } = this;
    if (s?.state !== 'falling') return;
    if (hands < 2 && s.clasp) { world.removeImpulseJoint(s.clasp, true); s.clasp = null; }
    if (hands < 1 && s.ball) { world.removeCollider(s.ball, true); s.ball = null; }
    if (hands < 1 || s.ball) return;
    const { ends } = this.shapes[s.build], arms = [PART.foreArmL, PART.foreArmR];
    // Where the ball is as each forearm has it, and which hand is nearer.
    const seen = arms.map(k => {
      const Q = k * 4; t[4] = -s.turn[Q]; t[5] = -s.turn[Q + 1]; t[6] = -s.turn[Q + 2]; t[7] = s.turn[Q + 3];
      qApply(t, 8, t, 4, at[0] - s.at[k * 3], at[1] - s.at[k * 3 + 1], at[2] - s.at[k * 3 + 2]);
      return { x: t[8], y: t[9], z: t[10] };
    });
    const far = arms.map((k, h) => hypot(seen[h].x - ends[k * 6 + 3], seen[h].y - ends[k * 6 + 4], seen[h].z - ends[k * 6 + 5])), h = far[0] < far[1] ? 0 : 1;
    s.ball = world.createCollider(physics.ColliderDesc.ball(BALL.radius).setTranslation(seen[h].x, seen[h].y, seen[h].z).setMass(BALL.mass).setFriction(GRIP).setCollisionGroups(groupsOf(this.slots.indexOf(s), arms[h])), s.bodies[arms[h]]);
    if (hands > 1) { s.clasp = world.createImpulseJoint(physics.JointData.spherical(seen[0], seen[1]), s.bodies[arms[0]], s.bodies[arms[1]], true); }
  }
  /** Hands on the ball. A second one that was not there at the start does not come. */
  holds(agent: number): number { const s = this.slot(agent); return s?.ball ? (s.clasp ? 2 : 1) : 0; }
  /** How far a joint is folded, turned and bent sideways, radians, into t[24..26]. */
  private bent(s: Slot, { parent, child, frame }: Joint): void {
    const { t } = this;
    qMul(t, 12, s.turn, parent * 4, frame, 0); qMul(t, 16, s.turn, child * 4, frame, 4); t[12] = -t[12]; t[13] = -t[13]; t[14] = -t[14]; qMul(t, 20, t, 12, t, 16);
    const sign = t[23] < 0 ? -2 : 2;
    for (let c = 0; c < 3; c++) t[24 + c] = sign * Math.asin(clamp(t[20 + c], -1, 1));
  }
  private limit(joint: Rapier.ImpulseJoint, axis: number, min: number, max: number): void {
    (joint as unknown as { rawSet: RawJoints }).rawSet.jointSetLimits(joint.handle, FIRST_AXIS + axis, min, max);
  }

  /** The pose that a falling player should hold, world rotations of all bones. */
  aim(agent: number, q: Floats): void {
    const s = this.slot(agent);
    if (s?.state === 'falling') for (let k = 0; k < COUNT; k++) for (let c = 0; c < 4; c++) s.aim[k * 4 + c] = q[PART_BONE[k] * 4 + c];
  }

  /** Moves everybody on by `dt`. */
  update(dt: number): void {
    this.tidy();
    if (!this.busy) return;
    this.ahead -= dt;
    while (this.ahead < -1e-9) { this.tick(); this.ahead += STEP; }
  }

  private tick(): void {
    for (const s of this.slots) if (s.state === 'falling') this.pull(s);
    try { this.world.step(); } catch {
      // Physics that broke down is of no more use. Everybody finishes the animated way.
      const lost = this.slots.map(s => (s.state === 'free' ? -1 : s.agent));
      this.reset();
      this.slots.forEach((s, k) => { if (lost[k] >= 0) { s.agent = lost[k]; s.state = 'lost'; } });
      return;
    }
    for (const s of this.slots) if (s.state === 'falling') { this.read(s); if (s.clasp && this.strained(s)) { this.world.removeImpulseJoint(s.clasp, true); s.clasp = null; } }
  }
  /** Whether holding on to the ball bends an elbow too far. Then the second hand slips off. */
  private strained(s: Slot): boolean {
    const { t } = this, { joints } = this.builds[s.build];
    for (const j of joints) if (j.child === PART.foreArmL || j.child === PART.foreArmR) {
      this.bent(s, j);
      if (t[24] > j.reach[1] + SLIP) return true;
    }
    return false;
  }

  /** Looks at a body after a step: where it is, and whether it rests or has gone wrong. */
  private read(s: Slot): void {
    const { vec, quat } = this;
    s.atWas.set(s.at); s.turnWas.set(s.turn); s.time += STEP;
    let fine = true, fastest = 0, spin = 0;
    for (let k = 0; k < COUNT; k++) {
      const S = k * 3, Q = k * 4, b = s.bodies[k];
      b.translation(vec); s.at[S] = vec.x; s.at[S + 1] = vec.y; s.at[S + 2] = vec.z;
      b.rotation(quat); s.turn[Q] = quat.x; s.turn[Q + 1] = quat.y; s.turn[Q + 2] = quat.z; s.turn[Q + 3] = quat.w;
      const went = hypot(s.at[S] - s.atWas[S], s.at[S + 1] - s.atWas[S + 1], s.at[S + 2] - s.atWas[S + 2]) / STEP;
      // Written so that something that is not a number is not fine.
      fine &&= went < LOST.speed && vec.y > -LOST.depth && Math.abs(quat.w) <= 1.001;
      b.angvel(vec); const turns = hypot(vec.x, vec.y, vec.z);
      fastest = Math.max(fastest, went); spin = Math.max(spin, turns);
      if (s.time > PIN && went < STILL.speed && turns < STILL.spin && b.isDynamic()) b.setBodyType(this.physics.RigidBodyType.Fixed, false);
    }
    if (!fine) { s.at.set(s.atWas); s.turn.set(s.turnWas); this.leave(s, 'lost'); return; }
    s.still = fastest < STILL.speed && spin < STILL.spin ? s.still + STEP : 0;
    if (s.still >= STILL.time) this.leave(s, 'resting');
    // Somebody still tumbling when time is up has gone wrong. Somebody who only rolls a little lies well enough.
    else if (s.time >= anim.fallLimit) this.leave(s, fastest < 1 && s.at[PART.pelvis * 3 + 1] < 0.45 ? 'resting' : 'lost');
  }
  /** Ends a fall. A body at rest stays where it is, for others to fall on. */
  private leave(s: Slot, state: 'resting' | 'lost'): void {
    s.state = state;
    if (state === 'resting') { for (const b of s.bodies) b.setBodyType(this.physics.RigidBodyType.Fixed, false); return; }
    this.clear(s);
  }
  private clear(s: Slot): void {
    for (const b of s.bodies) this.world.removeRigidBody(b);
    s.bodies.length = s.joints.length = 0; s.ball = s.clasp = null;
  }

  /** Axis times angle, the short way round, of the rotation at `i`. */
  private vector(t: Floats, i: number, o: number): void {
    const sign = t[i + 3] < 0 ? -1 : 1, x = t[i], y = t[i + 1], z = t[i + 2], n = hypot(x, y, z), by = n < 1e-9 ? 0 : 2 * Math.atan2(n, t[i + 3] * sign) * sign / n;
    t[o] = x * by; t[o + 1] = y * by; t[o + 2] = z * by;
  }

  /** Muscles, joint limits and a nudge towards the right place, all as changes of speed before the next step. */
  private pull(s: Slot): void {
    const { t, vec } = this, { joints } = this.builds[s.build], { speed, spin, turn, aim } = s;
    for (let k = 0; k < COUNT; k++) {
      const S = k * 3; s.bodies[k].linvel(vec); speed[S] = vec.x; speed[S + 1] = vec.y; speed[S + 2] = vec.z;
      s.bodies[k].angvel(vec); spin[S] = vec.x; spin[S + 1] = vec.y; spin[S + 2] = vec.z;
    }
    const calm = smooth((s.time - CALM.from) / CALM.over), hold = this.stiffness;
    const awake = 1 - smooth((s.time - REST.from) / REST.over), firm = 0.6 * hold * hold * (1 - 0.7 * calm) * awake, loose = 0.04 + 0.1 * calm;
    for (let n = 0; n < JOINTS; n++) {
      const j = joints[n], C = j.child * 4, P = j.parent * 4, c3 = j.child * 3, p3 = j.parent * 3;
      this.seen(turn, P, C, 0); this.seen(aim, P, C, 4); // the child as the parent has it, now and as it should be
      qMulInv(t, 24, t, 4, t, 0); this.vector(t, 24, 28); qApply(t, 12, turn, P, t[28], t[29], t[30]);
      for (let c = 0; c < 3; c++) {
        const now = spin[c3 + c] - spin[p3 + c], by = firm * (clamp(t[12 + c] * 12, -12, 12) - now) - loose * now;
        spin[c3 + c] += by * j.share; spin[p3 + c] -= by * (1 - j.share);
      }
      // Somebody who comes to rest on a bent limb stays that way, or it would tremble for ever.
      if (awake <= 0) this.bent(s, j);
      for (let c = 0; c < 3; c++) {
        const o = n * 6 + c * 2, min = awake > 0 ? Math.min(j.reach[c * 2], s.reach[o] + EASE_IN * STEP) : Math.min(s.reach[o], Math.max(t[24 + c], j.reach[c * 2] - SETTLE));
        const max = awake > 0 ? Math.max(j.reach[c * 2 + 1], s.reach[o + 1] - EASE_IN * STEP) : Math.max(s.reach[o + 1], Math.min(t[24 + c], j.reach[c * 2 + 1] + SETTLE));
        if (min !== s.reach[o] || max !== s.reach[o + 1]) { s.reach[o] = min; s.reach[o + 1] = max; this.limit(s.joints[n], c, min, max); }
      }
    }
    // The trunk tips over the way the move does until it is down.
    const lean = 0.25 * hold * (1 - smooth(s.time / 0.7));
    if (lean > 0) for (const k of TRUNK) {
      qMulInv(t, 0, aim, k * 4, turn, k * 4); this.vector(t, 0, 4);
      for (let c = 0; c < 3; c++) spin[k * 3 + c] += lean * (clamp(t[4 + c] * 6, -8, 8) - spin[k * 3 + c]);
    }
    let px = 0, pz = 0;
    if (s.time < GUIDE.until) {
      let vx = 0, vz = 0;
      for (let k = 0; k < COUNT; k++) { const w = WEIGHT[plain(PARTS[k])]; vx += speed[k * 3] * w; vz += speed[k * 3 + 2] * w; }
      const dx = s.toX - s.at[PART.pelvis * 3], dz = s.toZ - s.at[PART.pelvis * 3 + 2], left = Math.max(0.2, GUIDE.until - s.time), far = hypot(dx, dz);
      if (far > GUIDE.near) {
        // Arrive with nothing left over.
        px = 2 * dx / left - vx; pz = 2 * dz / left - vz;
        const push = hypot(px, pz), fit = Math.min(1, GUIDE.push * STEP / Math.max(1e-6, push)); px *= fit; pz *= fit;
      }
    }
    const rest = REST.keep + (1 - REST.keep) * awake, keep = (1 - 0.14 * calm) * rest;
    for (let k = 0; k < COUNT; k++) {
      const S = k * 3, size = hypot(spin[S], spin[S + 1], spin[S + 2]), fit = (size > MOST_SPIN ? MOST_SPIN / size : 1) * keep;
      vec.x = spin[S] * fit; vec.y = spin[S + 1] * fit; vec.z = spin[S + 2] * fit; s.bodies[k].setAngvel(vec, false);
      vec.x = (speed[S] + px) * keep; vec.y = speed[S + 1] * rest; vec.z = (speed[S + 2] + pz) * keep; s.bodies[k].setLinvel(vec, false);
    }
  }

  /** t[o] = inverse(parent) × child. */
  private seen(turn: Float64Array, P: number, C: number, o: number): void {
    const { t } = this;
    t[20] = -turn[P]; t[21] = -turn[P + 1]; t[22] = -turn[P + 2]; t[23] = turn[P + 3];
    qMul(t, o, t, 20, turn, C);
  }
  /** Puts the body as the physics has it into `q` and `p`. `local` is what the move does with the bones no capsule carries. */
  pose(agent: number, q: Floats, p: Floats, local: Floats, bind: Floats, bones: readonly number[]): void {
    const s = this.slot(agent)!, { t } = this, u = this.share = s.state === 'falling' ? clamp(1 - this.ahead / STEP, 0, 1) : 1, w = smooth(s.time / EASE);
    for (const b of bones) {
      if (b === 0) continue;
      const part = CARRIES[b], parent = BONES[b].parent, name = BONES[b].name;
      if (b === BONE.pelvis) {
        this.turned(s, part, 0); for (let c = 0; c < 4; c++) q[b * 4 + c] = t[c];
        for (let c = 0; c < 3; c++) p[b * 3 + c] = s.atWas[part * 3 + c] + (s.at[part * 3 + c] - s.atWas[part * 3 + c]) * u;
        continue;
      }
      if (part >= 0 && b !== BONE.spine4 && b !== BONE.head) { this.turned(s, part, 0); for (let c = 0; c < 4; c++) q[b * 4 + c] = t[c]; }
      else {
        // Shoulder blades stay as they were, because the physics has the shoulder there, and so do hands on the ball.
        if (name.startsWith('clavicle') || s.ball && ON_BALL[b]) for (let c = 0; c < 4; c++) t[c] = s.first[b * 4 + c];
        else qBlend(t, 0, s.first, b * 4, local, b * 4, w);
        qMul(q, b * 4, q, parent * 4, t, 0);
      }
      qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let c = 0; c < 3; c++) p[b * 3 + c] += p[parent * 3 + c];
      if (b === BONE.spine4) this.spread(SPINE, PART.chest, s, q, p, bind);
      if (b === BONE.head) this.spread(NECK, PART.head, s, q, p, bind);
    }
  }
  /** How a part is turned at the moment that is shown, into t[o]. */
  private turned(s: Slot, part: number, o: number): void { qBlend(this.t, o, s.turnWas, part * 4, s.turn, part * 4, this.share); }
  /** Shares the bend between two capsules out over the bones between them, and the little that they are then apart. */
  private spread(chain: readonly number[], part: number, s: Slot, q: Floats, p: Floats, bind: Floats): void {
    const { t, share: u } = this, last = chain[chain.length - 1];
    this.turned(s, part, 0); qMulInv(t, 4, t, 0, q, last * 4); t[8] = t[9] = t[10] = 0; t[11] = 1;
    for (let k = 0; k < chain.length; k++) {
      const b = chain[k], parent = BONES[b].parent;
      if (k === chain.length - 1) for (let c = 0; c < 4; c++) q[b * 4 + c] = t[c];
      else { qBlend(t, 12, t, 8, t, 4, (k + 1) / chain.length); qMul(q, b * 4, t, 12, q, b * 4); }
      qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let c = 0; c < 3; c++) p[b * 3 + c] += p[parent * 3 + c];
    }
    for (let c = 0; c < 3; c++) t[12 + c] = s.atWas[part * 3 + c] + (s.at[part * 3 + c] - s.atWas[part * 3 + c]) * u - p[last * 3 + c];
    const gap = hypot(t[12], t[13], t[14]), fit = gap > STRETCH ? STRETCH / gap : 1;
    for (let k = 0; k < chain.length; k++) for (let c = 0; c < 3; c++) p[chain[k] * 3 + c] += t[12 + c] * fit * (k + 1) / chain.length;
  }
}
/** Furthest that back or neck is stretched to end where the physics has the next capsule, metres. */
const STRETCH = 0.04;
const ON_BALL = BONES.map((_, i) => { for (let b = i; b >= 0; b = BONES[b].parent) if (b === BONE.handL || b === BONE.handR) return true; return false; });
const TRUNK = [PART.chest, PART.pelvis];
