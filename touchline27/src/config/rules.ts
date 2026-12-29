import { defineConfig } from './define';

/** Metres. Halfway is z = 0, the middle of the pitch is x = 0. */
export const PITCH = Object.freeze({ halfLength: 50, halfWidth: 34, inGoal: 7, twentyTwo: 28 });
export const POSTS = Object.freeze({ gap: 5.6, crossbar: 3.0, height: 16 });

/** What is the same in both formats, in points, seconds and metres. `LAWS` has the rest. */
export const rules = defineConfig('rules', {
  tryPoints: 5,
  conversionPoints: 2,
  penaltyPoints: 3,
  /** How far in front of the goal line a conversion is taken. */
  conversionFrom: 25,
  /** Play stands still this long after a try, and between the halves. */
  tryPause: 2.5,
  halfTimePause: 3,
  /** A kick-off has to go this far, and the other side stands this far back. */
  tenMetres: 10,
  /** Scrums and lineouts are never closer than this to a goal line or, for scrums, to a touchline. */
  fiveMetres: 5,
  /** A pass goes to somebody nearer than this, and further across than this. */
  passReach: 15, passAcross: 0.85,
  /** And how far a pass goes that skips the nearest of them. */
  skipReach: 24,
  /** Secure or Steal counts for this long. */
  ruckCommit: 1.48,
  /** Height above which, and distance from the middle of the posts within which, a kick at goal is good. */
  goalHeight: 3.1, goalWidth: 2.72,
  /** Somebody tackled this close to the line while driving at it still scores. */
  tackledShort: 0.6,
  /** An opponent who has run this far with the ball puts everybody onside. */
  onsideRun: 5,
  /** So long after time, seconds, a half also ends when the side in front wins the ball in a ruck. They would only have to kick it out. */
  longEnough: 60,
}, {
  tryPoints: [1, 10], conversionPoints: [1, 5], penaltyPoints: [1, 5], conversionFrom: [10, 45], tryPause: [1, 10], halfTimePause: [1, 30],
  tenMetres: [5, 20], fiveMetres: [3, 10], passReach: [5, 30], skipReach: [10, 40], passAcross: [0, 3], ruckCommit: [0.2, 5],
  goalHeight: [3, 5], goalWidth: [1, 2.8], tackledShort: [0, 2], onsideRun: [1, 20], longEnough: [0, 600],
});
