import { anim, blend } from '../config/anim';
import { ballInKick, type KickKind } from '../core/kickPath';
import { clamp, halfTwist, hypot, qApply, qAxis, qBlend, qMul, smooth, wrapAngle } from '../core/math';
import { createRng } from '../core/rng';
import { timing } from '../config/timing';
import type { HitId } from '../core/hits';
import type { Grips } from '../core/holds';
import { Actions } from './actions';
import { createShapes, type BodyShapes } from './bodyShape';
import { Carrying, type Carry } from './carry';
import { sampleClip, type Clip, type ClipSet } from './clips';
import type { Falls } from './falls';
import { layHand, PALM_SIZE } from './palms';
import { FootLock, type FootWish } from './footlock';
import { fadeSeconds, Inertia } from './inertia';
import { glances, heaves } from './life';
import { gaitFor, newGait, type Gait } from './locomotion';
import { Overlays } from './overlays';
import { Look } from './look';
import { Rise } from './rise';
import { MOVE_IDS, sampleMove, type Move, type MoveId, type MoveSet } from './moves';
import { isPaired, LEG_GIVES, Pairs, placeOf } from './pairs';
import type { PlayerPack } from './playerPack';
import { armLimbs, bendLimb, LEG_LIMBS, rejoin, type Limb } from './reach';
import { BONE, BONES, LEVEL_BONES } from './skeleton';

export type { Carry } from './carry';

/** What the game tells the animator about one player each frame. */
export interface AgentState {
  x: number; z: number;
  /** Radians. 0 faces -Z, positive turns to the right. */
  heading: number;
  /** Metres per second. */
  speed: number;
  /** Radians per second, positive to the right. */
  turnRate: number;
  /** Metres per second squared, negative when braking. */
  accel: number;
  /** Detail: 0 near, 1 middle, 2 far. */
  level: 0 | 1 | 2;
  build: number;
  /** Direction of travel against the way they face, radians to the right. 0 is forwards. */
  drift: number;
  /** 0 upright to 1 low, for the approach to a tackle. */
  crouch: number;
  /** 0 fresh to 1 spent. Changes only how they carry themselves. */
  tired: number;
}

export const newAgent = (from: Partial<AgentState> = {}): AgentState =>
  ({ x: 0, z: 0, heading: 0, speed: 0, turnRate: 0, accel: 0, level: 0, build: 3, drift: 0, crouch: 0, tired: 0, ...from });

/** Longest single step, seconds. Longer frames are split. */
export const MAX_STEP = 1 / 15;
/** Most time simulated for one frame, seconds, however long it took. */
const MAX_FRAME = 0.25;
/** A bone set stays in use this long after a player drops to a lower level, while the two meshes cross-fade. */
const LEVEL_HOLD = 0.6;
/** A change of speed this sudden, m/s², is a new movement rather than an acceleration. */
const SUDDEN = 33;

/** Ball of the foot to the tip of the boot, metres. */
const TOE_LENGTH = 0.07;
/** Furthest a heel lifts beyond the animation to keep the toes planted, radians. */
const MAX_PEEL = 0.7;
/** Fastest a heel lifts or settles that way, radians per second. */
const PEEL_SPEED = 9;
/** Two players whose hips are less than this far ahead of each other stand side by side, metres. */
const ABREAST = 0.45;
/** Each arm from the chest down to the hand. */
const ARM_BONES = (['L', 'R'] as const).map(s => [BONE[`clavicle${s}`], BONE[`upperArm${s}`], BONE[`foreArm${s}`], BONE[`hand${s}`]]);
/** In a tackle a joint takes longer to change over from this turn on, radians: it starts at a sprint and hardly has time. */
const HARD_TURN = 0.85;
/** A move over a fall has an arm for as long as it keeps wrist and elbow this high, metres, and gives it back within so much further down. */
const OVER_TURF = { wrist: 0.12, elbow: 0.06, within: 0.25 };
/** Fastest that such a move swings an arm, and that falling and getting up do, and reaching for a ball does, radians a second. */
const SWINGS = 22, THROWN = 28, REACHES = 40;
/** An elbow swings round the line from shoulder to hand no faster than this, radians a second. */
const ELBOWS = 40;
/** In a scrum there is no room for a foot that had to go round somebody to land where that took it. */
const CLOSE = /^scrum/;
/** Nor does a foot stand in a tackle while somebody pushes it this far from where the tackle has it, metres. */
const LOOSE = 0.08;
/** Fastest that toes bend up on the turf, and let go again, radians per second. */
const TOE_SPEED = { bend: 14, release: 3 };

const N = BONES.length, REFERENCE_BUILD = 3, RAD = Math.PI / 180;
const KIT = ['hemFront', 'hemBack', 'hemL', 'hemR', 'shortsFrontL', 'shortsBackL', 'shortsFrontR', 'shortsBackR'].map(n => BONE[n]);
/** Twist bone, the bone whose spin it shares, the far end of that limb, and whether it adds half the spin or takes half away. */
const TWISTS: [twist: number, from: number, end: number, sign: 1 | -1][] = ['L', 'R'].flatMap(s => [
  [BONE[`thighTwist${s}`], BONE[`thigh${s}`], BONE[`calf${s}`], -1],
  [BONE[`upperArmTwist${s}`], BONE[`upperArm${s}`], BONE[`foreArm${s}`], -1],
  [BONE[`foreArmTwist${s}`], BONE[`hand${s}`], BONE[`hand${s}`], 1],
] as [number, number, number, 1 | -1][]);
/** Fastest that half a twist changes, radians a second. */
const TWIST_SPEED = 20;
const LEGS = ['L', 'R'].map(s => ({ thigh: BONE[`thigh${s}`], calf: BONE[`calf${s}`], foot: BONE[`foot${s}`], toe: BONE[`toe${s}`] }));

const SIDES: readonly (0 | 1)[] = [0, 1];
const LEG_BONES = LEGS.flatMap(l => [l.thigh, l.calf]);

const isExtra = (i: number) => KIT.includes(i) || BONES[i].name.includes('Twist') || i === BONE.ballSocket;
/** Bones to work out at each level, parents included. Extras follow the limbs once the feet are placed. */
const SETS = LEVEL_BONES.map(list => {
  const all = new Set<number>();
  for (let i of list) for (; i >= 0; i = BONES[i].parent) all.add(i);
  const bones = [...all].sort((a, b) => a - b);
  return { bones, body: bones.filter(i => !isExtra(i)), clip: bones.filter(i => !isExtra(i) && i > 0), extra: bones.filter(isExtra) };
});

/** Bones that an upper-body move takes over. */
const below = (tops: number[]) => BONES.map((_, i) => { for (let b = i; b >= 0; b = BONES[b].parent) if (tops.includes(b)) return true; return false; });
const ARMS = below([BONE.clavicleL, BONE.clavicleR]), TRUNK = below([BONE.spine1]).map((upper, i) => upper && !ARMS[i]);
const HAND_BONES = ['L', 'R'].map(s => BONES.map((_, i) => i).filter(i => { for (let b = i; b >= 0; b = BONES[b].parent) if (b === BONE[`hand${s}`]) return i !== BONE.ballSocket; return false; }));

/** Ways of moving, each a turn to the right from the last: forwards, right, back, left. */
const WAYS = 4, QUARTER = Math.PI / 2;
/** How far past the half-way angle someone must travel before their feet change to the next way, radians. */
const WAY_HOLD = 0.14;
/** Share of a hip turn that the chest does not follow. */
const CHEST_STAYS = 0.85;
/** How far a full crouch lowers the hips, metres, and shortens the stride. */
const CROUCH = { hips: 0.17, stride: 0.2, back: 30 * RAD, neck: 22 * RAD };
/** How far the back bends for each metre that a breath lifts the chest of somebody who is down, radians, and seconds into a hit by which both are down. */
const BREATHES = { bends: 2.6, downBy: 0.85 };
const TIRED = { back: 7 * RAD, neck: 12 * RAD, breath: 1.6 * RAD };
const KICKS: Readonly<Record<string, number>> = Object.fromEntries(MOVE_IDS.kicking.map((id, k) => [id, k]));
/** Seconds before and after contact in which a kicking boot is steered, and round the drop in which the hands are. */
const STEER = { before: 0.1, after: 0.16, drop: 0.1, letGo: 0.06 };
/** Hips above this, metres, belong to somebody on their feet. */
const UPRIGHT = 0.6;
/** Share of a move after which someone who gets up goes to their place, and the least time they take for it, seconds. */
const STRAY = { from: 0.4, least: 0.6 };
const BACK = [BONE.spine1, BONE.spine2, BONE.spine3, BONE.spine4, BONE.neck1];
/** Where in the moves that bind on, seconds, both feet are down and nobody has let go yet. */
const KEEPS_FROM = 1.2;
/** Seconds that crouching, tiring and turning the hips take. */
const SETTLE = 0.12;

interface Body {
  legs: number;
  arms: [Limb, Limb];
  /** Joint positions in the bind pose. */
  bind: Float64Array;
  /** Resting height of the ball of the foot. */
  ground: number;
  thigh: number; calf: number;
}

function measure(pack: PlayerPack, build: number): Body {
  const bind = new Float64Array(N * 3);
  BONES.forEach((b, i) => {
    for (let c = 0; c < 3; c++) bind[i * 3 + c] = pack.bindLocal[(build * N + i) * 3 + c] + (b.parent < 0 ? 0 : bind[b.parent * 3 + c]);
  });
  const gap = (a: number, b: number) => Math.hypot(...[0, 1, 2].map(c => bind[a * 3 + c] - bind[b * 3 + c]));
  const { thigh, calf, foot, toe } = LEGS[0];
  return { bind, legs: 1, arms: armLimbs(bind), ground: bind[toe * 3 + 1], thigh: gap(thigh, calf), calf: gap(calf, foot) };
}

export class Animator {
  /** Count × 71 × 12: world × inverse bind, as row-major 3×4. */
  /** Every build as capsules. */
  readonly shapes: BodyShapes;
  readonly pose: Float32Array;
  /** Two per player, left then right: 1 while that foot is held on the turf. */
  readonly planted: Uint8Array;

  private readonly bodies: Body[];
  private readonly joints: Float32Array;
  private readonly feet: FootLock;
  private readonly inertia: Inertia;
  private readonly actions: Actions;
  private readonly watch: Look;
  private readonly carrying: Carrying;
  private readonly rise: Rise;
  private readonly pairs: Pairs;
  /** Standing to fastest, for each way of moving. The first is swapped for how the player stands. */
  private readonly ways: Clip[][];

