/**
 * Players who go to ground, as thirteen capsules a body in a physics world. Muscles pull back and legs towards the pose that the
 * move has in mind, while neck and arms do what people do who are awake, see `reflex.ts`. How a fall looks is decided here, who
 * falls and where to is not.
 */
import type * as Rapier from '@dimforge/rapier3d-compat';
import { anim } from '../config/anim';
import { clamp, hypot, qApply, qAxis, qBetween, qBlend, qMul, qMulInv, smooth, type Floats } from '../core/math';
import { COUNT, createShapes, PART, PART_BONE, PARTS, type BodyShapes, type PartName } from './bodyShape';
import { glances, heaves } from './life';
import type { PlayerPack } from './playerPack';
import { armLimbs } from './reach';
import { frameOf, holdArm, hugOf, legDown, liftHead, lowness, readyArm, straightBack, type Frame } from './reflex';
import { Settling } from './settle';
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
/**
 * Seconds after the start at which muscles begin to relax, and at which the last movements die away, and how long each takes.
 * Somebody who is down before that takes the bounce out of the landing in `lands` seconds.
 */
const CALM = { from: 0.45, over: 0.45, lands: 0.3 }, REST = { from: 0.75, over: 0.2, keep: 0.1 };
/** The ball, for falls: a sphere, metres and kilograms. */
const BALL = { radius: 0.1, mass: 0.44 };
/** Fastest that a part turns, radians a second. */
const MOST_SPIN = 18;
/** Fastest that legs go compared with the hips, m/s. */
const KICKED = 7;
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
  chest: [-50, 25, -35, 35, -28, 28], head: [-46, 60, -50, 50, -38, 38], upperArm: [-92, 92, -75, 75, -92, 92], foreArm: [-42, 102, -55, 55, -5, 5],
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
  /** The parts that swing when the joint moves, the child first. */
  limb: readonly number[];
}
/** Everything above the middle of the back. */
const UPPER = [PART.chest, PART.head, PART.upperArmL, PART.foreArmL, PART.upperArmR, PART.foreArmR];
/** What hangs on each part. */
const HANGS: Record<string, readonly string[]> = { head: ['head'], upperArm: ['upperArm', 'foreArm'], foreArm: ['foreArm'], thigh: ['thigh', 'calf', 'foot'], calf: ['calf', 'foot'], foot: ['foot'] };
const plain = (part: PartName) => part.replace(/[LR]$/, '');
const SHARE_OF = PARTS.map(part => WEIGHT[plain(part)]);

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
    const side = child.slice(plain(child).length);
    return { child: PART[child], parent: PART[parent], share: b / (a + b), frame, reach, limb: child === 'chest' ? UPPER : HANGS[plain(child)].map(part => PART[`${part}${side}` as PartName]) };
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
/** Bodies start to feel what they are about to hit this far away, metres. A foot comes down several centimetres in one step. */
const SOON = 0.1;
/** How far beyond its reach a joint may stay when the body comes to rest, radians. */
const SETTLE = 0.12;

/** How hard muscles pull each part, as a share of what would put it right at once. Necks are strong, and arms are quick but give way to others. */
const MUSCLE: Record<string, number> = { head: 0.85, upperArm: 0.5, foreArm: 0.5, chest: 0.6 }, LEGS = 0.216;
/** Fastest that muscles turn the arms, the back, and the rest, radians a second. */
const PACE = { arm: 7, back: 3, other: 12 };
/** An arm this far from where it should be, radians, has something in its way. It gives up on that by and by and is laid down on whatever it is, this fast, radians a second. */
const BLOCKED = { from: 0.8, over: 0.5, pace: 6 };
const MUSCLES = PARTS.map(part => MUSCLE[plain(part)] ?? 0), IS_ARM = PARTS.map(part => plain(part).endsWith('Arm')), PACES = PARTS.map((part, k) => (IS_ARM[k] ? PACE.arm : k === PART.chest ? PACE.back : PACE.other));
/** Fastest that an arm is seen to turn, radians a second. A hand that lands under the weight of the body is knocked aside faster than any muscle would do it. */
const ARM_SEEN = 13;
/** How far on the way to the turf that begins, 0–1. */
const DOWN = 0.95;
/** Seconds in which a hand that was torn off goes back to what the other arm does. */
const LETS_GO = 0.25;
/** Seconds in which the ball comes in to the chest. */
const HUG_IN = 0.2;

