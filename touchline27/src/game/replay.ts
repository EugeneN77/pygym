/** The TMO's screen: films every match as it is drawn, and shows what the referee wants to see again. */
import { BONE } from '../anim/skeleton';
import type { Animator } from '../anim/animator';
import { playbackOf, SHOTS, type Playback } from '../config/tmo';
import { createReplayCamera, type ReplayCamera } from '../render/replayCamera';
import { STEP } from '../sim/match';
import { replayTime, stageOf } from '../sim/review';
import type { MatchState, Review } from '../sim/types';
import type { StadiumPlan } from '../world/stadiumPlan';
import { createFootage, type Footage } from './footage';

export interface Replay {
  readonly footage: Footage; readonly camera: ReplayCamera;
  /** Where everybody is in it, for choosing how finely they are drawn. */
  readonly places: readonly { x: number; z: number }[];
  /** Which moment of it is on screen. */
  readonly now: Playback;
  /** Sets everything to what the TMO looks at in this picture, `blend` of the way from one step of the rules to the next. False when there is nothing to show: no replay runs, or nobody filmed it. */
  show(state: MatchState, blend: number): boolean;
  /** Films this picture. What a review is about stays until it is over. */
  keep(state: MatchState, time: number, from: Animator, levels: ArrayLike<number>, ball: ArrayLike<number>, cut: boolean): void;
}
/** Seconds that are filmed beyond the last one that is shown. */
const MORE = 0.1;

/** `film` is that of another picture of the same match. */
export function createReplay(plan: StadiumPlan, count: number, film?: Footage): Replay {
  const footage = film ?? createFootage(count), camera = createReplayCamera(plan), places = Array.from({ length: count }, () => ({ x: 0, z: 0 })), joint = new Float32Array(3), now: Playback = { shot: 0, time: 0, frozen: false, speed: 0, share: 0 }; let begun: Review | null = null;
  return {
    footage, camera, places, now,
    show({ review }, blend) {
      if (!review || stageOf(review) !== 'replay' || !footage.covers(review.at)) return false;
      if (begun !== review) { begun = review; camera.begin(review, footage); }
      playbackOf(review.what, replayTime(review) - (1 - blend) * STEP, now); footage.show(review.at + now.time, review.at); camera.update(now);
      for (let i = 0; i < count; i++) { footage.still.jointWorld(i, BONE.pelvis, joint); places[i].x = joint[0]; places[i].z = joint[2]; }
      return true;
    },
    keep({ review }, time, from, levels, ball, cut) { if (!review || time <= review.at + SHOTS[review.what][0].to + MORE) footage.keep(time, from, levels, ball, cut); },
  };
}