  // Per player.
  private readonly way: Uint8Array;
  private readonly stance: Uint8Array; // which idle
  private readonly manner: Float32Array; // hips turned, crouch, tired: as shown
  private readonly hands: Float64Array; // for each hand: x, y, z, weight
  private readonly toBall: Float64Array; // the same for a ball both hands go to
  private readonly turns: Float32Array;
  private readonly phases: Float64Array;
  private readonly idle: Float64Array;
  private readonly life: Float64Array; // seconds since they went down, without physics
  private readonly rhythm: Float32Array;
  private readonly carriage: Float32Array; // elbow left, elbow right, shoulders, back
  private readonly tilt: Float32Array; // sideways, forwards
  private readonly drop: Float32Array;
  private readonly heel: Float32Array;
  private readonly toes: Float32Array;
  private readonly cloth: Float32Array; // angle and speed for each kit bone
  private readonly palms: Float32Array; // what the turf did to each hand, see `layHand`
  private readonly twisted: Float32Array; // half the spin of each limb that has a twist bone, and what its bone shows of it
  private readonly detail: Uint8Array;
  private readonly builds: Uint8Array;
  /** Where each player is drawn: x, z, heading. */
  private readonly drawn: Float64Array;
  private readonly turn: Uint8Array; // 1 for players who are being worked on in this frame, 2 for those who are done
  private readonly late = new Float64Array(4); // how far whoever each hand holds has come since they were drawn, x and z
  private readonly came = new Float64Array(2); // how far the player who is worked on has come since the last frame, x and z
  private readonly detailTime: Float32Array;
  private readonly last: Float64Array; // x, z, speed, hip height; NaN before the first frame
  private readonly shown: Float32Array;
  private readonly before: Float32Array;
  private readonly rootShown: Float32Array;
  private readonly rootLeft: Float32Array; // x, y, z, time
  private readonly rootTime: Float32Array;
  private readonly fade: Float32Array; // seconds since the last change of movement
  private readonly fadeEnd: Float32Array;
  private readonly fadeRoot: Float32Array;
  private readonly fadeTime: Float32Array; // for each bone
  private lastDt = 1 / 60;
  private readonly overlays: Overlays;
  /** Whether arms still have to catch up with where they should be. */
  private readonly behind: Uint8Array;
  /** Arms before such a move had them: local rotations, and turns in the world. */
  private readonly own = new Float64Array(N * 4);
  private readonly fallen = new Float64Array(N * 4);
  private falls: Falls | null = null;
  /** How far whoever is being drawn is from their place because of that: x, z and turn. */
  private readonly strayed = new Float64Array(3);
  private readonly fallTo: Float64Array; // speed x and z, then the place, for a fall that begins at the next frame; NaN for none
  /** What someone who got up is still drawn away from their place: x, z, heading, seconds so far, how long it lasts. */
  private readonly astray: Float64Array;
  /** The body that is being worked on, for the two below, which are handed to others every frame. */
  private drawing!: Body;
  private readonly hangBone = (b: number) => this.hang(b, this.local, this.drawing.bind);
  private readonly hangHand = (h: 0 | 1) => { for (const b of HAND_BONES[h]) if (b !== this.drawing.arms[h].end) this.hangBone(b); };

  // Scratch, reused for every player.
  private readonly q = new Float64Array(N * 4);
  private readonly local = new Float64Array(N * 4);
  private readonly mix = new Float64Array(N * 4);
  private readonly then = new Float64Array(N * 4);
  private readonly p = new Float64Array(N * 3);
  private readonly root = new Float64Array(3);
  private readonly act = new Float64Array(N * 4);
  private readonly actRoot = new Float64Array(3);
  private readonly mixRoot = new Float64Array(3);
  private readonly t = new Float64Array(16);
  private readonly peel = new Float64Array(2);
  private readonly gait: Gait = newGait();
  private readonly seen: AgentState = newAgent();
  private readonly wish: FootWish = { contact: false, x: 0, y: 0, z: 0, heading: 0, ground: 0, standing: false, flat: false, asideX: 0, asideY: 0, asideZ: 0 };
  /** How far each foot was from where the stride had it, because its leg got out of somebody's way: three numbers a foot. */
  private readonly aside: Float64Array;

  constructor(private readonly clips: ClipSet, readonly moves: MoveSet, pack: PlayerPack, readonly count: number, seed: number) {
    this.bodies = pack.builds.map((_, b) => measure(pack, b));
    const ref = this.bodies[REFERENCE_BUILD], full = ref.thigh + ref.calf;
    for (const b of this.bodies) b.legs = (b.thigh + b.calf) / full;

    this.pose = new Float32Array(count * N * 12);
    this.joints = new Float32Array(count * N * 3);
    this.feet = new FootLock(count); this.planted = this.feet.planted;
    this.inertia = new Inertia(count);
    this.actions = new Actions(count); this.watch = new Look(count); this.overlays = new Overlays(count, ARMS); this.behind = new Uint8Array(count);
    const every = BONES.map((_, i) => i), nowhere = new Float64Array(3);
    this.carrying = new Carrying(count, moves, (move, out) => sampleMove(move, 0, every, out, nowhere));
    const { left, right, back } = clips.sideways, idle = clips.loops[0];
    this.ways = [clips.loops.slice(), [idle, right], [idle, back], [idle, left]];
    this.way = new Uint8Array(count); this.stance = new Uint8Array(count); this.manner = new Float32Array(count * 3);
    this.hands = new Float64Array(count * 8); this.toBall = new Float64Array(count * 4); this.turns = new Float32Array(count * N * 4);
    this.phases = new Float64Array(count); this.idle = new Float64Array(count); this.life = new Float64Array(count);
    this.rhythm = new Float32Array(count); this.carriage = new Float32Array(count * 4);
    this.tilt = new Float32Array(count * 2); this.drop = new Float32Array(count); this.heel = new Float32Array(count * 2); this.toes = new Float32Array(count * 2); this.aside = new Float64Array(count * 6);
    this.cloth = new Float32Array(count * KIT.length * 2); this.palms = new Float32Array(count * 2 * PALM_SIZE); for (let k = 6; k < this.palms.length; k += PALM_SIZE) this.palms[k] = 1; this.twisted = new Float32Array(count * TWISTS.length * 2);
    this.builds = new Uint8Array(count); this.drawn = new Float64Array(count * 3); this.turn = new Uint8Array(count);
    const shapes = this.shapes = createShapes(pack);
    this.pairs = new Pairs(count, shapes, moves); this.rise = new Rise(count, shapes);
    this.detail = new Uint8Array(count); this.detailTime = new Float32Array(count);
    this.last = new Float64Array(count * 4).fill(NaN);
    this.shown = new Float32Array(count * N * 4); this.before = new Float32Array(count * N * 4);
    this.rootShown = new Float32Array(count * 3); this.rootLeft = new Float32Array(count * 4).fill(9); this.rootTime = new Float32Array(count).fill(1);
    this.fallTo = new Float64Array(count * 4).fill(NaN); this.astray = new Float64Array(count * 5);
    this.fade = new Float32Array(count); this.fadeEnd = new Float32Array(count); this.fadeRoot = new Float32Array(count); this.fadeTime = new Float32Array(count * N);

    const spread = anim.armSpreadDeg * RAD;
    for (let i = 0; i < count; i++) {
      const rng = createRng(seed).fork(`stride ${i}`);
      this.phases[i] = rng.next(); this.idle[i] = rng.next();
      this.rhythm[i] = 1 + rng.range(-anim.rhythmSpread, anim.rhythmSpread);
      const bend = rng.range(0, 1.5 * spread);
      this.carriage.set([bend + rng.range(0, spread / 2), bend + rng.range(0, spread / 2), rng.range(0, spread), rng.range(-2, 2) * RAD], i * 4);
    }
  }

  /** Strides taken so far, plus where the player started in the loop. */
  phase(agent: number): number { return this.phases[agent]; }

  /**
   * Starts a move. `at` is how many seconds of it are already over, `rate` how fast it runs. Moves that exist both ways round
   * begin on the nearer foot, unless `mirror` says which it has to be. A dig passes to the left, and mirrored to the right.
   */
  play(agent: number, id: MoveId, { at = 0, rate = 1, mirror = id === 'digPass' ? false : undefined }: { at?: number; rate?: number; mirror?: boolean } = {}): void {
    const { moves } = this, move = moves.get(id), other = moves.has(id, 'mirror') ? moves.get(id, 'mirror') : null;
    if (id === 'offloadL' || id === 'offloadR') this.carrying.throws(agent, id === 'offloadL' ? 0 : 1);
    if (move.part === 'upper' && this.goingDown(agent)) { this.overlays.play(agent, move, at, rate); return; }
    this.overlays.drop(agent);
    this.actions.play(agent, !other || mirror === false ? move : mirror || this.nearer(agent, move, other, at) === other ? other : move, at, rate);
  }
  /** Whether the player is being tackled, falls or lies on the ground. Then only the arms are free for other moves. */
  private goingDown(agent: number): boolean { const { down, move } = this.actions; return down[agent] === 1 || isPaired(move[agent]?.id ?? ''); }

  /**
   * Has a player bind on to others in a ruck, a scrum or a lineout. The left hand goes to `partner`, the right one to `also`, and −1
   * is nobody. Which half of the move they do follows from where those are: a hooker has one on either side, props and others a
   * team-mate on the left or on the right. `mirror` says so for somebody who has nobody there yet. `grips` says where on those
   * bodies the hands go, as the places in `HOLDS` do.
   */
  bind(agent: number, id: MoveId, partner: number, at = 0, also = partner, grips?: Grips, mirror?: boolean): void {
    const { moves, last, drawn } = this, right = (other: number) => (last[other * 4] - last[agent * 4]) * Math.cos(drawn[agent * 3 + 2]) + (last[other * 4 + 1] - last[agent * 4 + 1]) * Math.sin(drawn[agent * 3 + 2]);
    const ahead = (other: number) => Math.abs((last[other * 4] - last[agent * 4]) * Math.sin(drawn[agent * 3 + 2]) - (last[other * 4 + 1] - last[agent * 4 + 1]) * Math.cos(drawn[agent * 3 + 2]));
    let track: 'self' | 'partner' | 'mirror' = mirror && moves.has(id, 'mirror') ? 'mirror' : 'self';
    if (mirror === undefined && partner >= 0 && also >= 0) {
      const mate = ahead(also) < ahead(partner) ? also : partner, middle = also === partner || Math.abs(ahead(also) - ahead(partner)) < ABREAST && right(also) * right(partner) < 0;
      track = middle && moves.has(id, 'partner') ? 'partner' : moves.has(id, 'mirror') && right(mate) < 0 ? 'mirror' : 'self';
    }
    const move = moves.get(id, track);
    this.overlays.drop(agent); this.actions.play(agent, move, at, 1);
    this.pairs.bind(agent, partner, also, move, grips);
  }
  /** Changes whom a player holds who is bound already. The move goes on. */
  rebind(agent: number, partner: number, also: number, grips?: Grips): void {
    const move = this.actions.move[agent]; if (move && this.pairs.bound[agent]) this.pairs.bind(agent, partner, also, move, grips);
  }
  /** Has a player who is bound hold on until another move begins or this one is stopped. */
  keep(agent: number): void { if (this.actions.move[agent]) this.actions.wait(agent, KEEPS_FROM); }

