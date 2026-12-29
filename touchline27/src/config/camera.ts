import { defineConfig } from './define';

/** What the player watches from: a cable behind their side, or a drone high above it. */
export type View = 'tv' | 'drone';

/** The television camera behind the user's side. Metres, seconds, degrees. */
export const cameras = defineConfig('cameras', {
  /** Height, distance behind the play, how far to the right of it, and height of the picture. As in the shot `behindCarrier`. */
  up: 5.2, back: 11.5, right: 0.8, fov: 40,
  /** The highest and furthest back that it goes for a high ball or a wide gap. */
  upMost: 13, backMost: 24,
  /** Height of the picture at most when a ball is high above the user's player. */
  highFov: 58,
  /** How far behind the play it trails, and how fast it turns to look at it, seconds. */
  trails: 0.45, turns: 0.22,
  /** Fastest it goes, m/s, and speeds up or brakes, m/s². */
  fastest: 16.5, sharpest: 40,
  /** It looks this far ahead of whoever has the ball. */
  ahead: 5,
  /** Share of the way across that it goes with the play, so that one sees more of the pitch than the touchline. */
  across: 0.92,
  /** Everybody within this distance of the ball should be in the picture. */
  near: 8,
  /** Over the kicking shoulder: behind, and behind a ball on the tee, to which the kicker has a run-up, to the right, up, and height of the picture. */
  kickBack: 7.4, teeBack: 11.2, kickRight: 1.3, kickUp: 2.7, kickFov: 42,
  /** Height, and height of the picture, behind the posts at which an opponent kicks. */
  goalUp: 4.4, goalFov: 30,
  /** At a scrum of eight: height, behind it, towards the wide side, and height of the picture. */
  scrumUp: 4.3, scrumBack: 9.6, scrumSide: 4.2, scrumFov: 31,
  /** At a full lineout: height, behind it, how far from the touchline, the middle of what it looks at from there, and height of the picture. */
  lineUp: 3.7, lineBack: 13.5, lineIn: 9, lineLooks: 6.2, lineFov: 36,
  /** For a try: height, distance, to the side, for how long, and height of the picture. */
  tryUp: 1.1, tryBack: 5.4, trySide: 2.7, tryTime: 2.5, tryFov: 36,
  /** The drone: height, how far behind the play, how far ahead of the ball it looks, height of the picture, and the share of the way across that it goes along. */
  droneUp: 17.5, droneBack: 13.5, droneAhead: 3, droneFov: 41, droneAcross: 0.85,
  /** How much length and width of the pitch fit in from there with room to spare, how far it rises at most for more than that, and the fastest it goes, m/s. */
  droneShows: 19, droneSpans: 24, droneMore: 22, droneFastest: 27,
  /** What a heavy hit shakes it by at most and for how long, and how far it always sways. */
  shake: 0.12, shakes: 0.4, sway: 0.13,
}, {
  up: [2, 12], back: [5, 20], right: [-3, 3], fov: [25, 60], upMost: [5, 20], backMost: [12, 40], highFov: [40, 75], trails: [0.1, 1.5], turns: [0.05, 1], fastest: [8, 18], sharpest: [10, 45], ahead: [0, 15], across: [0.5, 1], near: [0, 25],
  kickBack: [4, 15], teeBack: [6, 18], kickRight: [0, 3], kickUp: [1.2, 6], kickFov: [25, 60], goalUp: [2, 12], goalFov: [15, 60], scrumUp: [2, 12], scrumBack: [5, 20], scrumSide: [0, 10], scrumFov: [20, 60], lineUp: [2, 12], lineBack: [6, 25], lineIn: [0, 20], lineLooks: [0, 15], lineFov: [20, 60],
  droneUp: [10, 45], droneBack: [6, 45], droneAhead: [0, 15], droneFov: [20, 60], droneAcross: [0.4, 1], droneShows: [10, 60], droneSpans: [10, 80], droneMore: [0, 30], droneFastest: [15, 40], tryUp: [1, 4], tryBack: [3, 12], trySide: [0, 6], tryTime: [0, 6], tryFov: [20, 60], shake: [0, 0.12], shakes: [0.1, 1], sway: [0, 0.15],
});
