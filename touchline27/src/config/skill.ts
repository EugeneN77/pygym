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
  /** Added to every chance of a tackle by an opponent. */
  tackling: number;
  /** Typical error of the moment at which they kick at goal, seconds. */
  goalKickError: number;
}

export const SKILL: Readonly<Record<Difficulty, Readonly<Skill>>> = Object.freeze({
  easy: Object.freeze({ offloadWindow: 0.630, firstPass: 0.790, pace: 0.90, reaction: 0.55, interceptReach: 0.6, ruckSupport: 0.75, tackling: -0.22, goalKickError: 0.25 }),
  medium: Object.freeze({ offloadWindow: 0.589, firstPass: 0.665, pace: 0.92, reaction: 0.45, interceptReach: 0.8, ruckSupport: 0.85, tackling: -0.17, goalKickError: 0.19 }),
  hard: Object.freeze({ offloadWindow: 0.548, firstPass: 0.540, pace: 0.94, reaction: 0.36, interceptReach: 1.0, ruckSupport: 0.95, tackling: -0.12, goalKickError: 0.14 }),
  expert: Object.freeze({ offloadWindow: 0.507, firstPass: 0.415, pace: 0.95, reaction: 0.30, interceptReach: 1.15, ruckSupport: 1.00, tackling: -0.09, goalKickError: 0.095 }),
});
