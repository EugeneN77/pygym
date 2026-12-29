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
  /** Factor on the speed of whoever has the ball. Without it nobody would ever be caught from behind. */
  carrying: 0.95,
  /** How far outside the playing area the boards are, and how hard somebody brakes in front of them, m/s². */
  boards: 2.7, stops: 9,
  /** A stick pushed less than this does nothing. The thumb's own dead zone, 12%, is taken off before that, in src/ui/input.ts. */
  deadZone: 0.02,
}, {
  fastest: [7, 11], slow: [0.4, 1], byPace: [0, 0.01], speedUp: [2, 12], brake: [3, 15], grip: [3, 20], cutAngle: [20, 90], cutSpeed: [2, 9], cutTime: [0.1, 0.5],
  cutCost: [0, 0.6], cutCostMore: [0, 0.8], cutGrip: [1, 10], shuffle: [0, 5], turning: [2, 20], room: [0.4, 1.2], roomDown: [0.2, 1], tiredCost: [0, 0.4], tires: [10, 600], rests: [10, 600], carrying: [0.8, 1], boards: [1, 6], stops: [5, 20], deadZone: [0, 0.4],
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
  /** How near a ball has to be to pick it up, how high up hands go for it. */
  reach: 0.9, high: 2.3,
  /** Middle of a ball as the hands close on it after a kick, at the highest and at the lowest, and what a tap of Catch in time adds to their reach. */
  catches: 1.45, catchesLow: 0.4, timed: 0.7,
  /** How fast somebody about to take the ball can shift to where it comes down, m/s, on top of their run. */
  shifts: 4.5,
  /** How fast somebody on the ground lays it back, and how fast the arms bring it in, m/s. */
  lays: 2.5, brings: 12,
  /** Where a carrier holds it: ahead, to the right, and up. */
  holdAhead: 0.2, holdRight: 0.16, holdHeight: 1.05,
}, {
  gravity: [9, 10.5], bounceUp: [0, 0.9], bounceOn: [0, 1], hop: [0, 1], lies: [0.05, 0.2], rolls: [0.5, 10], settles: [0.1, 3], reach: [0.3, 2], high: [1.5, 3], lays: [0.5, 8], brings: [3, 40], catches: [0.8, 2.2], catchesLow: [0.1, 0.8], timed: [0, 1.5], shifts: [1, 8],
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
  /** How far the user can change the run of a receiver while the ball is on its way, m/s. */
  strays: 2.5,
  /** Without the stick they run on for so long after they have caught it, seconds. */
  runsOn: 0.4,
  /** They are helped towards a ball on the ground that they can get to within this time, seconds. */
  helps: 1,
  /** How high it rises above a straight line for every second in the air. */
  arc: 0.55,
}, {
  flight: [0.05, 1], perMetre: [0.02, 0.2], long: [5, 15], openFrom: [0, 0.5], openTo: [0.5, 1], interceptReach: [0.3, 3], catchReach: [0.5, 3], bends: [0, 12], strays: [0, 10], runsOn: [0, 1.5], helps: [0, 3], arc: [0, 2],
});

/** Tackling. Metres, seconds, shares. */
export const tackles = defineConfig('tackles', {
  /** How near a carrier has to come to somebody who just stands there, and how much further a tap of Tackle reaches. */
  reach: 1.1, reachMore: 0.5,
  /** Chance of a tackle by somebody rated 70 at 5 m/s, and what each point of rating and each m/s of the carrier changes. */
  base: 0.97, byRating: 0.007, bySpeed: 0.022,
  /** What it is worth to meet the carrier instead of reaching for them as they go past, and what the last of the reach costs. */
  square: 0.16, stretch: 0.12,
  /** Tackle may be pressed this long before the carrier is in reach, seconds. What good timing is worth to the user, and what it costs them to just run into somebody. */
  early: 0.25, timed: 0.14, passive: 0.18,
  /** Nobody is certain, and nobody is without hope. */
  least: 0.35, most: 0.95,
  /** In Fifteens every chance is so much better, up to this: there is always help near. */
  moreXV: 0.08, mostXV: 0.985,
  /** What it costs a user in Fifteens to just run into somebody. */
  passiveXV: 0.35,
  /** Seconds that somebody lies still before they begin to rise. */
  lies: 0.3,
  /** The fastest that a tackler is pulled to their place in the tackle, m/s. */
  lunge: 15.6,
  /** How far a carrier who beats a tackler gets to the side, in how long, and the share of speed they keep. */
  sidestep: 1.15, cut: 0.9, spin: 0.6, dodgeTime: 0.36, keepsStep: 0.92, keepsSpin: 0.8, keepsFend: 0.86,
}, {
  reach: [0.7, 2], reachMore: [0, 1.5], base: [0.3, 1], byRating: [0, 0.02], bySpeed: [0, 0.1], square: [0, 0.5], stretch: [0, 0.5], early: [0, 0.6], timed: [0, 0.4], passive: [0, 0.5], least: [0, 0.6], most: [0.6, 1],
  moreXV: [0, 0.3], mostXV: [0.6, 1], passiveXV: [0, 0.6], lies: [0, 2], lunge: [8, 18], sidestep: [0, 2], cut: [0, 2], spin: [0, 2], dodgeTime: [0.2, 1], keepsStep: [0.4, 1], keepsSpin: [0.4, 1], keepsFend: [0.4, 1],
});