  /** Of a move and its mirror image, the one whose legs are closer to where the player's are now. */
  private nearer(agent: number, a: Move, b: Move, at: number): Move {
    const { act, actRoot, shown } = this, from = agent * N * 4;
    const fit = (move: Move) => {
      sampleMove(move, at, LEG_BONES, act, actRoot);
      let sum = 0;
      for (const k of LEG_BONES) { let d = 0; for (let c = 0; c < 4; c++) d += act[k * 4 + c] * shown[from + k * 4 + c]; sum += d * d; }
      return sum;
    };
    return Number.isNaN(this.last[agent * 4]) || fit(a) >= fit(b) ? a : b;
  }

  /**
   * One player tackles another. `at` is how many seconds of it are already over. Someone who is already being tackled goes on
   * with that, and the new tackler joins in where they are. False means that the carrier is already on the way down: nobody
   * tackles them any more, and both go on with what they do. `high` has one arm go round the neck.
   */
  hit(carrier: number, tackler: number, id: HitId | 'heldUp', at = 0, high = false): boolean {
    const { actions, moves } = this, now = actions.move[carrier], tackled = now !== null && placeOf(now.id) !== null && this.pairs.partner[carrier] < 0;
    if (actions.down[carrier] || tackled && actions.time[carrier] >= timing.fallAfter) return false;
    const late = tackled ? actions.time[carrier] : 0;
    if (tackled) at = Math.max(at, late); else { this.overlays.drop(carrier); actions.play(carrier, moves.get(id), at, 1); }
    this.overlays.drop(tackler);
    const move = moves.get(id, 'partner');
    actions.play(tackler, move, at, 1);
    this.pairs.join(tackler, carrier, move, placeOf(id) ?? placeOf('hitFrontChest'), late, high);
    return true;
  }

  /** Turns physics on or off. Without it, everybody falls the animated way. */
  setFalls(falls: Falls | null): void { this.falls = falls; falls?.reset(); }

  /**
   * The player goes to ground at this speed, m/s, and should end up at `toX`, `toZ`. They stay down until another move begins.
   * False means that the move they are in shows the whole fall itself.
   */
  fall(agent: number, vx: number, vz: number, toX: number, toZ: number): boolean {
    this.actions.down[agent] = 1;
    if (!this.falls?.reserve(agent)) return false;
    this.fallTo.set([vx, vz, toX, toZ], agent * 4);
    return true;
  }
  /** True once a player who fell lies still. */
  resting(agent: number): boolean {
    const { actions, falls } = this, move = actions.move[agent], state = falls?.state(agent);
    return actions.down[agent] === 1 && (state ? state === 'resting' : !move || actions.time[agent] >= move.seconds);
  }
  /** Gets a player up the way that suits how they lie, in so many seconds if that matters, and says which way that is. */
  getUp(agent: number, seconds?: number): MoveId {
    const { t, turns } = this, k = (agent * N + BONE.spine4) * 4;
    qApply(t, 0, turns, k, 0, 0, -1); qApply(t, 3, turns, k, 1, 0, 0);
    // Which way the chest looks, and whether the left or the right side is down.
    const id = Math.abs(t[1]) >= Math.abs(t[4]) ? (t[1] > 0 ? 'getUpBack' : 'getUpFront') : t[4] > 0 ? 'getUpLeft' : 'getUpRight';
    this.play(agent, id, seconds ? { rate: this.moves.get(id).seconds / seconds } : {});
    return id;
  }

  /** Forgets all that a player was doing, for when the game puts them somewhere else. They stand or run there from the next frame on. */
  reset(agent: number): void {
    const { pairs } = this, one = (list: { fill(value: number, from: number, to: number): unknown }, size: number, value = 0) => list.fill(value, agent * size, (agent + 1) * size);
    this.actions.clear(agent); this.overlays.clear(agent); this.carrying.clear(agent); this.watch.clear(agent); this.inertia.stop(agent); this.rise.stop(agent); this.falls?.release(agent); this.feet.reset(agent);
    pairs.leave(agent); pairs.release(agent); pairs.bound[agent] = 0;
    one(this.last, 4, NaN); one(this.fallTo, 4, NaN); one(this.astray, 5); one(this.rootLeft, 4, 9); one(this.hands, 8); one(this.toBall, 4); one(this.fade, 1); one(this.fadeEnd, 1);
    one(this.tilt, 2); one(this.drop, 1); one(this.heel, 2); one(this.toes, 2); one(this.aside, 6); one(this.cloth, KIT.length * 2); one(this.life, 1); one(this.behind, 1); one(this.palms, 2 * PALM_SIZE);
    for (const h of SIDES) this.palms[(agent * 2 + h) * PALM_SIZE + 6] = 1;
  }

  /** Goes back to standing or running. */
  stop(agent: number): void { this.overlays.drop(agent); this.actions.stop(agent); }
  current(agent: number): MoveId | null { return (this.actions.move[agent]?.id ?? null) as MoveId | null; }

  /** What the player watches, in world metres. Holds until changed; `weight` 0 lets go. */
  look(agent: number, x: number, y: number, z: number, weight: number): void { this.watch.set(agent, x, y, z, weight); }

  /** Where a wrist should be, in world metres. Holds until changed; `weight` 0 lets go. */
  reach(agent: number, hand: 0 | 1, x: number, y: number, z: number, weight: number): void {
    const k = (agent * 2 + hand) * 4, { hands } = this;
    hands[k] = x; hands[k + 1] = y; hands[k + 2] = z; hands[k + 3] = weight;
  }

  /** Takes the ball, moves it to another hold, or lets it go. Moves that need an arm take it for as long as they last. */
  /** `from` is where the ball is now, seven numbers, when it arrives from the air or the ground. */
  carry(agent: number, how: Carry, from?: ArrayLike<number>): void { this.carrying.set(agent, how, from); }
  /** Puts one hand on the ball or takes it off, as passes and offloads do. */
  setHold(agent: number, hand: 0 | 1, on: boolean): void { this.carrying.hold(agent, hand, on); }
  /** World position and rotation of the ball in the player's hands, seven numbers. False when they have none. */
  ball(agent: number, out: Float64Array): boolean { return this.carrying.ball(agent, out); }

  /** Brings both hands to a ball whose middle is at this point, as far as `weight` (0–1) says. Holds until changed. */
  reachBall(agent: number, x: number, y: number, z: number, weight: number): void { const { toBall } = this, k = agent * 4; toBall[k] = x; toBall[k + 1] = y; toBall[k + 2] = z; toBall[k + 3] = weight; }

  /** World position and rotation of a bone in the last pose: x, y, z, then a quaternion. */
  bone(agent: number, bone: number, out: Float64Array): void {
    const k = agent * N + bone;
    for (let c = 0; c < 3; c++) out[c] = this.joints[k * 3 + c];
    for (let c = 0; c < 4; c++) out[3 + c] = this.turns[k * 4 + c];
  }

  /** Which body the player has. */
  build(agent: number): number { return this.builds[agent]; }

  /** World position of a joint in the last pose. Only for bones drawn at the player's level. */
  jointWorld(agent: number, bone: number, out: Float32Array): void {
    for (let c = 0; c < 3; c++) out[c] = this.joints[(agent * N + bone) * 3 + c];
  }

  update(dt: number, agents: readonly AgentState[]): void {
    const time = Math.min(dt, MAX_FRAME);
    if (!(time > 0)) return;
    for (let i = 0; i < this.count; i++) this.builds[i] = agents[i].build;
    this.turn.fill(0);
    if (this.falls) this.crowd(time, this.falls);
    for (let i = 0; i < this.count; i++) this.take(i, agents, time, dt);
    this.lastDt = time;
  }

  /** Moves the physics on, with everybody who stands in the way as they were last drawn. */
  private crowd(dt: number, falls: Falls): void {
    if (falls.busy) for (let i = 0; i < this.count; i++) {
      const hip = (i * N + BONE.pelvis) * 3, { joints } = this, state = falls.state(i);
      if ((state === null || state === 'free') && joints[hip + 1] > UPRIGHT) falls.stand(i, joints[hip], joints[hip + 2], dt);
    }
    falls.update(dt);
  }

  /** Whoever holds on to someone moves after them. */
  private take(i: number, agents: readonly AgentState[], dt: number, whole: number): void {
    if (this.turn[i]) return;
    this.turn[i] = 1;
    const { partner, whose } = this.pairs, held = partner[i] >= 0;
    if (held) for (let h = i * 2; h < i * 2 + 2; h++) this.take(whose[h], agents, dt, whole);
    // In a scrum everybody holds on to the next one, all the way round, so somebody has to come before those they hold.
    for (let h = 0; h < 2; h++) {
      const o = whose[i * 2 + h], ahead = held && this.turn[o] < 2 && !Number.isNaN(this.last[o * 4]);
      this.late[h * 2] = ahead ? agents[o].x - this.last[o * 4] : 0; this.late[h * 2 + 1] = ahead ? agents[o].z - this.last[o * 4 + 1] : 0;
    }
    const fresh = Number.isNaN(this.last[i * 4]);
    this.came[0] = fresh ? 0 : agents[i].x - this.last[i * 4]; this.came[1] = fresh ? 0 : agents[i].z - this.last[i * 4 + 1];
    this.animate(i, agents[i], dt, whole);
    this.turn[i] = 2;
  }

