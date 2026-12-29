import type { blend } from '../config/anim';
import { qAxis, qBlend, type Floats } from '../core/math';
import { readPack } from '../core/pack';
import { BONE, BONES } from './skeleton';

/** Every move in the game, by group. */
export const MOVE_IDS = {
  locomotion: ['idle', 'idleReady', 'idleHands', 'walk', 'jog', 'run', 'fast', 'sprint', 'start', 'stop', 'shuffleL', 'shuffleR', 'backpedal'],
  evasion: ['cutL', 'cutR', 'sidestepL', 'sidestepR', 'spin', 'fendL', 'fendR', 'stumble'],
  ball: ['passShortL', 'passShortR', 'passLongL', 'passLongR', 'offloadL', 'offloadR', 'catchChest', 'catchOverhead', 'catchLow', 'catchJump', 'pickUp', 'diveOnBall'],
  kicking: ['chip', 'punt', 'dropKick', 'placeKick'],
  tackling: ['hitFrontLegs', 'hitFrontWaist', 'hitFrontChest', 'hitLeftLegs', 'hitLeftWaist', 'hitRightLegs', 'hitRightWaist', 'hitBehindLegs', 'hitBehindWaist', 'hitBehindChest', 'tackleMiss', 'heldUp'],
  breakdown: ['presentBall', 'clearOut', 'bindDrive', 'stealAttempt', 'digPass'],
  ground: ['getUpFront', 'getUpBack', 'getUpLeft', 'getUpRight'],
  mood: ['diveScore', 'touchDown', 'celebrate1', 'celebrate2', 'celebrate3', 'dejected1', 'dejected2', 'kickerRoutine'],
  setPieces: ['scrumBind', 'scrumDrive', 'packBind', 'packDrive', 'lineoutThrow', 'lineoutJump', 'lineoutLift', 'tapAndGo'],
  referee: ['whistle', 'awardL', 'awardR', 'signalTry', 'signalTmo', 'noOffence'],
} as const;
export type MoveId = (typeof MOVE_IDS)[keyof typeof MOVE_IDS][number];
/** Poses for carrying the ball. They hold one or both arms still over any other movement. */
export type HoldId = 'carryL' | 'carryR' | 'carryBoth';

/** These repeat for as long as they are needed and live in clips.bin. The other 69 play once and live in moves.bin. */
export const LOOP_IDS = ['idle', 'idleReady', 'idleHands', 'walk', 'jog', 'run', 'fast', 'sprint', 'shuffleL', 'shuffleR', 'backpedal'] as const satisfies readonly MoveId[];

/** Frames per second of every move. */
export const MOVE_FPS = 60;

/** The bones a move stores. Fingers follow one curl value a hand, and the rest is worked out at runtime. */
export const MOVE_BONES: readonly number[] = BONES.map((b, i) => ({ b, i }))
  .filter(({ b }) => /^(pelvis|spine\d|neck\d|head|(clavicle|upperArm|foreArm|hand|thigh|calf|foot|toe)[LR])$/.test(b.name)).map(({ i }) => i);
const SLOT = BONES.map((_, i) => MOVE_BONES.indexOf(i));
const FINGERS = BONES.map((b, i) => ({ b, i })).filter(({ b }) => /^(thumb|index|middle|ring|little)\d[LR]$/.test(b.name)).map(({ i }) => i);
const FINGER = BONES.map((_, i) => FINGERS.indexOf(i));

/**
 * A whole-body move replaces the stride. An upper-body move has the arms to itself, and bends the trunk on top of what the
 * stride does with it: its trunk is given as turns away from standing straight.
 */
export interface Move {
  id: MoveId | HoldId;
  seconds: number;
  frames: number;
  /** Whether the move owns the whole body, or only the spine upwards while the legs keep running. */
  part: 'full' | 'upper';
  /** Arms the move needs for itself even while they carry the ball: 1 left, 2 right, 3 both. */
  arms: 0 | 1 | 2 | 3;
  /** A whole-body move that ends on the ground. */
  lies: boolean;
  /** A move whose last frame is held until another one begins or it is stopped. */
  stays: boolean;
  /** Which blend time brings the move in. */
  blend: keyof typeof blend;
  /** Moments that matter, in seconds from the start. */
  marks: Readonly<Record<string, number>>;
  /** Frames × 3: how far the player has moved across the ground (right, back) and turned to the right. */
  travel: Float32Array;
  /** Frames × 24 × 4 local rotations, −32767 to 32767. */
  rot: Int16Array;
  /** Frames × 3 pelvis positions, travel removed. */
  root: Float32Array;
  /** Frames × 2, left then right: how far the fingers are curled, 0 flat to 255 a tight fist. */
  curl: Uint8Array;
  /** Frames × 2, left then right: 1 while that foot is planted. */
  contact: Uint8Array;
  /** Turn axis and full bend (radians) of each finger joint. */
  fingers: Float32Array;
}