/** Rucks. Metres, seconds, shares. */
export const rucks = defineConfig('rucks', {
  /** Chance to keep the ball when nothing speaks for either side, and what strength and a dominant tackle change. */
  keep: 0.9, keepXV: 1.15, byStrength: 0.22, byTackle: 0.10, least: 0.10, most: 0.97,
  /** Somebody who arrives at once is worth this much, and less by one for every second. And what a tap is worth. */
  arrival: 1.6, tap: 0.35,
  /** How many of each side come without being called, and from how far. */
  attackers: 2, defenders: 1, from: 16,
  /** A scrum-half this much further away than the nearest player leaves the ball to them. */
  halfLater: 8, halfLaterXV: 16,
  /** In Fifteens a back this much nearer than a forward leaves the ruck to them. */
  backsLater: 7,
  /** Somebody this close to their place takes it. */
  takes: 0.6,
  /** Whoever has won it for the other side bends down for it this far away. */
  bends: 0.55,
  /** Whoever fetches the ball from the front runs past this far beside the middle. */
  round: 1.6,
  /** If they still do not have it this long after it was won, nobody is in their way any more. */
  jam: 2,
  /** Support that gets there within this many seconds is waited for. */
  waits: 0.6,
}, {
  keep: [0.3, 1], keepXV: [0.3, 1.5], byStrength: [0, 1], byTackle: [0, 0.5], least: [0, 0.4], most: [0.6, 1], arrival: [0.5, 3], tap: [0, 1.5], attackers: [0, 3], defenders: [0, 3], from: [4, 40], halfLater: [0, 40], halfLaterXV: [0, 40], backsLater: [0, 30], takes: [0.2, 1.2], bends: [0.3, 1], round: [1, 3], jam: [1, 6], waits: [0, 1.5],
});

/** Kicks from the hand. Metres, seconds, degrees, shares. */
export const kicks = defineConfig('kicks', {
  /** Share of full power that a second of holding the button brings. */
  charge: 1.12,
  /** Range at Punt 55 without power, what a point of Punt adds to that, what full power adds, and what a point of Punt adds to that. */
  shortest: 13, byPunt: 0.05, byPower: 17, byBoth: 0.125,
  /** Below this power it is a chip. */
  chip: 0.12,
  /** Seconds in the air for the shortest and for the longest kick, and how far the longest goes. */
  hangs: 1.9, hangsMost: 3.4, longest: 45,
  /** How far aside the stick sends a kick in play, and one that starts it again. */
  aside: 40, asideRestart: 55,
  /** Ranges of short and deep kicks that start play again. */
  shortFrom: 17, shortTo: 22, deepFrom: 34, deepTo: 44,
  /** A stick pulled back this far asks for a short one. */
  pullBack: 0.4,
  /** Seconds until a kicker's run has become the run-up of the kick. */
  settles: 0.15,
  /** Seconds before the ball is there in which a tap of Catch counts, and until the next tap can. */
  calls: 0.5, callsAgain: 1,
  /** Opponents take their kick after this long, and one in so many is short. */
  waits: 1.2, short: 0.25,
}, {
  charge: [0.3, 4], shortest: [5, 25], byPunt: [0, 0.3], byPower: [0, 40], byBoth: [0, 0.5], chip: [0, 0.4], hangs: [1, 4], hangsMost: [2, 6], longest: [30, 70], aside: [10, 70], asideRestart: [10, 70],
  shortFrom: [10, 25], shortTo: [10, 30], deepFrom: [25, 50], deepTo: [25, 50], pullBack: [0.1, 0.9], settles: [0.05, 0.4], calls: [0.1, 1], callsAgain: [0.2, 3], waits: [0.3, 10], short: [0, 1],
});