  /** `dt` is what running and springs move on by, `whole` the full time since the last frame, which moves follow. */
  private animate(i: number, told: AgentState, dt: number, whole: number): void {
    const { local, last, root, actions } = this, body = this.bodies[told.build], l = i * 4;
    this.overlays.advance(i, whole);
    const changed = actions.advance(i, whole), move = actions.move[i], other = this.pairs.partner[i];
    const a = Object.assign(this.seen, told), scale = other < 0 ? 1 : (body.legs + this.bodies[this.builds[other]].legs) / 2;
    this.pairs.settle(i, move, actions.time[i], dt, scale, this.drawn, a);
    this.stray(i, dt, a);
    this.drawn[i * 3] = a.x; this.drawn[i * 3 + 1] = a.z; this.drawn[i * 3 + 2] = a.heading;
    // Keep the finer bone set alive while the renderer still fades it out.
    if (a.level <= this.detail[i]) { this.detail[i] = a.level; this.detailTime[i] = 0; }
    else if ((this.detailTime[i] += dt) > LEVEL_HOLD) { this.detail[i] = a.level; this.detailTime[i] = 0; }
    const set = SETS[this.detail[i]], fresh = Number.isNaN(last[l]);

    const newWay = this.steer(i, a, dt, fresh);
    const loops = this.ways[this.way[i]], c = i * 3, short = 1 - CROUCH.stride * this.manner[c + 1];
    loops[0] = this.clips.idles[this.stance[i]];
    const gait = gaitFor(loops, a.speed, body.legs, this.rhythm[i], this.gait);
    gait.rate /= short; gait.reach *= short;

    if (changed && !move && actions.previous[i]?.part === 'full') this.rejoin(i);
    const phaseBefore = this.phases[i], idleBefore = this.idle[i];
    this.phases[i] += gait.rate * dt;
    this.idle[i] += dt * this.clips.fps / this.clips.loops[0].frames;

    // Whatever takes over fades in while the old movement carries on underneath. A sudden break in the old
    // movement itself, such as a change of direction or a fade cut short, dies away through `inertia`.
    const strides = move?.part !== 'full' || !isPaired(move.id) && (changed || this.fade[i] < this.fadeEnd[i]), sudden = strides && Math.abs(a.speed - last[l + 2]) > SUDDEN * Math.max(dt, 1 / 60), broken = !fresh && (newWay || sudden || changed && this.fade[i] < this.fadeEnd[i]);
    const { bind } = body, { clip } = set, phase = this.phases[i], idle = this.idle[i];
    this.drawing = body;
    const up = actions.down[i] === 1 && changed || this.falls?.state(i) === 'lost';
    // Whoever goes to ground of their own accord stays there until another move begins.
    if (changed && move?.lies && !isPaired(move.id)) actions.down[i] = 1;
    if (up) {
      this.compose(i, bind, clip, loops, phase, idle, move, actions.time[i], local, root);
      this.pickUp(i, a, body, move, clip);
    } else if (broken) {
      const was = changed ? actions.previous[i] : move;
      this.compose(i, bind, clip, loops, phase, idle, was, changed ? actions.previousTime[i] : actions.time[i], local, root);
      this.compose(i, bind, clip, loops, phaseBefore, idleBefore, was, changed ? actions.before(i, whole) : actions.time[i] - whole, this.then, this.mixRoot);
      this.inertia.start(i, blend.run, set.clip, this.shown, i * N * 4, this.before, i * N * 4, this.then, local, this.lastDt); this.rise.letGo(i);
      for (let k = 0; k < 3; k++) this.rootLeft[l + k] = this.rootShown[c + k] - this.mixRoot[k];
      this.rootLeft[l + 3] = 0; this.rootTime[i] = blend.run; this.fade[i] = this.fadeEnd[i];
    }
    if (!up && (changed && !fresh || this.fade[i] < this.fadeEnd[i])) {
      this.compose(i, bind, clip, loops, phase, idle, actions.previous[i], actions.previousTime[i], local, root);
      this.compose(i, bind, clip, loops, phase, idle, move, actions.time[i], this.then, this.mixRoot);
      if (changed) this.startFade(i, set.clip, blend[move ? move.blend : actions.previous[i]?.blend === 'getUp' ? 'getUp' : 'run'], move && isPaired(move.id) ? HARD_TURN : undefined, local, this.then);
      this.crossFade(i, whole, set.clip, local, root, this.then, this.mixRoot);
    } else if (!up) this.compose(i, bind, clip, loops, phase, idle, move, actions.time[i], local, root);
    this.inertia.apply(i, dt, set.clip, local); this.rise.turn(i, dt, local, BONE.pelvis * 4);
    const left = 1 - smooth((this.rootLeft[l + 3] += dt) / this.rootTime[i]);
    if (left > 0) for (let k = 0; k < 3; k++) root[k] += this.rootLeft[l + k] * left;
    this.remember(i, set.clip);

    const moved = hypot(a.x - last[l], a.z - last[l + 1]);
    if (fresh || dt > 2 * MAX_STEP || moved > a.speed * dt * 1.5 + 0.5) this.feet.reset(i);

    const owned = move?.part === 'full';
    if (this.overlays.share(i) > 0) { this.own.set(local); this.overlays.apply(i, set.clip, local); }
    this.carrying.pose(i, (move?.arms ?? 0) | this.overlays.owned(i), dt, local);
    if (!owned) this.settle(i);
    this.wake(i, move, dt);
    this.lean(i, a, dt, owned);
    this.stand(i, a, body, set.body, dt);
    if (this.falls && this.tumble(i, a.build, set.body, dt)) {
      this.carrying.place(i, a.build, true, this.overlays.share(i) > 0, dt, this.q, this.p, body.bind, body.arms, this.hangBone);
      this.lay(i, body, dt); if (!fresh) this.slowElbows(i, ELBOWS * dt);
      this.finish(i, a, body, set.extra, dt, fresh);
      last[l] = a.x; last[l + 1] = a.z; last[l + 2] = a.speed; last[l + 3] = this.p[BONE.pelvis * 3 + 1];
      this.write(i, body, set.bones);
      return;
    }
    const paired = move !== null && isPaired(move.id), time = actions.time[i], acts = this.overlays.share(i);
    if (acts > 0) {
      for (const h of SIDES) for (const b of ARM_BONES[h]) qMul(this.q, b * 4, this.q, BONES[b].parent * 4, this.own, b * 4);
      this.moveArms(acts);
    }
    if (acts > 0 || this.behind[i]) this.behind[i] = this.slowArms(i, SWINGS * dt);
    this.pairs.press(i, a.build, other < 0 ? 0 : this.builds[other], time, dt, this.q, this.p, this.turns, this.joints);
    this.pairs.apart(i, this.builds, this.count, this.turn, this.came[0], this.came[1], dt, this.q, this.p, this.turns, this.joints);
    this.pairs.rest(i, a.build, paired, dt, this.q, this.p);
    this.rise.ground(i, a.build, this.q, this.p);
    if (this.detail[i] < 2 && anim.footLock) this.plant(i, a, body, gait, dt); else this.feet.reset(i);
    for (const f of SIDES) this.clearFoot(f, this.rise.dig(i, a.build, f, this.q, this.p), bind);
    if (move && move.id in KICKS) this.strike(i, a, body, move);
    this.grasp(i, a, body, move);
    this.pairs.hands(i, this.builds, time, dt, this.q, this.p, body.bind, body.arms, this.turns, this.joints, this.late, this.hangHand);
    this.makeRoom(i, a, other, dt);
    this.carrying.place(i, a.build, false, false, dt, this.q, this.p, body.bind, body.arms, this.hangBone);
    this.lay(i, body, dt); if (!fresh) this.slowElbows(i, ELBOWS * dt); if (move?.blend === 'getUp' && !fresh) this.slowLegs(i, THROWN * dt);
    this.finish(i, a, body, set.extra, dt, fresh);
    if (!Number.isNaN(this.fallTo[l])) this.letFall(i, a.build, dt);
    last[l] = a.x; last[l + 1] = a.z; last[l + 2] = a.speed; last[l + 3] = this.p[BONE.pelvis * 3 + 1];
    this.write(i, body, set.bones);
  }

  /** Hands a body over to the physics, as it is this frame and with the speed it has. */
  private letFall(i: number, build: number, dt: number): void {
    const { fallTo, falls } = this, k = i * 4;
    falls?.begin(i, build, this.q, this.p, this.turns, this.joints, dt, fallTo[k], fallTo[k + 1], fallTo[k + 2], fallTo[k + 3]);
    if (this.carrying.ball(i, this.t)) falls?.hold(i, this.carrying.hands(i), this.t);
    for (const h of SIDES) { const part = this.pairs.held(i, h); if (part >= 0) falls?.cling(i, h, this.pairs.whose[i * 2 + h], part); }
    this.pairs.release(i); fallTo.fill(NaN, k, k + 4);
  }

  /** Swaps the body that the move wants for the one that the physics has. False when the physics has none. */
  private tumble(i: number, build: number, bones: readonly number[], dt: number): boolean {
    const falls = this.falls!, state = falls.state(i);
    if (state !== 'falling' && state !== 'resting') return false;
    const acts = this.overlays.share(i);
    falls.aim(i, this.q, acts > 0);
    falls.hold(i, Math.min(falls.holds(i), this.carrying.hands(i)), this.t);
    falls.pose(i, this.q, this.p, this.local, this.bodies[build].bind, bones);
    if (acts > 0) this.moveArms(acts);
    if (acts > 0 || this.behind[i]) this.behind[i] = this.slowArms(i, SWINGS * dt);
    return true;
  }

  /** Arms, or `only` one of them, take their time to get there, seen from the chest. Tells whether they are still behind. */
  private slowArms(i: number, most: number, only = -1): 0 | 1 {
    const { t, q, p, turns, drawing: { bind, arms } } = this, chest = BONE.spine4 * 4, from = i * N * 4;
    let behind: 0 | 1 = 0;
    for (const h of SIDES) {
      if (only >= 0 && h !== only) continue;
      let late = false;
      for (let n = 0; n < 3; n++) {
        const b = (n === 0 ? arms[h].upper : n === 1 ? arms[h].lower : arms[h].end) * 4;
        for (let c = 0; c < 4; c++) { t[c] = (c < 3 ? -1 : 1) * turns[from + chest + c]; t[4 + c] = (c < 3 ? -1 : 1) * q[chest + c]; }
        qMul(t, 0, t, 0, turns, from + b); qMul(t, 4, t, 4, q, b);
        const angle = 2 * Math.acos(Math.min(1, Math.abs(t[0] * t[4] + t[1] * t[5] + t[2] * t[6] + t[3] * t[7])));
        if (angle <= most) continue;
        qBlend(t, 0, t, 0, t, 4, most / angle); qMul(q, b, q, chest, t, 0); late = true;
      }
      if (late) { rejoin(q, p, bind, arms[h]); this.hangHand(h); behind = 1; }
    }
    return behind;
  }