/** The other player in a paired move, or the same move begun on the other foot. */
export type Track = 'self' | 'partner' | 'mirror';

export interface MoveSet {
  has(id: MoveId | HoldId, track?: Track): boolean;
  /** `partner` is the other player's half of a paired move. */
  get(id: MoveId | HoldId, track?: Track): Move;
  /** Where the ball sits in the hand: tucked left, tucked right, left palm, right palm. Position and rotation, seven numbers each. */
  readonly grips: Float32Array;
  /** For each build, how much further out they tuck the ball on the left and on the right: three numbers each, as the chest sees it. */
  readonly clear: Float32Array;
  /** For each build and each kick, how far their boot must move to meet the ball: three numbers, as the kicker faces. */
  readonly strikes: Float32Array;
  /** How the second player of each paired move holds on. See `HOLD_SIZE` in `pairs.ts`. */
  readonly holds: Float32Array;
}

export function loadMoves(buffer: ArrayBuffer): MoveSet {
  const { meta, arrays } = readPack(buffer), all = new Map<string, Move>();
  for (const m of meta.moves) {
    const part = (n: string) => arrays[`${m.key}.${n}`];
    all.set(m.key, { ...m, lies: m.part === 'full' && part('root')[m.frames * 3 - 2] < LYING, stays: STAYS.has(m.id), travel: part('travel'), rot: part('rot'), root: part('root'), curl: part('curl'), contact: part('contact'), fingers: arrays.fingers } as Move);
  }
  const key = (id: string, track: Track) => (track === 'self' ? id : `${id}.${track}`);
  return {
    grips: arrays.grips as Float32Array, clear: arrays.clear as Float32Array, strikes: arrays.strikes as Float32Array, holds: arrays.holds as Float32Array,
    has: (id, track = 'self') => all.has(key(id, track)),
    get(id, track = 'self') {
      const move = all.get(key(id, track));
      if (!move) throw new Error(`There is no move called ${key(id, track)}`);
      return move;
    },
  };
}

/** Hips this low at the end mean that the player lies there, metres. */
const LYING = 0.4;
/** In a scrum they hold on until the ball is out, however long that takes. */
const STAYS: ReadonlySet<string> = new Set(['scrumBind', 'scrumDrive', 'packBind', 'packDrive']);

/** Curl beyond which fingers dig into the palm. The scale of `Move.curl`. */
export const FULL_CURL = 1.4;

/** Reads the move at `t` seconds for the listed bones. Before the start and after the end, it holds still. */
export function sampleMove(move: Move, t: number, bones: readonly number[], rot: Floats, root: Floats): void {
  const last = move.frames - 1, at = Math.min(last, Math.max(0, t * MOVE_FPS)), a = Math.floor(at), b = Math.min(last, a + 1), u = at - a;
  const M = MOVE_BONES.length;
  for (let k = 0; k < bones.length; k++) {
    const i = bones[k], slot = SLOT[i], finger = FINGER[i];
    if (slot >= 0) blendShorts(rot, i * 4, move.rot, (a * M + slot) * 4, (b * M + slot) * 4, u);
    else if (finger >= 0) {
      const side = i > BONE.handR ? 1 : 0, f = finger * 4, { fingers, curl } = move;
      const bend = (curl[a * 2 + side] * (1 - u) + curl[b * 2 + side] * u) / 255 * FULL_CURL;
      qAxis(rot, i * 4, fingers[f], fingers[f + 1], fingers[f + 2], fingers[f + 3] * bend);
    } else { rot[i * 4] = 0; rot[i * 4 + 1] = 0; rot[i * 4 + 2] = 0; rot[i * 4 + 3] = 1; }
  }
  for (let c = 0; c < 3; c++) root[c] = move.root[a * 3 + c] * (1 - u) + move.root[b * 3 + c] * u;
}

const pair = new Float64Array(8);
function blendShorts(out: Floats, o: number, from: Int16Array, i: number, j: number, u: number): void {
  for (let c = 0; c < 4; c++) { pair[c] = from[i + c] / 32767; pair[4 + c] = from[j + c] / 32767; }
  qBlend(out, o, pair, 0, pair, 4, u);
}
