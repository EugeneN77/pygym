import { defineConfig } from './define';

/** The cameras of replays: one that shows all of it, one that shows what matters, and the TMO's on the referee. Metres, seconds, degrees. */
export const replays = defineConfig('replays', {
  /** The whole of it: distance, height, height of the picture, and how much of the way it goes along with the play. */
  wideAway: 8.6, wideUp: 3.1, wideFov: 31, wideFollows: 0.7,
  /** From close by. A tackle is seen from shoulder height, a ball that is put down from near the turf, and hands on the ball from in between. */
  nearAway: 3.7, nearFov: 30, neckUp: 1.95, groundUp: 0.75, handsUp: 1.35,
  /** A try: right beside whoever scores, and with them all the way, seen from the front so many degrees off their way. */
  runAway: 6.2, runUp: 1.5, runFov: 36, runOff: 40,
  /** What it follows is smoothed over this long. */
  steady: 0.3,
  /** The two of them look from at least this far apart, degrees. */
  apart: 50,
  /** How much more it is worth to see the two of them from the side than one behind the other. */
  sideOn: 1,
  /** Nobody is nearer to a camera than this. */
  room: 1.15,
  /** The referee: distance, height, what it looks at, height of the picture, seconds after the whistle at which it cuts to them, and for how long it stays there after a try. */
  refAway: 4.3, refUp: 1.8, refLooks: 1.38, refFov: 35, refAfter: 0.45, refTry: 1.7,
}, {
  wideAway: [5, 20], wideUp: [1, 8], wideFov: [15, 60], wideFollows: [0, 1], nearAway: [2, 8], nearFov: [15, 60], neckUp: [1, 3], groundUp: [0.3, 2], handsUp: [0.5, 3], runAway: [4, 12], runUp: [0.5, 4], runFov: [15, 60], runOff: [0, 90], steady: [0, 1], apart: [0, 120], sideOn: [0, 5], room: [0.6, 3], refAway: [2.5, 10], refUp: [1, 4], refLooks: [0.8, 2], refFov: [20, 60], refAfter: [0, 1.5], refTry: [0.5, 4],
});