  /** Nor does an elbow swing round between a shoulder and a hand that are where they should be. The hand stays there. */
  private slowElbows(i: number, most: number): void {
    const { t, q, p, turns, drawing: { bind, arms } } = this, from = i * N * 4;
    for (const h of SIDES) {
      const { upper, lower, end } = arms[h], b = upper * 4; let x = p[end * 3] - p[upper * 3], y = p[end * 3 + 1] - p[upper * 3 + 1], z = p[end * 3 + 2] - p[upper * 3 + 2]; const n = hypot(x, y, z);
      if (n < 0.05) continue;
      x /= n; y /= n; z /= n; for (let c = 0; c < 4; c++) t[c] = (c < 3 ? -1 : 1) * turns[from + b + c];
      qMul(t, 0, q, b, t, 0); const round = 2 * halfTwist(t, 0, x, y, z, 0), over = round - clamp(round, -most, most);
      if (over === 0) continue;
      qAxis(t, 4, x, y, z, -over); qMul(q, b, t, 4, q, b); qMul(q, lower * 4, t, 4, q, lower * 4); rejoin(q, p, bind, arms[h]);
    }
  }

  /** Nor do the legs of somebody who gets up come round any faster. A foot that cannot keep up does not stand. */
  private slowLegs(i: number, most: number): void {
    const { t, q, p, turns, drawing: { bind }, local } = this, from = i * N * 4;
    for (let f = 0; f < 2; f++) {
      const limb = LEG_LIMBS[f]; let late = false;
      for (const bone of [limb.upper, limb.lower]) {
        const b = bone * 4, angle = 2 * Math.acos(Math.min(1, Math.abs(turns[from + b] * q[b] + turns[from + b + 1] * q[b + 1] + turns[from + b + 2] * q[b + 2] + turns[from + b + 3] * q[b + 3])));
        if (angle <= most) continue;
        qBlend(t, 0, turns, from + b, q, b, most / angle); for (let c = 0; c < 4; c++) q[b + c] = t[c]; late = true;
      }
      if (late) { rejoin(q, p, bind, limb); this.hang(LEGS[f].toe, local, bind); this.feet.planted[i * 2 + f] = 0; }
    }
  }

  /** Moves the arms from where the fall has them towards where a move over it wants them, in `local`, unless the turf is there. */
  private moveArms(share: number): void {
    const { q, p, fallen } = this;
    for (const h of SIDES) {
      const { lower, end } = this.drawing.arms[h];
      for (const b of ARM_BONES[h]) for (let c = 0; c < 4; c++) fallen[b * 4 + c] = q[b * 4 + c];
      this.moveArm(ARM_BONES[h], 1);
      const over = Math.min(p[end * 3 + 1] - OVER_TURF.wrist, p[lower * 3 + 1] - OVER_TURF.elbow);
      this.moveArm(ARM_BONES[h], share * smooth(1 + over / OVER_TURF.within)); this.hangHand(h);
    }
  }
  private moveArm(arm: readonly number[], share: number): void {
    const { t, q, p, local, fallen, drawing: { bind } } = this;
    for (const b of arm) {
      const { parent } = BONES[b];
      qMul(t, 0, q, parent * 4, local, b * 4); qBlend(q, b * 4, fallen, b * 4, t, 0, share);
      qApply(t, 4, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let c = 0; c < 3; c++) p[b * 3 + c] = p[parent * 3 + c] + t[4 + c];
    }
  }

  /** Draws someone who got up from a fall where they lay, and brings them to their place as they rise. */
  private stray(i: number, dt: number, a: AgentState): void {
    const { astray, strayed } = this, k = i * 5, end = astray[k + 4]; strayed.fill(0);
    if (end <= 0) return;
    const t = astray[k + 3] += dt, share = 1 - smooth((t / end - STRAY.from) / (1 - STRAY.from));
    if (t >= end) { astray[k + 4] = 0; return; }
    for (let c = 0; c < 3; c++) strayed[c] = astray[k + c] * share;
    a.x += strayed[0]; a.z += strayed[1]; a.heading += strayed[2];
  }