/** Stops in play, scrums, lineouts and taps. Metres, seconds, shares. */
export const pieces = defineConfig('pieces', {
  /** Seconds between the whistle and the moment at which everybody is in place. */
  pause: 1,
  /** How long a scrum or lineout takes, and a tap. */
  lasts: 2.4, tap: 0.8,
  /** Share of lineouts won by the side that throws in, and of scrums by the side that feeds. */
  throwWins: 0.90, feedWins: 0.95,
  /** Seconds at which the ball leaves the thrower, is caught, and leaves for the scrum-half. */
  throws: 1.12, caught: 1.7, given: 2.1,
  /** Seconds at which the ball goes into a scrum, is hooked, and lies behind it. */
  feeds: 0.9, hooked: 1.45, out: 2.04,
}, { pause: [0, 5], lasts: [1, 10], tap: [0.2, 5], throwWins: [0.5, 1], feedWins: [0.5, 1], throws: [0.62, 3], caught: [0.8, 4], given: [1, 5], feeds: [0.2, 3], hooked: [0.3, 4], out: [0.5, 5] });

/** What goes wrong in Fifteens. Metres, seconds, m/s, shares. */
export const errors = defineConfig('errors', {
  /** With an opponent this near, somebody who takes a pass or a high ball drops it this often. */
  near: 3, drops: 0.06,
  /** It goes up and forwards at these speeds, and the whistle comes after so long. */
  up: 1.2, ahead: 2.2, falls: 0.7,
  /** Share of carriers who are held up when they are wrapped up on their feet over the line. */
  heldUp: 0.25,
}, { near: [0.5, 4], drops: [0, 0.5], up: [0, 4], ahead: [0.5, 5], falls: [0.2, 2], heldUp: [0, 1] });

/** Penalties in Fifteens. Seconds, metres, shares. */
export const penalties = defineConfig('penalties', {
  /** Share of balls lost in a ruck to somebody who had their hands on it before any support came, that are penalties for holding on. */
  holdingOn: 0.38,
  /** From the whistle until everybody is in place, and from then until a button counts. Then so long to choose. */
  pause: 1.6, settles: 0.45, time: 30,
  /** Posts is on offer within this distance of them. When nobody chooses, the game does so up to this distance. */
  posts: 55, postsAlone: 40,
  /** Nobody kicks at goal from closer to the goal line than this. They go back in line with the mark. */
  nearest: 20,
  /** What a kick to touch wins at Punt 55, and how much more at 99. It comes down so far beyond the line. */
  gain: 20, gainMore: 20, beyond: 5,
  /** How long whoever kicks to touch looks where to, and how long the computer thinks. */
  steadies: 0.7, waits: 1.4,
  /** The computer kicks at goal this often from within reach, and taps this often within so many metres of the line. So many seconds before the end the score decides. */
  likes: 0.8, reach: 46, taps: 0.35, tapsFrom: 10, late: 150,
}, {
  holdingOn: [0, 1], pause: [0, 5], settles: [0, 2], time: [5, 60], posts: [30, 70], postsAlone: [20, 60], nearest: [5, 30], gain: [5, 40], gainMore: [0, 40], beyond: [1, 10], steadies: [0.2, 3], waits: [0.3, 10],
  likes: [0, 1], reach: [10, 55], taps: [0, 1], tapsFrom: [0, 30], late: [0, 600],
});

/** Drop goals in Fifteens, and the kick that ends the match in both formats. Metres, seconds, shares. */
export const drops = defineConfig('drops', {
  /** On offer up to this far from the posts, and not so close to the line. */
  furthest: 42, closest: 5,
  /** So long the pointer runs, and so long a kicker still moves before the boot meets the ball, more or less. */
  aims: 3.5, runs: 0.4,
  /** The computer drops for goal in the last seconds of a match when three points win it, and this often otherwise after many phases, whenever the kick is good by itself in this share of a swing. */
  late: 120, likes: 0.02, after: 5, green: 0.25,
  /** For that the fly-half waits so far aside and behind the ruck, and the others stand so much wider. */
  pocketAside: 4, pocketBack: 10, wider: 7,
  /** The ball is no quicker at the posts than this. */
  quickest: 0.6,
  /** With time up, Kick with the stick back sends the ball out so far on, or further to get out of the in-goal, and so far beyond the line. */
  outOver: 18, outBeyond: 5,
}, {
  furthest: [20, 60], closest: [0, 15], aims: [1, 10], runs: [0, 1], late: [0, 600], likes: [0, 1], after: [0, 20], green: [0, 1], pocketAside: [1, 10], pocketBack: [4, 20], wider: [0, 15], quickest: [0.2, 2], outOver: [8, 40], outBeyond: [1, 10],
});