interface Build { bind: Float64Array; joints: Joint[]; weight: number; frame: Frame }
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
  /** Where every part has its weight, in the world, and where its joint is, as the part has it: 13 × 3 and 12 × 3. */
  heart: Float64Array; pivot: Float64Array;
  /** How the arms are drawn, by part. */
  drawn: Float64Array;
  /** Local rotations at the start, for bones that no capsule carries. */
  first: Float64Array;
  /** Both arms at the start and as they hug the ball, as the chest sees them. */
  arms: Float64Array; hug: Float64Array;
  /** Bit 1 for the left and 2 for the right arm: those that hug the ball, and those that go on as the move has them. */
  hugs: number; keeps: number;
  /** Whether a move over the fall has the arms. */
  acts: boolean;
  /** What each hand hangs on to: another player, −1 for nobody, which part of them, and where on it, as the part has it. How firmly, 0–1. */
  holds: Int16Array; part: Uint8Array; spot: Float64Array; grasp: Float64Array;
  /** Both arms as they hang on, as the chest sees them. */
  held: Float64Array;
  /** How far the player is on the way to the turf, 0–1. It does not go back. */
  low: number;
  /** Seconds since the player went down, for breath and glances, and what those do now: metres up and radians round. */
  life: number; heaves: number; glances: number;
  /** How fast each leg that was left in the air comes down once the body lies still, radians a second, −1 when it lies. */
  lowers: Float64Array;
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

/** Steps of a fall that nobody sees. They reach from the first touch to lying on the turf. */
const WARM = 90;

/** `falls` turns the physics on. The file is large, so ask for it when there is time. */
export async function loadFalls(pack: PlayerPack): Promise<Falls> {
  const physics = await import('@dimforge/rapier3d-compat');
  await physics.init();
  const falls = new Falls(physics, pack);
  try { falls.warm(); } catch { falls.reset(); /* the first fall then takes longer, and that is all */ }
  return falls;
}

