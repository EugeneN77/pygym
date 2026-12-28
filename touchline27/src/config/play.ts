import { defineConfig } from './define';

/** Running. Metres, seconds, degrees. */
export const running = defineConfig('running', {
  /** Top speed is this × (slow + byPace × Pace), m/s. */
  fastest: 9.0, slow: 0.70, byPace: 0.0037,
  /** Speeding up from standing, braking, and turning, m/s². */
  speedUp: 6, brake: 7.5, grip: 8,
  /** A turn over this many degrees above this speed plants a foot for this long. */
  cutAngle: 50, cutSpeed: 5, cutTime: 0.22,
  /** Shares of speed that a cut costs: at cutAngle, and what a turn right round adds. */
  cutCost: 0.2, cutCostMore: 0.55,
  /** How much better than usual a planted foot grips. */
  cutGrip: 4.5,
  /** Below this speed players face what they look at instead of the way they go, m/s. */
  shuffle: 2.5,
  /** How fast they turn their body, radians a second. */
  turning: 9,
  /** Room between two bodies, and between a runner and somebody on the ground. */
  room: 0.62, roomDown: 0.5,
  /** What being spent costs at top speed, and seconds of sprinting until it is so, and of rest until it is over. */
  tiredCost: 0.08, tires: 90, rests: 70,
  /** A stick pushed less than this does nothing. */
  deadZone: 0.12,
}, {
  fastest: [7, 11], slow: [0.4, 1], byPace: [0, 0.01], speedUp: [2, 12], brake: [3, 15], grip: [3, 20], cutAngle: [20, 90], cutSpeed: [2, 9], cutTime: [0.1, 0.5],
  cutCost: [0, 0.6], cutCostMore: [0, 0.8], cutGrip: [1, 10], shuffle: [0, 5], turning: [2, 20], room: [0.4, 1.2], roomDown: [0.2, 1], tiredCost: [0, 0.4], tires: [10, 600], rests: [10, 600], deadZone: [0, 0.4],
});

/** The ball in the air, on the turf and in the hands. Metres and seconds. */
export const handling = defineConfig('handling', {
  gravity: 9.81,
  /** Shares of its speed that a bounce keeps, and how far a later bounce throws it aside, as a share of its speed. */
  bounceUp: 0.42, bounceOn: 0.51, hop: 0.45,
  /** Height of the middle of a ball that lies on its side. */
  lies: 0.095,
  /** What the grass takes from a rolling ball, m/s², and the upward speed below which it no longer bounces. */
  rolls: 3.2, settles: 0.9,
  /** How near a ball has to be to pick it up, how high up hands go for it, and how long it takes. */
  reach: 0.9, high: 2.3, pickUp: 0.25,
  /** How fast somebody on the ground lays it back, m/s. */
  lays: 2.5,
  /** Where a carrier holds it: ahead, to the right, and up. */
  holdAhead: 0.2, holdRight: 0.16, holdHeight: 1.05,
}, {
  gravity: [9, 10.5], bounceUp: [0, 0.9], bounceOn: [0, 1], hop: [0, 1], lies: [0.05, 0.2], rolls: [0.5, 10], settles: [0.1, 3], reach: [0.3, 2], high: [1.5, 3], pickUp: [0.05, 1], lays: [0.5, 8],
  holdAhead: [0, 0.5], holdRight: [0, 0.4], holdHeight: [0.7, 1.4],
});

/** Passing and catching. Metres and seconds. */
export const passes = defineConfig('passes', {
  /** Flight time: this, and this much for every metre. */
  flight: 0.18, perMetre: 0.05,
  /** From here on a pass is long and takes the long wind-up. */
  long: 10,
  /** Shares of its flight between which it can be intercepted. */
  openFrom: 0.15, openTo: 0.94,
  /** How far from the ball the user's own players still get a hand to it. */
  interceptReach: 1.2,
  /** How far off a receiver still takes it, and how fast it bends towards one who changes their run, m/s. */
  catchReach: 1.3, bends: 5,
  /** How high it rises above a straight line for every second in the air. */
  arc: 0.55,
}, {
  flight: [0.05, 1], perMetre: [0.02, 0.2], long: [5, 15], openFrom: [0, 0.5], openTo: [0.5, 1], interceptReach: [0.3, 3], catchReach: [0.5, 3], bends: [0, 12], arc: [0, 2],
});

/** Tackling. Metres, seconds, shares. */
export const tackles = defineConfig('tackles', {
  /** How near a carrier has to come to somebody who just stands there, and how much further a tap of Tackle reaches. */
  reach: 1.1, reachMore: 0.5,
  /** Chance of a tackle by somebody rated 70 at 5 m/s, and what each point of rating and each m/s of the carrier changes. */
  base: 0.80, byRating: 0.005, bySpeed: 0.022,
  /** What it is worth to go straight at the carrier instead of across, and what the last of the reach costs. */
  square: 0.16, stretch: 0.12,
  /** Nobody is certain, and nobody is without hope. */
  least: 0.35, most: 0.95,
  /** Seconds that somebody lies still before they begin to rise. */
  lies: 0.3,
  /** How far a carrier who beats a tackler gets to the side, in how long, and the share of speed they keep. */
  sidestep: 1.15, cut: 0.9, spin: 0.6, dodgeTime: 0.36, keepsStep: 0.92, keepsSpin: 0.8, keepsFend: 0.86,
}, {
  reach: [0.7, 2], reachMore: [0, 1.5], base: [0.3, 1], byRating: [0, 0.02], bySpeed: [0, 0.1], square: [0, 0.5], stretch: [0, 0.5], least: [0, 0.6], most: [0.6, 1],
  lies: [0, 2], sidestep: [0, 2], cut: [0, 2], spin: [0, 2], dodgeTime: [0.2, 1], keepsStep: [0.4, 1], keepsSpin: [0.4, 1], keepsFend: [0.4, 1],
});

/** Rucks. Metres, seconds, shares. */
export const rucks = defineConfig('rucks', {
  /** Chance to keep the ball when nothing speaks for either side, and what strength and a dominant tackle change. */
  keep: 0.80, byStrength: 0.22, byTackle: 0.10, least: 0.10, most: 0.97,
  /** Somebody who arrives at once is worth this much, and less by one for every second. And what a tap is worth. */
  arrival: 1.6, tap: 0.35,
  /** How many of each side come without being called, and from how far. */
  attackers: 2, defenders: 1, from: 16,
  /** A scrum-half this much further away than the nearest player leaves the ball to them. */
  halfLater: 12,
  /** Somebody this close to their place takes it. */
  takes: 0.6,
  /** Support that gets there within this many seconds is waited for. */
  waits: 0.6,
}, {
  keep: [0.3, 1], byStrength: [0, 1], byTackle: [0, 0.5], least: [0, 0.4], most: [0.6, 1], arrival: [0.5, 3], tap: [0, 1.5], attackers: [0, 3], defenders: [0, 3], from: [4, 40], halfLater: [0, 40], takes: [0.2, 1.2], waits: [0, 1.5],
});
