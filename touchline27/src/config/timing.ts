import { defineConfig } from './define';

/** Durations that the animation and the rules must agree on, in seconds. */
export const timing = defineConfig('timing', {
  /** Two bodies are brought into exact alignment over this time. */
  align: 0.15,
  /** From the hit until the pair goes to ground. */
  fallAfter: 0.35,
  /** From the start of the kicking move to boot on ball. */
  dropKick: 0.650,
  punt: 0.416,
  followThrough: 0.460,
  /** A mistimed tackle or interception, and how long the player is locked out after it starts. */
  tackle: 0.49, tackleLock: 1.04,
  intercept: 0.74, interceptLock: 0.87,
  /** From the start of a pass until the ball leaves the fingertips. Long is 10 m or more. */
  passShort: 0.12, passLong: 0.20,
  /** The scrum-half digs the ball out of a ruck: hands on it, and gone. Somebody who runs picks it up. */
  digGather: 0.26, dig: 0.52, pickUp: 0.36,
  /** From having the ball until the player stands upright enough to kick it. */
  upright: 0.25,
  /** From the first reach until the hands close on a kick. */
  catch: 0.3,
  /** From crossing the line until the ball is on the turf: diving, and bending down. */
  dive: 0.55, touchDown: 0.6,
  /** From lying still to standing. */
  getUpFront: 1.3, getUpBack: 1.6, getUpSide: 1.6,
}, {
  align: [0.05, 0.4], fallAfter: [0.15, 1], dropKick: [0.3, 1.2], punt: [0.2, 1], followThrough: [0.2, 1],
  tackle: [0.2, 1.5], tackleLock: [0.2, 3], intercept: [0.2, 1.5], interceptLock: [0.2, 3],
  passShort: [0.04, 0.5], passLong: [0.08, 0.6], digGather: [0.1, 0.6], dig: [0.2, 1.2], pickUp: [0.1, 1], upright: [0, 1], catch: [0.1, 1], dive: [0.2, 1.5], touchDown: [0.2, 1.5], getUpFront: [0.6, 4], getUpBack: [0.6, 4], getUpSide: [0.6, 4],
});