export class Falls {
  world!: Rapier.World;
  /** How hard bodies hold the pose of the fall: 0 limp, 1 rigid. */
  stiffness = anim.fallStiffness;
  private readonly slots: Slot[];
  private readonly posts: Post[] = [];
  private readonly shapes: BodyShapes;
  private readonly builds: Build[];
  private readonly settling: Settling;
  /** How far the physics is ahead of what is shown, seconds. */
  private ahead = 0;
  /** Seconds since the last update. */
  private frame = STEP;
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
      return { bind, joints: jointsOf(bind), weight: volume * DENSITY, frame: frameOf(bind) };
    });
    this.settling = new Settling(this.shapes, this.builds.map(b => b.joints), MAX_FALLS);
    this.slots = Array.from({ length: MAX_FALLS }, () => ({
      agent: -1, state: 'free', bodies: [], joints: [], ball: null, clasp: null, reach: new Float64Array(JOINTS * 6), lowers: new Float64Array(2), build: 0, time: 0, still: 0, toX: 0, toZ: 0, at: new Float64Array(COUNT * 3), turn: new Float64Array(COUNT * 4), atWas: new Float64Array(COUNT * 3),
      turnWas: new Float64Array(COUNT * 4), speed: new Float64Array(COUNT * 3), spin: new Float64Array(COUNT * 3), aim: new Float64Array(COUNT * 4), heart: new Float64Array(COUNT * 3), pivot: new Float64Array(JOINTS * 3), drawn: new Float64Array(COUNT * 4), first: new Float64Array(N * 4), arms: new Float64Array(16), hug: new Float64Array(16), hugs: 0, keeps: 0, acts: false, holds: new Int16Array(2).fill(-1), part: new Uint8Array(2), spot: new Float64Array(6), grasp: new Float64Array(2), held: new Float64Array(16), low: 0, life: 0, heaves: 0, glances: 0,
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

  /**
   * Lets two people whom nobody sees fall over each other and against a third. The phone translates the physics when it is first
   * used, which takes a tenth of a second and more. That belongs to loading, not to the first tackle.
   */
  warm(): void {
    const { bind } = this.builds[0], q = new Float64Array(N * 4), p = new Float64Array(N * 3), at = [0, 0, 0];
    for (let b = 0; b < N; b++) q[b * 4 + 3] = 1;
    for (const agent of [0, 1]) {
      for (let b = 0; b < N; b++) { p[b * 3] = bind[b * 3] + agent * 0.25; p[b * 3 + 1] = bind[b * 3 + 1] + 0.02; p[b * 3 + 2] = bind[b * 3 + 2]; }
      // Neither of them moved before.
      const turns = new Float64Array((agent + 1) * N * 4), joints = new Float64Array((agent + 1) * N * 3); turns.set(q, agent * N * 4); joints.set(p, agent * N * 3);
      this.reserve(agent); this.begin(agent, 0, q, p, turns, joints, STEP, agent ? -4 : 4, 0, 0, 0); this.aim(agent, q, true);
    }
    for (let c = 0; c < 3; c++) at[c] = (this.slots[0].at[PART.foreArmL * 3 + c] + this.slots[0].at[PART.foreArmR * 3 + c]) / 2;
    this.hold(0, 2, at); this.cling(1, 0, 0, PART.chest);
    for (let k = 0; k < WARM; k++) { this.stand(2, 0.9, 0, STEP); this.update(STEP); }
    this.reset();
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
      const b = PART_BONE[k], share = SHARE_OF[k];
      for (let c = 0; c < 3; c++) { s.at[k * 3 + c] = p[b * 3 + c]; s.speed[k * 3 + c] = (p[b * 3 + c] - joints[(from + b) * 3 + c]) / dt; }
      for (let c = 0; c < 4; c++) s.turn[k * 4 + c] = s.aim[k * 4 + c] = q[b * 4 + c];
      qMulInv(t, 0, q, b * 4, turns, (from + b) * 4); this.vector(t, 0, 4);
      const spin = hypot(t[4], t[5], t[6]) / dt, fit = (spin > MOST_SPIN ? MOST_SPIN / spin : 1) / dt;
      for (let c = 0; c < 3; c++) s.spin[k * 3 + c] = t[4 + c] * fit;
      mx += s.speed[k * 3] * share; mz += s.speed[k * 3 + 2] * share;
    }
    s.atWas.set(s.at); s.turnWas.set(s.turn); s.drawn.set(s.turn); s.holds.fill(-1); s.grasp.fill(0); s.lowers.fill(0); s.acts = false; s.hugs = s.keeps = s.low = s.life = s.heaves = s.glances = 0;
    ARMS.forEach(([upper, fore], side) => { this.seen(s.turn, PART.chest * 4, upper * 4, 0); this.seen(s.turn, PART.chest * 4, fore * 4, 4); s.arms.set(t.subarray(0, 8), side * 8); });
    for (let k = 0; k < COUNT; k++) {
      const e = k * 6, x = ends[e + 3] - ends[e], y = ends[e + 4] - ends[e + 1], z = ends[e + 5] - ends[e + 2], long = Math.max(0.01, hypot(x, y, z)), S = k * 3, Q = k * 4;
      // The body as a whole goes as fast as the game says, and no part of it much faster.
      const wide = clamp(s.speed[S] - mx, -4, 4), high = clamp(s.speed[S + 1], -4, 3), deep = clamp(s.speed[S + 2] - mz, -4, 4);
      const body = world.createRigidBody(physics.RigidBodyDesc.dynamic().setTranslation(s.at[S], s.at[S + 1], s.at[S + 2]).setRotation({ x: s.turn[Q], y: s.turn[Q + 1], z: s.turn[Q + 2], w: s.turn[Q + 3] })
        .setSoftCcdPrediction(k >= PART.thighL ? SOON : 0)
        .setLinvel(wide + vx, high, deep + vz).setAngvel({ x: s.spin[S], y: s.spin[S + 1], z: s.spin[S + 2] }).setCanSleep(false));
      qBetween(t, 0, 0, 1, 0, x / long, y / long, z / long);
      world.createCollider(physics.ColliderDesc.capsule(long / 2, radius[k]).setTranslation((ends[e] + ends[e + 3]) / 2, (ends[e + 1] + ends[e + 4]) / 2, (ends[e + 2] + ends[e + 5]) / 2)
        .setRotation({ x: t[0], y: t[1], z: t[2], w: t[3] }).setMass(weight * SHARE_OF[k]).setFriction(GRIP).setRestitution(0).setCollisionGroups(groupsOf(place, k)), body);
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
      const own = seen(j.child), joint = world.createImpulseJoint(physics.JointData.spherical(seen(j.parent), own), s.bodies[j.parent], s.bodies[j.child], true);
      s.pivot[n * 3] = own.x; s.pivot[n * 3 + 1] = own.y; s.pivot[n * 3 + 2] = own.z;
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
    if (hands < 1 && s.ball) { world.removeCollider(s.ball, true); s.ball = null; s.hugs = s.keeps = 0; }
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
    // The ball comes in to the chest.
    const wrists = new Float64Array(6);
    arms.forEach((_, n) => { this.wrist(s, n, 0); wrists.set(t.subarray(0, 3), n * 3); });
    hugOf(this.builds[s.build].frame, this.chestOf(s), wrists, at, hands, h as 0 | 1, s.hug);
    s.hugs = hands > 1 ? 3 : h ? 1 : 2; s.keeps = 3 - s.hugs;
    if (hands > 1) { s.clasp = world.createImpulseJoint(physics.JointData.spherical(seen[0], seen[1]), s.bodies[arms[0]], s.bodies[arms[1]], true); }
  }
  /** Tells that a hand has hold of a part of somebody else who falls as well. It keeps that until it is torn off or one of them gets up. */
  cling(agent: number, hand: 0 | 1, other: number, part: number): void {
    const s = this.slot(agent), o = this.slot(other), { t } = this;
    if (s?.state !== 'falling' || o?.state !== 'falling') return;
    this.wrist(s, hand, 0); this.inverse(o.turn, part * 4, 4);
    qApply(s.spot, hand * 3, t, 4, t[0] - o.at[part * 3], t[1] - o.at[part * 3 + 1], t[2] - o.at[part * 3 + 2]);
    s.holds[hand] = other; s.part[hand] = part; s.grasp[hand] = 1;
  }
  /** Where a wrist is, into t[o]. */
  private wrist(s: Slot, hand: number, o: number): void {
    const { t } = this, k = ARMS[hand][1], { ends } = this.shapes[s.build];
    qApply(t, o, s.turn, k * 4, ends[k * 6 + 3], ends[k * 6 + 4], ends[k * 6 + 5]); for (let c = 0; c < 3; c++) t[o + c] += s.at[k * 3 + c];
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

  /** The pose that a falling player should hold, world rotations of all bones. `acts` when they do something with their arms, which then follow it. */
  aim(agent: number, q: Floats, acts: boolean): void {
    const s = this.slot(agent);
    if (s) s.acts = acts;
    if (s?.state === 'falling') for (let k = 0; k < COUNT; k++) for (let c = 0; c < 4; c++) s.aim[k * 4 + c] = q[PART_BONE[k] * 4 + c];
  }

  /** Moves everybody on by `dt`. */
  update(dt: number): void {
    this.tidy(); this.frame = dt;
    for (const s of this.slots) if (s.state === 'resting' || s.state === 'falling' && s.low > DOWN) this.live(s, dt);
    if (!this.busy) return;
    this.ahead -= dt;
    while (this.ahead < -1e-9) { this.tick(); this.ahead += STEP; }
  }

  /** Somebody who is down gets their breath back and looks about. */
  private live(s: Slot, dt: number): void {
    s.life += dt; s.heaves = heaves(s.life); s.glances = glances(s.agent, s.life);
    if (s.state !== 'resting' || !this.settling.lower(s, s.lowers, this.slots, dt)) return;
    const { vec, quat } = this;
    for (const leg of LEGS_OF) for (const k of leg) {
      vec.x = s.at[k * 3]; vec.y = s.at[k * 3 + 1]; vec.z = s.at[k * 3 + 2]; s.bodies[k].setTranslation(vec, false);
      quat.x = s.turn[k * 4]; quat.y = s.turn[k * 4 + 1]; quat.z = s.turn[k * 4 + 2]; quat.w = s.turn[k * 4 + 3]; s.bodies[k].setRotation(quat, false);
    }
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

  private readonly chest = new Float64Array(7);
  private readonly drift = new Float64Array(3);
  private chestOf({ at, turn }: Slot): Float64Array {
    const { chest } = this;
    for (let c = 0; c < 3; c++) chest[c] = at[PART.chest * 3 + c];
    for (let c = 0; c < 4; c++) chest[3 + c] = turn[PART.chest * 4 + c];
    return chest;
  }
  /** What neck and arms want, whichever way the body lies. */
  private react(s: Slot): void {
    const { t } = this, C = PART.chest * 4, { frame } = this.builds[s.build], chest = this.chestOf(s);
    s.low = Math.max(s.low, lowness(s.at[PART.chest * 3 + 1]));
    // Somebody on their front straightens the back as soon as they are down.
    const flat = straightBack(s.turn, PART.pelvis * 4, t, 0) * s.low;
    this.seen(s.aim, PART.pelvis * 4, C, 4); qBlend(t, 0, t, 4, t, 0, flat); qMul(s.aim, C, s.aim, PART.pelvis * 4, t, 0);
    liftHead(s.turn, C, t, 0); qMul(s.aim, PART.head * 4, s.aim, C, t, 0);
    for (const [thigh, calf, foot] of LEGS_OF) {
      this.seen(s.aim, PART.pelvis * 4, thigh * 4, 8); this.seen(s.aim, thigh * 4, calf * 4, 12); this.seen(s.aim, calf * 4, foot * 4, 16);
      legDown(t, 8, s.turn, PART.pelvis * 4, t, 8); legDown(t, 12, s.turn, thigh * 4, t, 12);
      qMul(s.aim, thigh * 4, s.aim, PART.pelvis * 4, t, 8); qMul(s.aim, calf * 4, s.aim, thigh * 4, t, 12); qMul(s.aim, foot * 4, s.aim, calf * 4, t, 16);
    }
    for (let side = 0; side < 2; side++) {
      if (s.acts || s.keeps & 1 << side) continue;
      const [upper, fore] = ARMS[side], hugs = s.hugs & 1 << side, w = hugs ? smooth(s.time / HUG_IN) : s.low;
      if (!hugs) readyArm(frame, chest, side as 0 | 1, t, 0);
      for (let k = 0; k < 8; k += 4) {
        if (hugs) qBlend(t, k, s.arms, side * 8 + k, s.hug, side * 8 + k, w); else qBlend(t, k, s.arms, side * 8 + k, t, k, w);
      }
      if (s.grasp[side] > 0) this.hangOn(s, side as 0 | 1, chest);
      qMul(s.aim, upper * 4, s.aim, C, t, 0); qMul(s.aim, fore * 4, s.aim, C, t, 4);
    }
  }

  /** Turns the arm in t[0..7] into one that keeps its hand where it has hold of somebody. */
  private hangOn(s: Slot, side: 0 | 1, chest: Float64Array): void {
    const { t } = this, o = this.slot(s.holds[side]), k = s.part[side], u = ARMS[side][0], e = u * 6, { ends } = this.shapes[s.build];
    if (o) {
      qApply(t, 8, o.turn, k * 4, s.spot[side * 3], s.spot[side * 3 + 1], s.spot[side * 3 + 2]); for (let c = 0; c < 3; c++) this.there[c] = t[8 + c] + o.at[k * 3 + c];
      qApply(this.elbow, 0, s.turn, u * 4, ends[e + 3] - ends[e], ends[e + 4] - ends[e + 1], ends[e + 5] - ends[e + 2]);
    }
    const reaches = o !== null && s.holds[side] >= 0 && holdArm(this.builds[s.build].frame, chest, side, this.there, this.elbow, s.held, side * 8);
    if (!reaches) { s.holds[side] = -1; s.grasp[side] = Math.max(0, s.grasp[side] - STEP / LETS_GO); }
    const w = smooth(s.grasp[side]);
    for (let c = 0; c < 8; c += 4) qBlend(t, c, t, c, s.held, side * 8 + c, w);
  }
  private readonly there = new Float64Array(3);
  private readonly elbow = new Float64Array(3);

  /** Muscles, joint limits and a nudge towards the right place, all as changes of speed before the next step. */
  private pull(s: Slot): void {
    const { t, vec, drift } = this, { joints } = this.builds[s.build], { ends } = this.shapes[s.build], { speed, spin, turn, aim, heart } = s;
    for (let k = 0; k < COUNT; k++) {
      const e = k * 6; qApply(heart, k * 3, turn, k * 4, (ends[e] + ends[e + 3]) / 2, (ends[e + 1] + ends[e + 4]) / 2, (ends[e + 2] + ends[e + 5]) / 2);
      for (let c = 0; c < 3; c++) heart[k * 3 + c] += s.at[k * 3 + c];
      const S = k * 3; s.bodies[k].linvel(vec); speed[S] = vec.x; speed[S + 1] = vec.y; speed[S + 2] = vec.z;
      s.bodies[k].angvel(vec); spin[S] = vec.x; spin[S + 1] = vec.y; spin[S + 2] = vec.z;
    }
    const tires = smooth((s.time - CALM.from) / CALM.over), calm = Math.max(tires, smooth(s.life / CALM.lands)), hold = this.stiffness;
    const awake = 1 - smooth((s.time - REST.from) / REST.over), loose = 0.04 + 0.1 * calm, strength = Math.min(1, (hold / anim.fallStiffness) ** 2);
    this.react(s); this.drift.fill(0);
    let free = 1;
    for (let n = 0; n < JOINTS; n++) {
      const j = joints[n], C = j.child * 4, P = j.parent * 4, c3 = j.child * 3, p3 = j.parent * 3;
      this.seen(turn, P, C, 0); this.seen(aim, P, C, 4); // the child as the parent has it, now and as it should be
      qMulInv(t, 24, t, 4, t, 0); this.vector(t, 24, 28); qApply(t, 12, turn, P, t[28], t[29], t[30]);
      const muscle = MUSCLES[j.child], firm = strength * (muscle || LEGS * (1 - 0.7 * tires) * awake), pace = PACES[j.child];
      // The upper arm comes just before its forearm, which goes by it. Nobody gives up the ball.
      const side = ARMS[0][0] === j.child ? 0 : ARMS[1][0] === j.child ? 1 : -1;
      if (side >= 0) free = s.acts || (s.hugs | s.keeps) & 1 << side ? 1 : 1 - smooth((hypot(t[28], t[29], t[30]) - BLOCKED.from) / BLOCKED.over); else if (!IS_ARM[j.child]) free = 1;
      if (free < 1 && IS_ARM[j.child]) {
        const e = j.child * 6; qApply(t, 36, turn, C, ends[e + 3] - ends[e], ends[e + 4] - ends[e + 1], ends[e + 5] - ends[e + 2]);
        const long = Math.max(0.01, hypot(t[36], t[37], t[38])), down = BLOCKED.pace / 12 / long;
        t[12] = t[12] * free + t[38] * down * (1 - free); t[13] *= free; t[14] = t[14] * free - t[36] * down * (1 - free);
      }
      const size = hypot(t[12], t[13], t[14]) * 12, fit = size > pace ? 12 * pace / size : 12;
      for (let c = 0; c < 3; c++) {
        const now = spin[c3 + c] - spin[p3 + c], by = firm * (t[12 + c] * fit - now) - loose * now;
        spin[p3 + c] -= by * (1 - j.share); t[32 + c] = by * j.share;
      }
      this.swing(j.limb, n, s);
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
      for (let k = 0; k < COUNT; k++) { const w = SHARE_OF[k]; vx += speed[k * 3] * w; vz += speed[k * 3 + 2] * w; }
      const dx = s.toX - s.at[PART.pelvis * 3], dz = s.toZ - s.at[PART.pelvis * 3 + 2], left = Math.max(0.2, GUIDE.until - s.time), far = hypot(dx, dz);
      if (far > GUIDE.near) {
        // Arrive with nothing left over.
        px = 2 * dx / left - vx; pz = 2 * dz / left - vz;
        const push = hypot(px, pz), fit = Math.min(1, GUIDE.push * STEP / Math.max(1e-6, push)); px *= fit; pz *= fit;
      }
    }
    // Somebody who walks through their legs does not send those flying.
    const hips = PART.pelvis * 3;
    for (let k = PART.thighL; k < COUNT; k++) {
      const S = k * 3, x = speed[S] - speed[hips], y = speed[S + 1] - speed[hips + 1], z = speed[S + 2] - speed[hips + 2], over = Math.min(1, KICKED / Math.max(1e-6, hypot(x, y, z)));
      speed[S] = speed[hips] + x * over; speed[S + 1] = speed[hips + 1] + y * over; speed[S + 2] = speed[hips + 2] + z * over;
    }
    const rest = REST.keep + (1 - REST.keep) * awake, keep = (1 - 0.14 * calm) * rest;
    for (let k = 0; k < COUNT; k++) {
      const S = k * 3, size = hypot(spin[S], spin[S + 1], spin[S + 2]), fit = (size > MOST_SPIN ? MOST_SPIN / size : 1) * keep;
      vec.x = spin[S] * fit; vec.y = spin[S + 1] * fit; vec.z = spin[S + 2] * fit; s.bodies[k].setAngvel(vec, false);
      vec.x = (speed[S] + drift[0] + px) * keep; vec.y = (speed[S + 1] + drift[1]) * rest; vec.z = (speed[S + 2] + drift[2] + pz) * keep; s.bodies[k].setLinvel(vec, false);
    }
  }

  /**
   * Turns a limb about its joint by the change of spin in t[32..34], weight and all. A part that only spins about its own middle
   * would be turned back at once by the weight that swings on. Nobody moves themselves as a whole that way, so what the limb
   * gains in one direction is noted in `drift` for the body to lose.
   */
  private swing(limb: readonly number[], joint: number, { at, turn, heart, pivot, speed, spin }: Slot): void {
    const { t, drift } = this, child = limb[0], x = t[32], y = t[33], z = t[34];
    qApply(t, 36, turn, child * 4, pivot[joint * 3], pivot[joint * 3 + 1], pivot[joint * 3 + 2]);
    for (let c = 0; c < 3; c++) t[36 + c] += at[child * 3 + c];
    for (let n = 0; n < limb.length; n++) {
      const S = limb[n] * 3, dx = heart[S] - t[36], dy = heart[S + 1] - t[37], dz = heart[S + 2] - t[38];
      spin[S] += x; spin[S + 1] += y; spin[S + 2] += z;
      const vx = y * dz - z * dy, vy = z * dx - x * dz, vz = x * dy - y * dx, w = SHARE_OF[limb[n]];
      speed[S] += vx; speed[S + 1] += vy; speed[S + 2] += vz; drift[0] -= vx * w; drift[1] -= vy * w; drift[2] -= vz * w;
    }
  }

  /** t[o] = inverse(parent) × child. */
  private seen(turn: Float64Array, P: number, C: number, o: number): void { this.inverse(turn, P, 20); qMul(this.t, o, this.t, 20, turn, C); }
  private inverse(turn: Float64Array, Q: number, o: number): void { const { t } = this; t[o] = -turn[Q]; t[o + 1] = -turn[Q + 1]; t[o + 2] = -turn[Q + 2]; t[o + 3] = turn[Q + 3]; }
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
  private turned(s: Slot, part: number, o: number): void {
    const { t } = this, { drawn } = s, k = part * 4;
    qBlend(t, o, s.turnWas, k, s.turn, k, this.share);
    if (!IS_ARM[part]) return;
    const far = 2 * Math.acos(Math.min(1, Math.abs(t[o] * drawn[k] + t[o + 1] * drawn[k + 1] + t[o + 2] * drawn[k + 2] + t[o + 3] * drawn[k + 3]))), most = ARM_SEEN * this.frame;
    if (far > most) qBlend(t, o, drawn, k, t, o, most / far);
    for (let c = 0; c < 4; c++) drawn[k + c] = t[o + c];
  }
  /** Shares the bend between two capsules out over the bones between them, and the little that they are then apart. */
  private spread(chain: readonly number[], part: number, s: Slot, q: Floats, p: Floats, bind: Floats): void {
    const { t, share: u } = this, last = chain[chain.length - 1];
    this.turned(s, part, 0);
    // Round its own length, so that the skull stays as far from the turf as it was.
    if (part === PART.head) { qAxis(t, 4, 0, 1, 0, s.glances); qMul(t, 0, t, 0, t, 4); }
    qMulInv(t, 4, t, 0, q, last * 4); t[8] = t[9] = t[10] = 0; t[11] = 1;
    for (let k = 0; k < chain.length; k++) {
      const b = chain[k], parent = BONES[b].parent;
      if (k === chain.length - 1) for (let c = 0; c < 4; c++) q[b * 4 + c] = t[c];
      else { qBlend(t, 12, t, 8, t, 4, (k + 1) / chain.length); qMul(q, b * 4, t, 12, q, b * 4); }
      qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let c = 0; c < 3; c++) p[b * 3 + c] += p[parent * 3 + c];
    }
    for (let c = 0; c < 3; c++) t[12 + c] = s.atWas[part * 3 + c] + (s.at[part * 3 + c] - s.atWas[part * 3 + c]) * u - p[last * 3 + c];
    t[13] += s.heaves;
    const gap = hypot(t[12], t[13], t[14]), fit = gap > STRETCH ? STRETCH / gap : 1;
    for (let k = 0; k < chain.length; k++) for (let c = 0; c < 3; c++) p[chain[k] * 3 + c] += t[12 + c] * fit * (k + 1) / chain.length;
  }
}
/** Furthest that back or neck is stretched to end where the physics has the next capsule, metres. */
const STRETCH = 0.04;
const ON_BALL = BONES.map((_, i) => { for (let b = i; b >= 0; b = BONES[b].parent) if (b === BONE.handL || b === BONE.handR) return true; return false; });
const TRUNK = [PART.chest, PART.pelvis];
const ARMS = [[PART.upperArmL, PART.foreArmL], [PART.upperArmR, PART.foreArmR]] as const, LEGS_OF = [[PART.thighL, PART.calfL, PART.footL], [PART.thighR, PART.calfR, PART.footR]] as const;
