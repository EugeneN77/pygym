import { defineConfig } from './define';

/** How long the old movement takes to fade into the new one, in seconds. */
export const blend = defineConfig('anim.blend', { run: 0.20, ball: 0.12, contact: 0.08, getUp: 0.30 }, {
  run: [0.02, 1], ball: [0.02, 1], contact: [0.02, 1], getUp: [0.02, 1],
});

export const anim = defineConfig('anim', {
  /** Steepest lean into a turn or acceleration, degrees. */
  maxLeanDeg: 35,
  /** Hold a planted foot still on the turf. */
  footLock: true,
  /** Seconds a foot takes to let go of the turf. */
  footRelease: 0.08,
  /** Fraction each player's rhythm may differ from the average. */
  rhythmSpread: 0.06,
}, { maxLeanDeg: [0, 45], footRelease: [0.02, 0.3], rhythmSpread: [0, 0.15] });
