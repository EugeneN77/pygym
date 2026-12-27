import { defineConfig } from './define';

/** How long the old movement takes to fade into the new one, in seconds. */
export const blend = defineConfig('anim.blend', { run: 0.20, ball: 0.12, contact: 0.08, getUp: 0.30 }, {
  run: [0.02, 1], ball: [0.02, 1], contact: [0.02, 1], getUp: [0.02, 1],
});

export const anim = defineConfig('anim', {
  /** Steepest lean into a turn or acceleration, degrees. */
  maxLeanDeg: 35,
  /** Steepest lean backwards when braking, degrees. */
  maxBrakeLeanDeg: 12,
  /** Seconds the body takes to follow a change of lean. */
  leanTime: 0.12,
  /** Share of the lean the neck and head take back out, so the eyes stay level. 0–1. */
  headLevel: 0.5,
  /** Hold a planted foot still on the turf. */
  footLock: true,
  /** Seconds a foot takes to let go of the turf. */
  footRelease: 0.08,
  /** Seconds and height (metres) of the small step taken when standing feet need to move. */
  stepTime: 0.28,
  stepHeight: 0.07,
  /** Fraction each player's rhythm may differ from the average. */
  rhythmSpread: 0.06,
  /** Most each player's elbows and shoulders differ from the average, degrees. */
  armSpreadDeg: 7,
  /** How far shirt and shorts swing. 0 is stiff, 1 is natural. */
  clothSwing: 1.0,
  /** How hard a falling player holds the pose of the fall: 0 is limp, 1 is rigid. */
  fallStiffness: 0.6,
  /** Seconds after which a fall is over, whatever the body still does. */
  fallLimit: 1.5,
}, {
  maxLeanDeg: [0, 45], maxBrakeLeanDeg: [0, 30], leanTime: [0.01, 1], headLevel: [0, 1], footRelease: [0.02, 0.3],
  stepTime: [0.1, 1], stepHeight: [0, 0.3], rhythmSpread: [0, 0.15], armSpreadDeg: [0, 20], clothSwing: [0, 2],
  fallStiffness: [0, 1], fallLimit: [0.5, 5],
});