/** Scrums of eight and lineouts of seven, and the tap that can win them. Seconds from when everybody is in place, metres, shares. */
export const fullPieces = defineConfig('fullPieces', {
  /** The middle of the green band, how far from it a tap is still well timed, when the first one can come, and when the ball is won. */
  centre: 1.28, green: 0.34, opens: 0.3, decided: 1.65,
  /** Share of scrums won by the side that feeds, and of lineouts by the side that throws in, before any tap. */
  feedWins: 0.90, throwWins: 0.85,
  /** What a well timed tap adds for the side with the ball and for the other one, what a badly timed one costs, and what each level of difficulty takes from the user. */
  keeps: 0.08, steals: 0.30, spoils: 0.12, byLevel: 0.03,
  /** A scrum: the ball goes in, is hooked, lies at the feet of the number eight, and is in the hands of the scrum-half. */
  feeds: 1.28, hooked: 1.75, out: 2.65, scrumLasts: 3.2,
  /** How far the pack that wins goes forward, and with a well timed tap. */
  push: 0.4, drives: 1.0,
  /** A lineout: the jump, the ball leaves the thrower, is caught, is given down, and is in the hands of the scrum-half. */
  jumps: 1.28, throws: 1.5, caught: 2.08, given: 2.5, lineoutLasts: 2.9,
}, {
  centre: [0.5, 3], green: [0.05, 1], opens: [0, 1], decided: [1, 4], feedWins: [0.5, 1], throwWins: [0.5, 1], keeps: [0, 0.5], steals: [0, 0.6], spoils: [0, 0.5], byLevel: [0, 0.1],
  feeds: [0.5, 4], hooked: [1, 5], out: [1, 6], scrumLasts: [2, 8], push: [0, 3], drives: [0, 5], jumps: [0.5, 3], throws: [0.5, 3], caught: [1, 4], given: [1, 5], lineoutLasts: [2, 6],
});

/** Tries and kicks at goal. Metres, seconds, m/s, degrees a second. */
export const scoring = defineConfig('scoring', {
  /** Slower than this, a scorer with nobody near bends down instead of diving. */
  dives: 4.5, near: 3,
  /** A meter's swing: this, and more for every metre from the middle, times this less a share of the kicker's rating. */
  spread: 4.12, byWidth: 0.154, wild: 2.14, byGoal: 0.013,
  /** For a kick worth three, more for every metre that it is less than so far beyond halfway. */
  byDepth: 0.085, nearBy: 30,
  /** How fast its pointer goes, and what a point of rating takes from that. */
  pointer: 3.94, pointerByGoal: 0.021,
  /** Ground speed of a kick at goal, and its height between the posts. */
  speed: 19, height: 7,
  /** Seconds from the ball's passing the posts until play goes on, and the least that opponents take before they kick. */
  watch: 1.2, steadies: 1.5,
}, {
  dives: [1, 9], near: [0, 10], spread: [1, 10], byWidth: [0, 1], wild: [1, 4], byGoal: [0, 0.02], byDepth: [0, 0.5], nearBy: [0, 45], pointer: [1, 8], pointerByGoal: [0, 0.03], speed: [10, 30], height: [3.5, 15], watch: [0, 5], steadies: [0.5, 10],
});

/** How fifteen people spread out. Metres, shares of top speed or of all cases. */
export const shapes = defineConfig('shapes', {
  /** The first runner on each side of the ball, and between forwards in a pod and between backs. */
  first: 5.5, podApart: 2.6, backsApart: 8.5,
  /** How much further back each metre to the side is, and how far behind the ball the scrum-half follows it. */
  deeper: 0.28, nine: 4,
  /** Shirt 15 stays this far behind the ball. The wing further from it stays so far back and aside, until it is this near to their own line. */
  sweeps: 12, wingBack: 13, wingAside: 19, wingDrops: 30,
  /** After more phases than this in the own half a back kicks for ground, in this share of the decisions they take. */
  patience: 1, kicksGround: 0.25,
  /** How far from the ball the line wants to be in open play and at a ruck, and how fast it comes up, as a share of top speed. */
  lineGap: 1.5, lineGapRuck: 1.5, lineUp: 0.95,
  /** In a match of so many minutes or less the line comes up at this share of its pace. */
  shortMatch: 10, shortPace: 0.85,
}, { first: [2, 10], podApart: [1.2, 6], backsApart: [4, 14], deeper: [0, 1], nine: [1, 10], sweeps: [8, 35], wingBack: [5, 30], wingAside: [5, 32], wingDrops: [0, 100], patience: [0, 10], kicksGround: [0, 1], lineGap: [0, 10], lineGapRuck: [0.5, 12], lineUp: [0.2, 1], shortMatch: [0, 80], shortPace: [0.4, 1] });