  /**
   * Takes up a movement from however the player lies. `local` and `root` hold its first pose. The body is turned and moved so that
   * hips and back are where they were, and the rest fades.
   */
  private pickUp(i: number, a: AgentState, body: Body, move: Move | null, bones: readonly number[]): void {
    const { t, local, root, joints, turns, shown, before, astray, strayed, actions, drawn } = this, { bind } = body, from = i * N, k = i * 5, l = i * 4, c = i * 3;
    // Which way the back lies, in the new movement and now.
    t[0] = local[BONE.pelvis * 4]; t[1] = local[BONE.pelvis * 4 + 1]; t[2] = local[BONE.pelvis * 4 + 2]; t[3] = local[BONE.pelvis * 4 + 3];
    let x = 0, z = 0;
    for (const b of BACK) {
      const parent = BONES[b].parent;
      qApply(t, 4, t, 0, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      x += t[4]; z += t[6]; qMul(t, 0, t, 0, local, b * 4);
    }
    const hip = (from + BONE.pelvis) * 3, neck = (from + BONE.neck1) * 3, nx = joints[neck] - joints[hip], nz = joints[neck + 2] - joints[hip + 2];
    // Someone who is still upright keeps the way they face.
    const flat = smooth((Math.min(hypot(x, z), hypot(nx, nz)) - 0.1) / 0.15), turn = wrapAngle(Math.atan2(nx, -nz) - Math.atan2(x, -z) - a.heading) * flat;
    a.heading += turn;
    qAxis(t, 0, 0, 1, 0, -a.heading); qApply(t, 4, t, 0, root[0] * body.legs, 0, root[2] * body.legs);
    const toX = joints[hip] - t[4], toZ = joints[hip + 2] - t[6];
    astray[k] = toX - a.x + strayed[0]; astray[k + 1] = toZ - a.z + strayed[1]; astray[k + 2] = turn + strayed[2]; astray[k + 3] = 0; astray[k + 4] = Math.max(STRAY.least, move ? move.seconds - actions.time[i] : 0);
    a.x = toX; a.z = toZ; drawn[c] = a.x; drawn[c + 1] = a.z; drawn[c + 2] = a.heading;

    // What is on screen, told the way moves are.
    for (const b of bones) {
      const p = BONES[b].parent, P = (from + p) * 4;
      if (p === 0) { for (let n = 0; n < 4; n++) t[4 + n] = t[n]; } else for (let n = 0; n < 4; n++) t[4 + n] = turns[P + n];
      t[4] = -t[4]; t[5] = -t[5]; t[6] = -t[6]; qMul(shown, from * 4 + b * 4, t, 4, turns, (from + b) * 4);
      for (let n = 0; n < 4; n++) before[(from + b) * 4 + n] = shown[(from + b) * 4 + n];
    }
    // Limbs fade, the hips roll over.
    const hips = BONE.pelvis * 4; for (let n = 0; n < 4; n++) { t[n] = shown[from * 4 + hips + n]; shown[from * 4 + hips + n] = before[from * 4 + hips + n] = local[hips + n]; }
    this.inertia.start(i, blend.getUp, bones, shown, from * 4, before, from * 4, local, local, this.lastDt);
    this.rise.begin(i, a.build, this.inertia.lasts(i), turns, joints, t, 0, local, hips, blend.getUp);
    this.rootLeft[l] = this.rootLeft[l + 2] = 0; this.rootLeft[l + 1] = joints[hip + 1] / body.legs - root[1]; this.rootLeft[l + 3] = 0; this.rootTime[i] = blend.getUp;
    this.fade[i] = this.fadeEnd[i];
    this.feet.reset(i); this.drop[i] = 0; this.heel.fill(0, i * 2, i * 2 + 2); this.toes.fill(0, i * 2, i * 2 + 2); this.tilt.fill(0, i * 2, i * 2 + 2);
    // What the turf did to the hands is part of what is on screen by now.
    this.palms.fill(0, i * 2 * PALM_SIZE, (i + 1) * 2 * PALM_SIZE); for (const h of SIDES) this.palms[(i * 2 + h) * PALM_SIZE + 6] = 1;
    this.pairs.leave(i); this.pairs.release(i); this.carrying.loosen(i); this.overlays.clear(i); this.behind[i] = 0; this.falls?.release(i); this.fallTo.fill(NaN, l, l + 4);
    // Whoever has got up is no longer down. A fall that the physics gave up goes on, and so does lying in another way.
    if (move === null || !isPaired(move.id) && !move.lies) actions.down[i] = 0;
  }

  /** Hands stay on top of the turf, where there are fingers to be seen. */
  private lay(i: number, body: Body, dt: number): void {
    if (this.detail[i] > 0) return;
    const falling = this.falls?.state(i) === 'falling';
    for (const h of SIDES) layHand(this.q, this.p, body.bind, body.arms[h], h, this.carrying.busy(i, h), falling, this.palms, (i * 2 + h) * PALM_SIZE, this.lastDt);
    // Nor do arms jump out of the turf's way.
    // The ball goes with the main hand. The other one may come after.
    if (this.carrying.hands(i)) { if (this.behind[i]) this.behind[i] = this.slowArms(i, REACHES * dt); else if (this.carrying.hands(i) === 2 && this.actions.move[i]?.blend === 'getUp') this.slowArms(i, THROWN * dt, this.carrying.helper(i)); return; }
    if (this.behind[i] || this.overlays.share(i) > 0) this.behind[i] |= this.slowArms(i, SWINGS * dt); else if (falling || this.actions.move[i]?.blend === 'getUp') this.slowArms(i, THROWN * dt);
    // Nor do they swap sides in one picture to get to a ball.
    else if (this.toBall[i * 4 + 3] > 0) this.slowArms(i, REACHES * dt);
  }

  /** Free arms and legs get out of the way of whoever the player is locked together with. */
  private makeRoom(i: number, a: AgentState, partner: number, dt: number): void {
    const { pairs, last, feet } = this, holder = pairs.holder[i], held = partner < 0 && holder >= 0 && pairs.partner[holder] === i, other = held ? holder : partner;
    // Whoever holds on is drawn later, so for the one who is held that body is a frame old.
    const dx = held ? a.x - last[i * 4] : 0, dz = held ? a.z - last[i * 4 + 1] : 0, legs = (feet.planted[i * 2] ? 0 : LEG_GIVES[0]) | (feet.planted[i * 2 + 1] ? 0 : LEG_GIVES[1]);
    const { aside, p } = this, at = i * 6;
    for (let f = 0; f < 2; f++) for (let c = 0; c < 3; c++) aside[at + f * 3 + c] = -p[LEGS[f].toe * 3 + c];
    pairs.giveWay(i, other, a.build, other < 0 ? 0 : this.builds[other], legs | pairs.loose(i, this.actions.time[i]), dt, dx, dz, this.q, p, this.bodies[a.build].bind, this.turns, this.joints);
    for (let f = 0; f < 2; f++) for (let c = 0; c < 3; c++) aside[at + f * 3 + c] += p[LEGS[f].toe * 3 + c];
  }

  /** Decides which way the feet go and how far the hips turn to meet it. True when that needs a fade. */
  private steer(i: number, a: AgentState, dt: number, fresh: boolean): boolean {
    const c = i * 3, { manner } = this, follow = fresh ? 1 : 1 - Math.exp(-dt / SETTLE);
    manner[c + 1] += (a.crouch - manner[c + 1]) * follow;
    manner[c + 2] += (a.tired - manner[c + 2]) * follow;
    const stance = a.crouch > 0.3 || a.speed > 0.3 ? Math.min(1, Math.ceil(a.crouch - 0.3)) : a.tired > 0.7 && this.clips.idles.length > 2 ? 2 : 0;
    const other = stance !== this.stance[i] && a.speed < 1;
    this.stance[i] = stance;

    // At a standstill nobody drifts.
    const drift = a.speed < 0.05 ? 0 : a.drift, off = wrapAngle(drift - this.way[i] * QUARTER);
    if (!fresh && Math.abs(off) <= QUARTER / 2 + WAY_HOLD) { manner[c] += wrapAngle(off - manner[c]) * follow; return other; }
    const way = ((Math.round(drift / QUARTER) % WAYS) + WAYS) % WAYS, turned = way !== this.way[i];
    this.way[i] = way; manner[c] = wrapAngle(drift - way * QUARTER);
    return turned || other;
  }

  /** After a whole-body move, picks up the stride on the foot that is on the ground. */
  private rejoin(i: number): void {
    const l = this.planted[i * 2], r = this.planted[i * 2 + 1];
    if (l !== r) this.phases[i] = Math.floor(this.phases[i]) + (l ? 0.06 : 0.56);
  }

  /** Bones that differ more between the two movements take longer to change over. */
  private startFade(i: number, bones: readonly number[], seconds: number, full: number | undefined, from: Float64Array, to: Float64Array): void {
    let longest = seconds;
    for (const b of bones) {
      let d = 0;
      for (let k = b * 4; k < b * 4 + 4; k++) d += from[k] * to[k];
      longest = Math.max(longest, this.fadeTime[i * N + b] = fadeSeconds(seconds, 2 * Math.acos(Math.min(1, Math.abs(d))), full));
    }
    this.fadeRoot[i] = seconds; this.fadeEnd[i] = longest; this.fade[i] = 0;
  }

  /** Turns `rot` and `root`, the old movement, into the new one as far as the fade has come. */
  private crossFade(i: number, dt: number, bones: readonly number[], rot: Float64Array, root: Float64Array, to: Float64Array, toRoot: Float64Array): void {
    const t = this.fade[i] += dt, w = smooth(t / this.fadeRoot[i]);
    for (const b of bones) qBlend(rot, b * 4, rot, b * 4, to, b * 4, smooth(t / this.fadeTime[i * N + b]));
    for (let k = 0; k < 3; k++) root[k] += (toRoot[k] - root[k]) * w;
  }

  /** The body for this moment before any blending: the stride, with a move over it. */
  private compose(i: number, bind: Float64Array, bones: readonly number[], loops: readonly Clip[], phase: number, idle: number, move: Move | null, time: number, rot: Float64Array, root: Float64Array): void {
    const { t, act, actRoot } = this, P = BONE.pelvis * 4, S = BONE.spine1 * 4;
    if (move?.part === 'full') { sampleMove(move, time, bones, rot, root); return; }
    this.sample(bones, loops, this.gait, phase, idle, rot, root);
    this.habits(i, bind, rot);
    const warp = this.manner[i * 3];
    if (Math.abs(warp) > 1e-4) {
      // Hips turn towards the way they travel while the chest mostly stays.
      qMul(t, 4, rot, P, rot, S);
      qAxis(t, 0, 0, 1, 0, -warp); qMul(rot, P, t, 0, rot, P);
      qApply(root, 0, t, 0, root[0], root[1], root[2]);
      qAxis(t, 0, 0, 1, 0, -warp * (1 - CHEST_STAYS)); qMul(t, 4, t, 0, t, 4);
      this.under(rot, S, rot, P, t, 4);
    }
    if (!move) return;
    // The move bends the trunk on top of what the stride does with it, and has the arms to itself.
    sampleMove(move, time, bones, act, actRoot);
    qMul(act, S, act, P, act, S);
    for (let k = 0; k < bones.length; k++) {
      const b = bones[k] * 4;
      if (TRUNK[bones[k]]) qMul(rot, b, rot, b, act, b);
      else if (ARMS[bones[k]]) { rot[b] = act[b]; rot[b + 1] = act[b + 1]; rot[b + 2] = act[b + 2]; rot[b + 3] = act[b + 3]; }
    }
  }

  /** Small differences in how each player carries arms and back while they run. */
  private habits(i: number, bind: Float64Array, rot: Float64Array): void {
    const { t, carriage } = this, c = i * 4;
    qAxis(t, 0, 0, 0, 1, -carriage[c + 2]); qMul(rot, BONE.upperArmL * 4, t, 0, rot, BONE.upperArmL * 4);
    qAxis(t, 0, 0, 0, 1, carriage[c + 2]); qMul(rot, BONE.upperArmR * 4, t, 0, rot, BONE.upperArmR * 4);
    this.bendElbow(rot, BONE.upperArmL, BONE.foreArmL, bind, carriage[c]);
    this.bendElbow(rot, BONE.upperArmR, BONE.foreArmR, bind, carriage[c + 1]);
    qAxis(t, 0, 1, 0, 0, carriage[c + 3]); qMul(rot, BONE.spine1 * 4, t, 0, rot, BONE.spine1 * 4);
  }

  /** out = inverse(parent) × world. */
  private under(out: Float64Array, o: number, parent: Float64Array, i: number, world: Float64Array, j: number): void {
    const { t } = this;
    t[0] = -parent[i]; t[1] = -parent[i + 1]; t[2] = -parent[i + 2]; t[3] = parent[i + 3];
    qMul(out, o, t, 0, world, j);
  }

  /** Crouching, tiredness and breath bend the back a little, on top of any stride. */
  private settle(i: number): void {
    const { t, local, manner } = this, low = manner[i * 3 + 1], tired = manner[i * 3 + 2], upper = this.actions.move[i] ? 0.4 : 1;
    const breath = Math.sin(this.idle[i] * 2 * Math.PI * (2 + tired)) * TIRED.breath * (0.3 + tired);
    bow(local, BONE.spine1, -CROUCH.back * low * upper, t);
    bow(local, BONE.spine3, (-TIRED.back * tired + breath) * upper, t);
    bow(local, BONE.neck1, (CROUCH.neck * low - TIRED.neck * tired) * upper - breath * 0.7, t);
  }

  /** Somebody who is down gets their breath back and looks about. The physics sees to that for whoever it has. */
  private wake(i: number, move: Move | null, dt: number): void {
    const { t, local, life, falls } = this, state = falls?.state(i);
    if (!this.actions.down[i] || !move || state === 'falling' || state === 'resting' || this.actions.time[i] < (isPaired(move.id) ? BREATHES.downBy : move.seconds)) { life[i] = 0; return; }
    const by = heaves(life[i] += dt) * BREATHES.bends;
    bow(local, BONE.spine1, -by, t); bow(local, BONE.neck1, by, t);
    qAxis(t, 0, 0, 1, 0, glances(i, life[i])); qMul(local, BONE.head * 4, local, BONE.head * 4, t, 0);
  }

  /** Mixes the two loops around the current speed. Standing keeps its own clock. */
  private sample(bones: readonly number[], loops: readonly Clip[], g: Gait, phase: number, idle: number, rot: Float64Array, root: Float64Array): void {
    if (g.mix < 1) sampleClip(loops[g.a], g.a === 0 ? idle : phase, bones, rot, root);
    if (g.mix <= 0) return;
    if (g.mix >= 1) { sampleClip(loops[g.b], phase, bones, rot, root); return; }
    sampleClip(loops[g.b], phase, bones, this.mix, this.t);
    for (let k = 0; k < bones.length; k++) qBlend(rot, bones[k] * 4, rot, bones[k] * 4, this.mix, bones[k] * 4, g.mix);
    for (let c = 0; c < 3; c++) root[c] += (this.t[c] - root[c]) * g.mix;
  }

  private remember(i: number, bones: readonly number[]): void {
    const at = i * N * 4, { shown, before, local } = this;
    for (let k = 0; k < bones.length; k++) for (let c = 0; c < 4; c++) {
      const b = bones[k] * 4 + c;
      before[at + b] = shown[at + b]; shown[at + b] = local[b];
    }
    for (let c = 0; c < 3; c++) this.rootShown[i * 3 + c] = this.root[c];
  }

  /** Leans into turns and accelerations, a moment after they begin. Whole-body moves bring their own. */
  private lean(i: number, a: AgentState, dt: number, owned: boolean): void {
    const most = anim.maxLeanDeg * RAD, along = Math.max(-anim.maxBrakeLeanDeg * RAD, Math.atan(a.accel / 9.81) * 0.8);
    const side = owned ? 0 : Math.atan(a.speed * a.turnRate / 9.81) * Math.cos(a.drift) + along * Math.sin(a.drift);
    const ahead = owned ? 0 : along * Math.cos(a.drift);
    const size = hypot(side, ahead), fit = size > most ? most / size : 1, follow = 1 - Math.exp(-dt / anim.leanTime);
    this.tilt[i * 2] += (side * fit - this.tilt[i * 2]) * follow;
    this.tilt[i * 2 + 1] += (ahead * fit - this.tilt[i * 2 + 1]) * follow;
  }

  /** Turns local rotations into world rotations and positions. */
  private stand(i: number, a: AgentState, body: Body, bones: readonly number[], dt: number): void {
    const { q, p, local, t, root } = this, { bind, legs } = body;
    // t[4..7] is the heading, t[8..11] undoes part of the lean at the neck and again at the head.
    const side = this.tilt[i * 2], ahead = this.tilt[i * 2 + 1], size = hypot(side, ahead);
    const ax = size > 1e-5 ? -ahead / size : 1, az = size > 1e-5 ? -side / size : 0; // tips the body towards the lean
    qAxis(t, 4, 0, 1, 0, -a.heading);
    qAxis(t, 0, ax, 0, az, size); qMul(q, 0, t, 4, t, 0);
    qApply(t, 12, t, 4, ax, 0, az);
    qAxis(t, 8, t[12], 0, t[14], -size * anim.headLevel / 2);
    p[0] = a.x; p[1] = 0; p[2] = a.z;

    let watching = false;
    for (let k = 1; k < bones.length; k++) {
      const b = bones[k], parent = BONES[b].parent;
      if (b === BONE.neck1) {
        for (let c = 0; c < 3; c++) p[b * 3 + c] = p[parent * 3 + c]; // near enough to aim from
        watching = this.watch.aim(i, dt, q, p, local);
      }
      qMul(q, b * 4, q, parent * 4, local, b * 4);
      if (b === BONE.neck1 || b === BONE.head) qMul(q, b * 4, t, 8, q, b * 4);
      if (watching && (b === BONE.neck1 || b === BONE.neck2 || b === BONE.head)) this.watch.turn(q, b);
      if (b === BONE.pelvis) qApply(p, b * 3, q, 0, root[0] * legs, root[1] * legs, root[2] * legs);
      else qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let n = 0; n < 3; n++) p[b * 3 + n] += p[parent * 3 + n];
    }
  }

