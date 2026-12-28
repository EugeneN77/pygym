/** What makes opponents better or worse. The user's own team-mates always play at medium. */
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface Skill {
  /** The user's time to offload, and how long the opponents hold on before their first pass, seconds. */
  offloadWindow: number;
  firstPass: number;
  /** Factor on top speed. */
  pace: number;
  /** Seconds between two decisions. */
  reaction: number;
  /** How far from the path of a pass they still get a hand to it, metres. */
  interceptReach: number;
  /** Factor on what every arrival at a ruck is worth. */
  ruckSupport: number;
  /** Typical error of the moment at which they kick at goal, seconds. */
  goalKickError: number;
}

export const SKILL: Readonly<Record<Difficulty, Readonly<Skill>>> = Object.freeze({
  easy: Object.freeze({ offloadWindow: 0.630, firstPass: 0.790, pace: 0.94, reaction: 0.45, interceptReach: 0.6, ruckSupport: 0.85, goalKickError: 0.16 }),
  medium: Object.freeze({ offloadWindow: 0.589, firstPass: 0.665, pace: 0.97, reaction: 0.35, interceptReach: 0.8, ruckSupport: 1.0, goalKickError: 0.12 }),
  hard: Object.freeze({ offloadWindow: 0.548, firstPass: 0.540, pace: 1.00, reaction: 0.26, interceptReach: 1.0, ruckSupport: 1.1, goalKickError: 0.085 }),
  expert: Object.freeze({ offloadWindow: 0.507, firstPass: 0.415, pace: 1.02, reaction: 0.18, interceptReach: 1.15, ruckSupport: 1.2, goalKickError: 0.055 }),
});