/** What the user controls. */
export const control = defineConfig('control', {
  /** Another defender takes over when they can be there this many seconds sooner. */
  gain: 0.8,
  /** That much more while the user steers theirs, and then again this much when they have only just been given them, fading out over so many seconds. */
  steered: 2.2, settling: 2.5, settled: 3,
  /** Under a high kick only being there in time counts. Arms reach a little further than feet, so this many seconds late still is. */
  late: 0.2,
  /** When a ruck is over, the ball is won or a kick at goal is chosen, a button means something else. It rests for so long, for those who are still tapping, seconds. */
  rests: 0.45,
  /** Whoever presses Switch again within so many seconds stays with the closest. Whoever they picked stays theirs for so long, seconds. */
  again: 0.8, keeps: 4,
}, { again: [0, 3], keeps: [0, 10], gain: [0.1, 3], steered: [0, 3], settling: [0, 4], settled: [0.2, 4], late: [0, 1], rests: [0, 1] });

/** How the computer plays. Metres, seconds, shares of top speed or of all cases. */
export const minds = defineConfig('minds', {
  /** Between two runners in attack, how far the nearest runs behind the ball, and how much further back each metre to the side is. */
  apart: 8, behind: 1.6, deeper: 0.28,
  /** The same behind a ruck, where there is time for a deeper line. */
  behindRuck: 3.5, deeperRuck: 0.4,
  /** Within this distance in front of a carrier a defender squares up instead of charging, and comes up at this speed, m/s. Near the ball they look again after this share of their usual time. */
  square: 14, comesUp: 2, near: 10, alert: 0.4,
  /** Between two defenders, how far from the ball their line wants to be in open play and at a ruck, and how fast it moves up:
   * as a share of top speed, more of it for each metre somebody is behind the others. */
  lineApart: 9, lineGap: 2.5, lineGapRuck: 5, lineUp: 0.72, together: 0.06,
  /** How far behind the ball the sweeper stays. */
  sweeps: 12,
  /** With nobody left in front, they go for a carrier whom they can meet within this time. */
  sweeperGoes: 1.8,
  /** A second defender goes for the carrier when they can be there this soon. */
  second: 1.4,
  /** A carrier looks this far ahead in time, passes when somebody will have them this soon, for a gain of so many metres, and for one of so many at any time. */
  looks: 3.2, caughtIn: 1.0, gain: 1, gainAlways: 11,
  /** What a turn by one radian costs a runner in their eyes, seconds and metres. */
  turnTime: 0.5, turnCost: 5,
  /** What a pass costs in their eyes, metres. */
  risk: 2.5,
  /** Chances: to kick when stuck deep, and to chip when stuck anywhere, at every decision. */
  kicksDeep: 0.55, chips: 0.012,
  /** So far from the middle somebody can kick the ball into touch when time is up. */
  outFrom: 10,
  /** Before half-time they do so up to this far into the other side's half. */
  lastTry: 15,
  /** Seconds after time at which a side is content with a draw. */
  settles: 45,
  /** Nobody kicks this close to the other side's line. */
  noKick: 25,
  /** Chance of an offload in a tackle, and how long after the hit. */
  offloads: 0.16, offloadAt: 0.18,
  /** Chance to add one more to a ruck, and when. */
  commits: 0.45, commitAt: 0.4,
  /** Chance that a defender steps into a pass that comes by. */
  stepsIn: 0.16,
}, {
  apart: [4, 14], behind: [0.5, 6], deeper: [0, 1], square: [3, 30], comesUp: [0, 6], near: [2, 30], alert: [0.1, 1], behindRuck: [0.5, 10], deeperRuck: [0, 1], lineApart: [5, 14], lineGap: [0, 6], lineGapRuck: [1, 10], lineUp: [0.3, 1], together: [0, 0.3], sweeps: [6, 25], sweeperGoes: [0.5, 4], second: [0, 4],
  looks: [1, 6], caughtIn: [0.3, 2.5], gain: [-5, 10], gainAlways: [0, 40], turnTime: [0, 1.5], turnCost: [0, 15], risk: [0, 10], kicksDeep: [0, 1], chips: [0, 0.3], outFrom: [0, 30], lastTry: [-50, 50], settles: [0, 300], noKick: [5, 50], offloads: [0, 1], offloadAt: [0.05, 0.4], commits: [0, 1], commitAt: [0.1, 1.4], stepsIn: [0, 1],
});