  private bendElbow(rot: Float64Array, upper: number, lower: number, bind: Float64Array, angle: number): void {
    // The hinge is square to the arm and to straight ahead.
    const x = bind[lower * 3] - bind[upper * 3], y = bind[lower * 3 + 1] - bind[upper * 3 + 1], n = hypot(x, y);
    qAxis(this.t, 0, -y / n, x / n, 0, angle);
    qMul(rot, lower * 4, this.t, 0, rot, lower * 4);
  }

  /** Holds planted feet, reaches the others to match the ground, and bends the legs to suit. */
  private plant(i: number, a: AgentState, body: Body, gait: Gait, dt: number): void {
    const { q, p, t, wish, feet, local, mix, aside } = this, { bind } = body, { move, time } = this.actions, m = move[i];
    // In moves for two, contact shifts whole bodies up and down, but a step is always on the turf.
    const shared = m !== null && isPaired(m.id), blended = this.fade[i] >= this.fadeEnd[i];
    const owned = m?.part === 'full' ? m : null, frame = owned ? Math.min(owned.frames - 1, Math.round(clamp(time[i], 0, owned.seconds) * 60)) : 0;
    // Steps stretch along the way the player travels.
    const fx = Math.sin(a.heading + a.drift), fz = -Math.cos(a.heading + a.drift), low = owned ? 0 : CROUCH.hips * this.manner[i * 3 + 1] * body.legs;
    if (low > 1e-5) for (let b = 1; b < N; b++) p[b * 3 + 1] -= low;
    const side = this.tilt[i * 2], ahead = this.tilt[i * 2 + 1], size = hypot(side, ahead);
    qAxis(t, 4, 0, 1, 0, -a.heading);
    if (size > 1e-5) qApply(t, 12, t, 4, -ahead / size, 0, -side / size); else { t[12] = 1; t[14] = 0; }
    qAxis(t, 0, t[12], 0, t[14], -size); // feet stay flat however far the body leans

    let sink = 0;
    for (let f = 0; f < 2; f++) {
      const { thigh, foot, toe } = LEGS[f], along = (p[toe * 3] - a.x) * fx + (p[toe * 3 + 2] - a.z) * fz, more = owned ? 0 : along * (gait.reach - 1);
      const at = this.phases[i] - gait.lands[f];
      wish.contact = owned ? owned.contact[frame * 2 + f] === 1 : at - Math.floor(at) < gait.stays[f];
      wish.x = p[toe * 3] + fx * more; wish.flat = shared; wish.y = wish.contact && shared && blended ? body.ground : p[toe * 3 + 1] + low; wish.z = p[toe * 3 + 2] + fz * more;
      wish.heading = a.heading; wish.ground = body.ground; wish.standing = !owned && gait.a === 0 && gait.mix < 0.35;
      const s = (i * 2 + f) * 3, stood = feet.planted[i * 2 + f]; const lands = shared || m && CLOSE.test(m.id) ? 0 : 1; if (shared && !stood && hypot(aside[s], aside[s + 2]) > LOOSE) wish.contact = false; wish.asideX = aside[s] * lands; wish.asideY = aside[s + 1] * lands; wish.asideZ = aside[s + 2] * lands;
      let to = feet.place(i, f, wish, dt);
      if (lands && !stood && feet.planted[i * 2 + f]) this.pairs.stands(i, f);
      for (let again = 0; ; again++) {
        // Foot direction first, then the ankle that puts the ball of the foot on its spot.
        qAxis(t, 8, 0, 1, 0, -to[3]);
        qMul(mix, f * 4, t, 0, q, foot * 4); qMul(mix, f * 4, t, 8, mix, f * 4);
        const flat = Math.max(0, this.heel[i * 2 + f] - PEEL_SPEED * dt), most = Math.min(MAX_PEEL, this.heel[i * 2 + f] + PEEL_SPEED * dt);
        this.peel[f] = flat;
        let need = this.ankle(f, to, body, flat);
        if (!feet.planted[i * 2 + f]) break;
        // Too far behind to reach flat-footed: lift the heel, as a real push-off does.
        if (need > 0 && (this.then[f * 3] - p[thigh * 3]) * fx + (this.then[f * 3 + 2] - p[thigh * 3 + 2]) * fz < 0) {
          let low = flat, high = most;
          for (let n = 0; n < 7; n++) { const half = (low + high) / 2; if (this.ankle(f, to, body, half) > 0) low = half; else high = half; }
          this.peel[f] = high; need = this.ankle(f, to, body, high);
        }
        // Sink the hips a little if that lets the leg reach. If not, let the foot go.
        if (need < (shared ? 0.02 : 0.09) || again) { if (need < 9) sink = Math.max(sink, need); break; }
        feet.letGo(i, f, wish); to = feet.place(i, f, wish, 0);
      }
      this.heel[i * 2 + f] = this.peel[f];
    }
    this.drop[i] = Math.max(sink, this.drop[i] * Math.exp(-dt / 0.08));
    const drop = this.drop[i];
    if (drop > 1e-5) for (let b = 1; b < N; b++) p[b * 3 + 1] -= drop;

    const fx0 = Math.sin(a.heading), fz0 = -Math.cos(a.heading);
    for (let f = 0; f < 2; f++) {
      const { foot, toe } = LEGS[f];
      bendLimb(q, p, bind, LEG_LIMBS[f], this.then[f * 3], this.then[f * 3 + 1], this.then[f * 3 + 2]);
      for (let c = 0; c < 4; c++) q[foot * 4 + c] = mix[f * 4 + c];
      qMul(q, toe * 4, q, foot * 4, local, toe * 4); // toes stay flat while the heel peels
      this.liftHeel(f, a.heading); qMul(q, foot * 4, t, 0, q, foot * 4);
      qApply(p, toe * 3, q, foot * 4, bind[toe * 3] - bind[foot * 3], bind[toe * 3 + 1] - bind[foot * 3 + 1], bind[toe * 3 + 2] - bind[foot * 3 + 2]);
      for (let c = 0; c < 3; c++) p[toe * 3 + c] += p[foot * 3 + c];
      // Toes bend back rather than dig in.
      qApply(t, 12, q, toe * 4, 0, 0.005 - body.ground, -TOE_LENGTH);
      const dig = -(p[toe * 3 + 1] + t[13]) / TOE_LENGTH, ahead = (t[12] * fx0 + t[14] * fz0) / TOE_LENGTH, k = i * 2 + f;
      // Only toes that point forwards bend up. Those of someone lying face down point back, and are placed by the move.
      const bend = clamp(dig * 1.15, 0, 1) * smooth(clamp(1.2 + ahead * 1.7, 0, 1));
      this.toes[k] += clamp(bend - this.toes[k], -TOE_SPEED.release * dt, TOE_SPEED.bend * dt);
      if (this.toes[k] > 1e-4) { qAxis(t, 0, -fz0, 0, fx0, this.toes[k]); qMul(q, toe * 4, t, 0, q, toe * 4); }
    }
  }

  /** Turn that raises the heel of a foot about the ball, into t[0..3]. */
  private liftHeel(f: number, heading: number): void {
    qAxis(this.t, 0, Math.cos(heading), 0, Math.sin(heading), -this.peel[f]);
  }

  /** Works out the ankle for a heel lifted by `peel`, and how much too far away it is, straight down. 9 means hopeless. */
  private ankle(f: number, to: Float64Array, body: Body, peel: number): number {
    const { t, p, mix, then } = this, { bind } = body, { thigh, foot, toe } = LEGS[f], reachable = (body.thigh + body.calf) * 0.999;
    qApply(t, 12, mix, f * 4, bind[toe * 3] - bind[foot * 3], bind[toe * 3 + 1] - bind[foot * 3 + 1], bind[toe * 3 + 2] - bind[foot * 3 + 2]);
    if (peel > 0) {
      const h = this.wish.heading;
      qAxis(t, 8, Math.cos(h), 0, Math.sin(h), -peel); qApply(t, 12, t, 8, t[12], t[13], t[14]);
    }
    for (let c = 0; c < 3; c++) then[f * 3 + c] = to[c] - t[12 + c];
    const flat = hypot(then[f * 3] - p[thigh * 3], then[f * 3 + 2] - p[thigh * 3 + 2]);
    return flat < reachable ? p[thigh * 3 + 1] - then[f * 3 + 1] - Math.sqrt(reachable * reachable - flat * flat) : 9;
  }

