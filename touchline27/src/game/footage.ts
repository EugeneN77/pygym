/** What the cameras saw a moment ago, for the TMO: everybody exactly as they were drawn. One block of memory holds it all, and nothing more is taken while it runs. */
import { BONE, BONES } from '../anim/skeleton';

/** Everybody's bones as they are drawn. */
export interface Posed { readonly count: number; readonly pose: Float32Array; jointWorld(agent: number, bone: number, out: Float32Array): void }
export interface Footage {
  /** Keeps the picture of this moment, in seconds of the match. `cut` says that everybody has been put somewhere else since the last one. */
  keep(time: number, from: Posed, levels: ArrayLike<number>, ball: ArrayLike<number>, cut: boolean): void;
  /** Whether a moment can be shown: something was kept around it. */
  covers(time: number): boolean;
  /** Sets `still`, `levels` and `ball` to a moment. It goes no further back or on than to the cuts around `about`, a moment that is covered. */
  show(time: number, about: number): void;
  readonly still: Posed;
  /** How coarsely each body was worked out then, and where the ball was, with its rotation. */
  readonly levels: Uint8Array; readonly ball: Float32Array;
  readonly bytes: number;
}

/** Pictures a second at most, and for how many seconds. A try needs the most: 2.9 before the ball is down, and what is filmed after it. */
const RATE = 60, SECONDS = 3.6, KEPT = Math.ceil(RATE * SECONDS);
/** Two pictures further apart than this have nothing to do with each other, seconds. */
const HOLE = 0.5;
/** Joints that shadows and cameras ask for. */
export const JOINTS: readonly number[] = [BONE.footL, BONE.toeL, BONE.footR, BONE.toeR, BONE.pelvis, BONE.spine4, BONE.head, BONE.upperArmL, BONE.foreArmL, BONE.handL, BONE.upperArmR, BONE.foreArmR, BONE.handR, BONE.calfL, BONE.calfR];
const PLACE = new Int8Array(BONES.length).fill(-1); JOINTS.forEach((bone, i) => { PLACE[bone] = i; });
const BALL = 7;

export function createFootage(count: number): Footage {
  const poses = count * BONES.length * 12, joints = count * JOINTS.length * 3, each = poses + joints + BALL;
  // The last picture of the block is the one that is shown.
  const all = new Float32Array(each * (KEPT + 1)), kinds = new Uint8Array(count * (KEPT + 1)), times = new Float64Array(KEPT).fill(NaN), cuts = new Uint8Array(KEPT), spare = new Float32Array(3);
  let last = -1, used = 0;
  const shown = each * KEPT, pose = all.subarray(shown, shown + poses), ball = all.subarray(shown + poses + joints, shown + each), levels = kinds.subarray(count * KEPT);
  /** The picture so many before the last. */
  const nth = (back: number): number => (last - back + KEPT) % KEPT;
  /** The last picture that is not later than this, counted back from the last. −1 if all of them are. */
  const before = (time: number): number => { for (let k = 0; k < used; k++) if (times[nth(k)] <= time) return k; return -1; };
  return {
    levels, ball, bytes: all.byteLength + kinds.byteLength,
    still: { count, pose, jointWorld(agent, bone, out) { const k = shown + poses + (agent * JOINTS.length + PLACE[bone]) * 3; out[0] = all[k]; out[1] = all[k + 1]; out[2] = all[k + 2]; } },
    keep(time, from, kind, at, cut) {
      const gap = used ? time - times[last] : Infinity; if (gap <= 0) { if (gap === 0) return; used = 0; }
      // A phone that draws faster than this skips some. A cut is never skipped.
      if (!cut && gap < 1 / RATE - 1e-3) return;
      last = (last + 1) % KEPT; used = Math.min(KEPT, used + 1); const k = last * each;
      times[last] = time; cuts[last] = cut || gap > HOLE ? 1 : 0; all.set(from.pose, k);
      for (let i = 0, to = k + poses; i < count; i++) for (let j = 0; j < JOINTS.length; j++, to += 3) { from.jointWorld(i, JOINTS[j], spare); all[to] = spare[0]; all[to + 1] = spare[1]; all[to + 2] = spare[2]; }
      for (let c = 0; c < BALL; c++) all[k + poses + joints + c] = at[c];
      for (let i = 0; i < count; i++) kinds[last * count + i] = kind[i];
    },
    covers(time) { const k = before(time); return k >= 0 && time - times[nth(k)] <= HOLE; },
    show(time, about) {
      // As far back as `about` goes without a cut, and as far on.
      const middle = before(about); let first = middle, end = middle; while (first < used - 1 && !cuts[nth(first)]) first++; while (end > 0 && !cuts[nth(end - 1)]) end--;
      const at = before(time), k = at < 0 || at > first ? first : Math.max(at, end), a = nth(k), b = k > end ? nth(k - 1) : a, share = a === b ? 0 : Math.min(1, Math.max(0, (time - times[a]) / (times[b] - times[a]))), from = a * each, to = b * each;
      for (let n = 0; n < each; n++) all[shown + n] = all[from + n] + (all[to + n] - all[from + n]) * share;
      // A rotation and its opposite are the same, and halfway between those there is none.
      const q = poses + joints + 3; let dot = 0; for (let c = 0; c < 4; c++) dot += all[from + q + c] * all[to + q + c];
      if (dot < 0) for (let c = 0; c < 4; c++) all[shown + q + c] = all[from + q + c] * (1 - share) - all[to + q + c] * share;
      let long = 0; for (let c = 0; c < 4; c++) long += all[shown + q + c] ** 2; long = Math.sqrt(long) || 1; for (let c = 0; c < 4; c++) all[shown + q + c] /= long;
      for (let i = 0; i < count; i++) levels[i] = Math.max(kinds[a * count + i], kinds[b * count + i]);
    },
  };
}
