/** Films every match as it is drawn, and shows again what the TMO wants to see, and every try. */
import { BONE } from '../anim/skeleton';
import type { Animator } from '../anim/animator';
import { playbackOf, SHOTS, type Playback, type Subject } from '../config/tmo';
import { createReplayCamera, type ReplayCamera } from '../render/replayCamera';
import { STEP } from '../sim/match';
import { showing } from '../sim/review';
import type { MatchState, Review, Scored } from '../sim/types';
import type { StadiumPlan } from '../world/stadiumPlan';
import { createFootage, type Footage } from './footage';

export interface Replay {
  readonly footage: Footage; readonly camera: ReplayCamera;
  /** Where everybody is in it, for choosing how finely they are drawn. */
  readonly places: readonly { x: number; z: number }[];
  /** Which moment of it is on screen. */
  readonly now: Playback;
  /** Sets everything to what a replay shows in this picture, `blend` of the way from one step of the rules to the next. False when there is nothing to show: no replay runs, or nobody filmed it. */
  show(state: MatchState, blend: number): boolean;
  /** Films this picture. What a review or a try is about stays until it is over. */
  keep(state: MatchState, time: number, from: Animator, levels: ArrayLike<number>, ball: ArrayLike<number>, cut: boolean): void;
}
/** Seconds that are filmed beyond the last one that is shown. */
const MORE = 0.1, lastOf = (what: Subject): number => Math.max(SHOTS[what][0].to, SHOTS[what][1].to) + MORE;

/** `film` is that of another picture of the same match. */
export function createReplay(plan: StadiumPlan, count: number, film?: Footage): Replay {
  const footage = film ?? createFootage(count), camera = createReplayCamera(plan), places = Array.from({ length: count }, () => ({ x: 0, z: 0 })), joint = new Float32Array(3), now: Playback = { shot: 0, time: 0, frozen: false, speed: 0, share: 0 }; let begun: Review | Scored | null = null;
  return {
    footage, camera, places, now,
    show(state, blend) {
      const on = showing(state); if (!on || !footage.covers(on.at)) return false;
      const { what, player, other, at, time } = on, it = state.review ?? state.scored; if (begun !== it) { begun = it; camera.begin({ what, player, other, at }, footage); }
      playbackOf(what, time - (1 - blend) * STEP, now); footage.show(at + now.time, at); camera.update(now);
      for (let i = 0; i < count; i++) { footage.still.jointWorld(i, BONE.pelvis, joint); places[i].x = joint[0]; places[i].z = joint[2]; }
      return true;
    },
    keep({ review, scored }, time, from, levels, ball, cut) { if (review ? time <= review.at + lastOf(review.what) : !scored || scored.given || time <= scored.at + lastOf('try')) footage.keep(time, from, levels, ball, cut); },
  };
}