  /** Pulls a foot up out of the turf by bending the knee. */
  private clearFoot(f: 0 | 1, up: number, bind: Float64Array): void {
    if (up <= 0) return;
    const { q, p, t, local } = this, { foot, toe } = LEGS[f];
    for (let c = 0; c < 4; c++) t[8 + c] = q[foot * 4 + c];
    bendLimb(q, p, bind, LEG_LIMBS[f], p[foot * 3], p[foot * 3 + 1] + up, p[foot * 3 + 2]);
    for (let c = 0; c < 4; c++) q[foot * 4 + c] = t[8 + c];
    this.hang(toe, local, bind);
  }

  /** Brings the boot onto the ball, whatever the length of the leg, and lets it swing on. */
  private strike(i: number, a: AgentState, body: Body, move: Move): void {
    const { q, p, t, local, moves: { strikes } } = this, { bind } = body, off = this.actions.time[i] - move.marks.contact;
    const share = off < 0 ? smooth(1 + off / STEER.before) : 1 - smooth(off / STEER.after);
    if (share <= 0) return;
    const { foot, toe } = LEGS[1], k = (a.build * MOVE_IDS.kicking.length + KICKS[move.id]) * 3;
    qAxis(t, 0, 0, 1, 0, -a.heading); qApply(t, 4, t, 0, strikes[k] * share, strikes[k + 1] * share, strikes[k + 2] * share);
    for (let c = 0; c < 4; c++) t[8 + c] = q[foot * 4 + c];
    bendLimb(q, p, bind, LEG_LIMBS[1], p[foot * 3] + t[4], p[foot * 3 + 1] + t[5], p[foot * 3 + 2] + t[6]);
    for (let c = 0; c < 4; c++) q[foot * 4 + c] = t[8 + c];
    this.hang(toe, local, bind);
  }

  /** Steers wrists to where they are wanted. Hands and fingers keep their hold. */
  private grasp(i: number, a: AgentState, body: Body, move: Move | null): void {
    const { q, p, t, hands, toBall, local, moves: { grips } } = this, { bind } = body, drop = move && move.id in KICKS ? move.marks.drop : undefined;
    let share = toBall[i * 4 + 3], x = toBall[i * 4], y = toBall[i * 4 + 1], z = toBall[i * 4 + 2];
    if (drop !== undefined) {
      // Whatever the length of the arms, a kicker lets go where the fall begins.
      const off = this.actions.time[i] - drop, near = 1 - smooth(Math.abs(off) / (off < 0 ? STEER.drop : STEER.letGo)), fall = this.mixRoot;
      if (near > share && ballInKick(move!.id as KickKind, drop, fall)) {
        share = near;
        qAxis(t, 0, 0, 1, 0, -a.heading); qApply(t, 4, t, 0, fall[0], fall[1], fall[2]);
        x = a.x + t[4]; y = t[5]; z = a.z + t[6];
      }
    }
    if (share > 0) for (let h = 0; h < 2; h++) {
      // The wrist goes where this hand, turned as it is, has the ball in its palm.
      const limb = body.arms[h], w = limb.end * 3, g = (2 + h) * 7;
      qApply(t, 0, q, limb.end * 4, grips[g], grips[g + 1], grips[g + 2]);
      const at = (c: number, to: number) => p[w + c] + (to - t[c] - p[w + c]) * share;
      bendLimb(q, p, bind, limb, at(0, x), at(1, y), at(2, z), 0.99);
      for (const b of HAND_BONES[h]) if (b !== limb.end) this.hang(b, local, bind);
    }
    for (let h = 0; h < 2; h++) {
      const k = (i * 2 + h) * 4, weight = hands[k + 3];
      if (weight <= 0) continue;
      const limb = body.arms[h], w = limb.end * 3, at = (c: number) => p[w + c] + (hands[k + c] - p[w + c]) * weight;
      bendLimb(q, p, bind, limb, at(0), at(1), at(2), 0.99);
      for (const b of HAND_BONES[h]) this.hang(b, local, bind);
    }
  }

  /** Puts a bone where its parent carries it. */
  private hang(b: number, local: Float64Array, bind: Float64Array): void {
    const { q, p } = this, { parent } = BONES[b];
    qMul(q, b * 4, q, parent * 4, local, b * 4);
    qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
    for (let c = 0; c < 3; c++) p[b * 3 + c] += p[parent * 3 + c];
  }

  /** Twist bones, swinging kit and the ball socket follow the finished limbs. */
  private finish(i: number, a: AgentState, body: Body, bones: readonly number[], dt: number, fresh: boolean): void {
    if (bones.length === 0) return;
    const { q, t, local } = this, { bind } = body;
    for (let k = 0; k < bones.length; k++) for (let c = 0; c < 4; c++) local[bones[k] * 4 + c] = c === 3 ? 1 : 0;
    for (let k = 0; k < TWISTS.length; k++) {
      const [twist, from, end, sign] = TWISTS[k], parent = BONES[from].parent, start = BONES[end].parent;
      const x = bind[end * 3] - bind[start * 3], y = bind[end * 3 + 1] - bind[start * 3 + 1], z = bind[end * 3 + 2] - bind[start * 3 + 2], n = hypot(x, y, z);
      // The bone's turn relative to its parent, after the feet were placed.
      t[0] = -q[parent * 4]; t[1] = -q[parent * 4 + 1]; t[2] = -q[parent * 4 + 2]; t[3] = q[parent * 4 + 3];
      qMul(t, 0, t, 0, q, from * 4);
      const s = (i * TWISTS.length + k) * 2, { twisted } = this, half = twisted[s] = halfTwist(t, 0, x / n, y / n, z / n, fresh ? 0 : twisted[s]);
      // A limb that points straight back can spin about itself in no time. Its skin follows as fast as skin does.
      twisted[s + 1] = fresh ? half : twisted[s + 1] + clamp(half - twisted[s + 1], -TWIST_SPEED * dt, TWIST_SPEED * dt);
      qAxis(local, twist * 4, x / n, y / n, z / n, twisted[s + 1] * sign);
    }
    if (bones.includes(KIT[0])) this.swing(i, a, dt, fresh);
    for (let k = 0; k < bones.length; k++) this.hang(bones[k], local, bind);
  }

  /** Kit bones are damped pendulums: cloth hangs down, but the body pushes it out of the way. */
  private swing(i: number, a: AgentState, dt: number, fresh: boolean): void {
    const { p, local, cloth } = this, fx = Math.sin(a.heading), fz = -Math.cos(a.heading), hip = BONE.pelvis * 3 + 1;
    const falling = fresh ? 0 : clamp((this.last[i * 4 + 3] - p[hip]) / dt, -1.5, 1.5);
    const flare = Math.max(0, falling) * 0.3 + Math.min(0.12, a.speed * 0.012), left = slope(p, LEGS[0].thigh, LEGS[0].calf, fx, fz), right = slope(p, LEGS[1].thigh, LEGS[1].calf, fx, fz);
    const steps = Math.ceil(dt / MAX_STEP - 1e-6), h = dt / steps;
    for (let k = 0; k < KIT.length; k++) {
      const leg = k < 6 ? left : right;
      // Positive swings forward (or right). The front panel cannot go back into the thigh, nor the back panel forward.
      const rest = k === 0 ? flare : k === 1 ? -flare : k === 2 ? -flare : k === 3 ? flare
        : k % 2 === 0 ? Math.max(0, -leg * 0.7) : Math.min(0, -leg * 0.7);
      const s = (i * KIT.length + k) * 2, target = rest * anim.clothSwing;
      if (fresh) { cloth[s] = target; cloth[s + 1] = 0; }
      for (let n = 0; n < steps; n++) {
        cloth[s + 1] += (260 * (target - cloth[s]) - 11 * cloth[s + 1]) * h;
        cloth[s] = clamp(cloth[s] + cloth[s + 1] * h, k % 2 === 0 && k !== 2 ? -0.04 : -1, k % 2 === 0 || k === 3 ? 1 : 0.04);
      }
      if (k === 2 || k === 3) qAxis(local, KIT[k] * 4, 0, 0, 1, cloth[s]); else qAxis(local, KIT[k] * 4, 1, 0, 0, cloth[s]);
    }
  }

  private write(i: number, body: Body, bones: readonly number[]): void {
    const { q, p, pose, joints, turns } = this, { bind } = body;
    for (let k = 0; k < bones.length; k++) {
      const b = bones[k], m = (i * N + b) * 12, j = (i * N + b) * 3;
      const x = q[b * 4], y = q[b * 4 + 1], z = q[b * 4 + 2], w = q[b * 4 + 3], bx = bind[b * 3], by = bind[b * 3 + 1], bz = bind[b * 3 + 2];
      const r0 = 1 - 2 * (y * y + z * z), r1 = 2 * (x * y - w * z), r2 = 2 * (x * z + w * y);
      const r3 = 2 * (x * y + w * z), r4 = 1 - 2 * (x * x + z * z), r5 = 2 * (y * z - w * x);
      const r6 = 2 * (x * z - w * y), r7 = 2 * (y * z + w * x), r8 = 1 - 2 * (x * x + y * y);
      pose[m] = r0; pose[m + 1] = r1; pose[m + 2] = r2; pose[m + 3] = p[b * 3] - (r0 * bx + r1 * by + r2 * bz);
      pose[m + 4] = r3; pose[m + 5] = r4; pose[m + 6] = r5; pose[m + 7] = p[b * 3 + 1] - (r3 * bx + r4 * by + r5 * bz);
      pose[m + 8] = r6; pose[m + 9] = r7; pose[m + 10] = r8; pose[m + 11] = p[b * 3 + 2] - (r6 * bx + r7 * by + r8 * bz);
      for (let c = 0; c < 4; c++) turns[(i * N + b) * 4 + c] = q[b * 4 + c];
      joints[j] = p[b * 3]; joints[j + 1] = p[b * 3 + 1]; joints[j + 2] = p[b * 3 + 2];
    }
  }
}

/** Bends a bone backwards by an angle. */
function bow(rot: Float64Array, bone: number, by: number, t: Float64Array): void { qAxis(t, 0, 1, 0, 0, by); qMul(rot, bone * 4, t, 0, rot, bone * 4); }
/** How far the line from one joint down to another leans towards fx, fz. */
function slope(p: Float64Array, from: number, to: number, fx: number, fz: number): number {
  return Math.atan2((p[to * 3] - p[from * 3]) * fx + (p[to * 3 + 2] - p[from * 3 + 2]) * fz, p[from * 3 + 1] - p[to * 3 + 1]);
}
