/**
 * What the rules know and tell. Everything about a match is in one plain `MatchState`, so that it can be copied, saved and
 * restored. World axes: metres, y up, +x to the right of the screen. Team 0 attacks towards −z in both halves.
 */
import type { Difficulty } from '../config/skill';
import type { HitId } from '../core/hits';
import type { KickKind } from '../core/kickPath';
import type { Stream } from '../core/rng';

/** 0 is the user's. */
export type Team = 0 | 1;
export type Side = 'L' | 'R';
export type Nation = 'RSA' | 'NZL';
export interface MatchSetup {
  seed: number;
  minutes: 1 | 2 | 3 | 5 | 14;
  difficulty: Difficulty;
  nation: Nation;
  userKicks: boolean;
  /** The computer plays for the user as well. */
  autoplay?: boolean;
}

/** Stick from −1 to 1, where y > 0 is up the screen. Buttons say whether they are held now. */
export interface Input { x: number; y: number; main: boolean; left: boolean; right: boolean; read: boolean }
export type Press = 'main' | 'left' | 'right' | 'read';

export type ButtonId = 'kickOff' | 'passL' | 'passR' | 'kick' | 'offloadL' | 'offloadR' | 'tackle' | 'intercept' | 'catch' | 'secure' | 'steal' | 'convert';
export interface Slot { id: ButtonId; enabled: boolean }
export type Buttons = Record<Press, Slot | null>;

export type Phase = 'restart' | 'open' | 'tackle' | 'ruck' | 'lineout' | 'scrum' | 'tap' | 'try' | 'conversion' | 'halfTime' | 'fullTime';

export interface SquadPlayer { shirt: number; name: string; build: number; pace: number; tackle: number; punt: number; goal: number }

/** What a busy player is doing. */
export type Act = 'pass' | 'kick' | 'tackle' | 'intercept' | 'gather' | 'catch' | 'dig' | 'ground' | 'stagger';
export interface PlayerState {
  /** 0 to 6 for the user's team, 7 to 13 for the opponents. */
  id: number;
  team: Team;
  shirt: number;
  build: number;
  /** Ratings, 30 to 99. */
  pace: number; tackle: number; punt: number; goal: number;
  x: number; z: number;
  vx: number; vz: number;
  /** Facing (sin, 0, −cos) of this. */
  facing: number;
  /** Held in a tackle, down on the ground, or bound in a ruck, scrum or lineout. */
  mode: 'free' | 'busy' | 'held' | 'down' | 'bound';
  /** False for those ahead of a team-mate's kick until they are put onside. */
  onside: boolean;
  /** 0 fresh to 1 spent. */
  tired: number;
  /** While busy or down: what for, and how many seconds are left. */
  act: Act | null;
  busy: number;
  /** Seconds until the next tackle or interception can begin. */
  lock: number;
  /** Seconds left of a foot planted for a sharp cut. */
  plant: number;
  /** On the ground: seconds until they no longer slide, and how long getting up takes. */
  slide: number; rise: number;
  /** Seconds left of a step to the side past a tackler, how fast it takes them there, and the share of speed it leaves. */
  dodge: number; dodgeX: number; dodgeZ: number; keeps: number;
  /** Velocity they want, m/s, and the heading they want to face when they are slow, or null for the way they go. */
  wishX: number; wishZ: number;
  look: number | null;
  /** Seconds until they think again. */
  thinks: number;
}

export interface BallState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** −1 when nobody has it. */
  holder: number;
  state: 'held' | 'pass' | 'kick' | 'loose' | 'dead';
  /** The last player to touch it. */
  last: number;
  bounces: number;
  /** Where an oval ball hops to. */
  odd: Stream;
}

/** A pass from the moment the arms begin to swing. */
export interface Pass {
  by: number; to: number; side: Side; offload: boolean;
  /** Seconds until it leaves the hands, and then seconds in the air so far and in all. */
  wait: number; time: number; flight: number;
  fromX: number; fromY: number; fromZ: number;
  toX: number; toZ: number;
}

/** A carrier and whoever has hold of them, from the hit until they are on the ground and the ruck begins or the ball is away. */
export interface Hold {
  carrier: number; tackler: number;
  /** A second tackler, −1 without one. */
  second: number;
  hit: HitId; secondHit: HitId | null;
  /** Seconds since the hit, and at the arrival of the second tackler. */
  time: number; joined: number;
  /** Speed of the carrier at the hit, and the way they went. */
  speed: number; wayX: number; wayZ: number;
  /** Where the tacklers came from, as the carrier sees it: metres to the right and backwards, and radians turned to the right. */
  from: [number, number, number]; secondFrom: [number, number, number];
  offloaded: boolean;
  /** How dominant the tackle was, 0 to 1. */
  quality: number;
}

