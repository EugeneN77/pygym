import { defineConfig } from './define';

/** Where the referee stands and how they run. Metres, seconds, m/s. `Ahead` is the way that play goes. */
export const referee = defineConfig('referee', {
  openBeside: 8.5, openAhead: 3, tackleBeside: 6.5, ruckBeside: 5.5, ruckAhead: 0.8,
  /** Beside a scrum, beyond the end of a lineout, beside the mark of a tap, beside whoever starts play with a kick, and back from there. */
  scrum: 4.2, lineout: 3.2, tap: 4.5, kickOff: 4.6, behind: -0.6,
  /** Beside and behind a ball that is about to be kicked at goal. */
  shotBeside: 5.5, shotBehind: 1.2,
  /** Beside a try and a little up the screen from it, where the camera has both, and how long after it the arm goes up. */
  tryBeside: 2.8, tryBeyond: 1.5, tryAfter: 0.5,
  /** Goes to the other side of a ball that is this near to the touchline on their own. */
  squeezed: 6,
  fastest: 7.8, speedUp: 6.5, brake: 8, gives: 14, turning: 6,
  /** Seconds in which they would like to be where they should, and the ground that is not worth a step, to stop and to go. */
  hurry: 0.7, stops: 0.5, goes: 2.2,
  /** Faces the ball below this speed, and the way they run above the other. */
  sidles: 2.2, runs: 3,
  /** Room left to others, how far ahead they see somebody coming, and the least there ever is. */
  room: 1.9, roomBall: 4.6, sees: 1.2, least: 0.75,
  /** Share of being held up that slows them down instead of sending them round, and seconds that they think ahead of the ball. */
  yields: 0.35, foresees: 0.7,
  /** Never further outside the lines. */
  outside: 1.5,
  /** From when everybody is in place until the arm goes up for the side whose ball it is. */
  award: 0.2,
  /** From the whistle until they draw the box for the TMO, from the decision until they show it, and for how long they stand still after it. */
  calls: 0.45, tells: 0.15, stands: 2.7,
}, {
  openBeside: [4, 14], openAhead: [-6, 10], tackleBeside: [3, 12], ruckBeside: [3, 12], ruckAhead: [-4, 6], scrum: [2.5, 10], lineout: [1, 10], tap: [2, 10], kickOff: [2, 15], behind: [-3, 8], shotBeside: [3, 12], shotBehind: [0, 8], tryBeside: [2, 8], tryBeyond: [-5, 5], tryAfter: [0, 0.9],
  squeezed: [0, 20], fastest: [5, 8], speedUp: [2, 12], brake: [3, 15], gives: [4, 30], turning: [2, 20], hurry: [0.2, 3], stops: [0.1, 2], goes: [0.5, 6], sidles: [0, 5], runs: [0.5, 6], room: [0.8, 4], roomBall: [1, 8], sees: [0.3, 3], least: [0.5, 1.5], yields: [0, 1], foresees: [0, 2], outside: [0, 2], award: [0, 1.5], calls: [0, 1], tells: [0, 1], stands: [0, 4],
});
