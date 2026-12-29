/** What makes opponents better or worse. The user's own team-mates always play the same. */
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

/** The user's team-mates, and both sides when the computer plays itself. */
export const MATES: Readonly<Skill> = Object.freeze({ offloadWindow: 0.589, firstPass: 0.665, pace: 0.99, reaction: 0.30, interceptReach: 0.8, ruckSupport: 1.00, tackling: 0, goalKickError: 0.19 });

export const SKILL: Readonly<Record<Difficulty, Readonly<Skill>>> = Object.freeze({
  easy: Object.freeze({ offloadWindow: 0.630, firstPass: 0.790, pace: 0.95, reaction: 0.42, interceptReach: 0.6, ruckSupport: 0.90, tackling: -0.05, goalKickError: 0.25 }),
  medium: Object.freeze({ offloadWindow: 0.548, firstPass: 0.540, pace: 1.01, reaction: 0.22, interceptReach: 1.0, ruckSupport: 1.10, tackling: 0.06, goalKickError: 0.14 }),
  hard: Object.freeze({ offloadWindow: 0.507, firstPass: 0.415, pace: 1.03, reaction: 0.16, interceptReach: 1.15, ruckSupport: 1.20, tackling: 0.10, goalKickError: 0.095 }),
  expert: Object.freeze({ offloadWindow: 0.466, firstPass: 0.290, pace: 1.05, reaction: 0.12, interceptReach: 1.3, ruckSupport: 1.30, tackling: 0.14, goalKickError: 0.07 }),
});

/** How far the players of a country fall short of the ratings in `squads.ts`: so much for every point in the ranking that it has less than South Africa. */
export const strength = { best: 89.2, pace: 0.36, tackle: 0.6, kicks: 0.35, least: 30 };