/** A ruck over somebody who was tackled. The places are those of `HOLDS.ruck`. */
export interface Ruck {
  /** Whose ball it is, and who lies there with it. */
  team: Team; tackled: number;
  /** The middle of it and the ball, seconds since it began, and how dominant the tackle was, 0 to 1. */
  x: number; z: number; ballX: number; ballZ: number; time: number; quality: number;
  /** Who has or goes to each place, −1 for nobody, and when they got there, −1 while they are on their way. */
  who: number[]; since: number[];
  /** What every side has done for it so far, and whether they have tapped. */
  strength: [number, number]; committed: [boolean, boolean];
  /** Who gets the ball, once that is decided, and who fetches it: the scrum-half, or whoever steals it. */
  winner: Team | null; digger: number;
  /** Seconds since the digger bent down, −1 before that. */
  digs: number;
}

export interface Restart { kind: 'kickOff' | 'dropOut' | 'freeKick'; team: Team; x: number; z: number }

export type StatName = 'passes' | 'offloads' | 'tackles' | 'kicks' | 'interceptions' | 'tries' | 'conversions';
export type StreamName = 'pass' | 'tackle' | 'ruck' | 'kick' | 'setPiece' | 'attack' | 'defence';

export interface MatchState {
  readonly setup: MatchSetup;
  /** Seconds since the match began. */
  time: number;
  half: 1 | 2;
  /** Seconds left in the half. */
  clock: number;
  phase: Phase;
  phaseTime: number;
  /** Rucks won in a row, starting at 1. */
  phaseCount: number;
  /** Time is up, and the half ends when play does. */
  lastPlay: boolean;
  attacking: Team;
  score: [number, number];
  players: PlayerState[];
  ball: BallState;
  /** Who the user controls. */
  selected: number;
  /** How far a kick is charged, 0 to 1. */
  power: number;
  /** Where a kick comes down, and in how many seconds. */
  landing: { x: number; z: number; in: number } | null;
  pass: Pass | null;
  hold: Hold | null;
  ruck: Ruck | null;
  /** The pass that follows the one in the air. */
  queued: Side | null;
  /** The pointer of a kick at goal, metres from the middle of the posts. */
  meter: { x: number; error: number; spread: number; secondsLeft: number } | null;
  restart: Restart | null;
  stats: Record<StatName, [number, number]>;
  /** The buttons that were down in the last step. */
  pressed: Record<Press, boolean>;
  /** How far the stick is pushed to the right, −1 to 1. */
  stickX: number;
  /** What happened in this step. */
  events: SimEvent[];
  /** Every kind of chance has its own sequence. */
  dice: Record<StreamName, Stream>;
}

/** What happens or is about to happen, with the seconds until it does, so that a move can start in time. */
export type SimEvent =
  | { type: 'whistle'; why: 'start' | 'stoppage' | 'try' | 'halfTime' | 'fullTime' }
  | { type: 'windUp'; player: number; kick: KickKind; launchIn: number }
  | { type: 'launch'; player: number; kick: KickKind }
  | { type: 'pass'; player: number; to: number; side: Side; long: boolean; offload: boolean; releaseIn: number; flight: number }
  | { type: 'catch'; player: number; how: 'chest' | 'overhead' | 'low' | 'jump'; in: number }
  | { type: 'gather'; player: number; how: 'pickUp' | 'dive' | 'steal' | 'intercept'; in: number }
  | { type: 'hit'; carrier: number; tackler: number; hit: HitId; speed: number }
  | { type: 'miss'; player: number }
  | { type: 'grounded'; player: number; x: number; z: number }
  /** Somebody who is down begins to rise, and is free in this many seconds. */
  | { type: 'getUp'; player: number; in: number }
  | { type: 'evade'; player: number; how: 'cut' | 'sidestep' | 'spin' | 'fend' | 'stumble'; side: Side }
  | { type: 'join'; player: number; role: string; slot: number }
  | { type: 'dig'; player: number; to: number; releaseIn: number }
  | { type: 'turnover'; team: Team }
  /** Everybody has been moved to their places in this step. */
  | { type: 'setPiece'; kind: 'kickOff' | 'dropOut' | 'freeKick' | 'lineout' | 'scrum' | 'conversion'; team: Team; x: number; z: number }
  | { type: 'try'; player: number; x: number; z: number; how: 'dive' | 'touchDown'; in: number }
  | { type: 'conversion'; player: number; good: boolean };

export interface Match {
  readonly setup: MatchSetup;
  readonly squads: [SquadPlayer[], SquadPlayer[]];
  readonly state: MatchState;
  /** What the last step brought. */
  readonly events: readonly SimEvent[];
  step(input: Input): void;
  buttons(): Buttons;
}
