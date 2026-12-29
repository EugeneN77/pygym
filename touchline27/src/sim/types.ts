/**
 * What the rules know and tell. Everything about a match is in one plain `MatchState`, so that it can be copied, saved and
 * restored. World axes: metres, y up, +x to the right of the screen. Team 0 attacks towards −z in both halves.
 */
import type { Format } from '../config/laws';
import type { Difficulty } from '../config/skill';
import type { Question } from '../config/tmo';
import type { HitId } from '../core/hits';
import type { KickKind } from '../core/kickPath';
import type { Stream } from '../core/rng';

/** 0 is the user's. */
export type Team = 0 | 1;
export type Side = 'L' | 'R';
export type { Nation } from '../config/nations';
import type { Nation } from '../config/nations';
export interface MatchSetup {
  seed: number;
  /** Sevens if there is none. */
  format?: Format;
  /** Both halves together. */
  minutes: number;
  difficulty: Difficulty;
  nation: Nation;
  /** Whom they play. South Africa and New Zealand play each other if nobody is named. */
  against?: Nation;
  /** Who of the user's side runs on: the shirt in each place. The usual ones if there is none, or if it cannot be. */
  lineup?: readonly number[];
  userKicks: boolean;
  /** The computer plays for the user as well. */
  autoplay?: boolean;
  /** Somebody has to win, so that a draw leads to extra time. */
  decides?: boolean;
}

/** Stick from −1 to 1, where y > 0 is up the screen. Buttons say whether they are held now. */
export type Press = 'main' | 'left' | 'right' | 'read' | 'skipL' | 'skipR';
export type Input = { x: number; y: number } & Record<Press, boolean>;

export type ButtonId = 'kickOff' | 'passL' | 'passR' | 'skipL' | 'skipR' | 'kick' | 'offloadL' | 'offloadR' | 'tackle' | 'intercept' | 'switch' | 'catch' | 'secure' | 'steal' | 'convert' | 'drive' | 'jump' | 'penaltyTap' | 'penaltyTouch' | 'penaltyPosts' | 'shoot' | 'dropGoal' | 'shootDrop' | 'kickOut' | 'skipReview';
export interface Slot { id: ButtonId; enabled: boolean }
export type Buttons = Record<Press, Slot | null>;

export type Phase = 'restart' | 'open' | 'tackle' | 'ruck' | 'lineout' | 'scrum' | 'tap' | 'penalty' | 'try' | 'conversion' | 'shot' | 'review' | 'halfTime' | 'fullTime';

/** Somebody of a squad, with the number on their back. */
export interface SquadPlayer { shirt: number; name: string; build: number; pace: number; tackle: number; punt: number; goal: number }

/** What a busy player is doing. */
export type Act = 'pass' | 'kick' | 'tackle' | 'intercept' | 'gather' | 'catch' | 'dig' | 'ground' | 'stagger' | 'over' | 'through';
export interface PlayerState {
  /** Their place in `MatchState.players`: the user's team first, in the order of the shirts. */
  id: number;
  team: Team;
  /** The place they play in, 9 for the scrum-half and so on, whatever the number on their back is. */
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
  /** Factor on their top speed, from the difficulty. */
  swift: number;
  /** Seconds until they think again. `NEVER` for somebody who leaves things as they are. */
  thinks: number;
  /** What they last made up their mind to: a place that moves on by itself, how fast to go there as a share of top speed, and whether to cut it off. */
  go: Go;
}

export interface Go { x: number; z: number; vx: number; vz: number; pace: number; chase: boolean }

export interface BallState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** −1 when nobody has it. */
  holder: number;
  state: 'held' | 'pass' | 'kick' | 'loose' | 'dead' | 'tee';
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

/** A kick from the moment the kicker commits to it until somebody has the ball. */
export interface Kick {
  by: number; kind: KickKind;
  /** The restart it is, or null in open play. */
  restart: Restart['kind'] | null;
  /** Seconds since it began, and whether the boot has met the ball. */
  time: number; launched: boolean;
  /** Which way it goes, as a heading, and how far. */
  way: number; range: number;
  /** Speed of the kicker when it began. */
  vx: number; vz: number;
  /** Where the boot met the ball, and whether that was inside the own 22 without having brought it there. */
  fromX: number; fromZ: number; home: boolean;
  /** Whether it was in the own half without having brought it there. */
  half: boolean;
  /** For a kick at goal: how far beside the middle of the posts it passes, to the right of the screen. Null for all others. */
  goal: number | null;
  /** It is to find touch, and nobody gets a hand on it before it has bounced. */
  out: boolean;
}

/** Somebody whose hands are on their way to a free ball. */
export interface Take { player: number; how: 'chest' | 'low' | 'jump' | 'pickUp' | 'dive'; /** Seconds left, and where it will be. */ in: number; x: number; z: number }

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

/** A ruck over somebody who was tackled. The places are those of `HOLDS.ruck`, and after them that of somebody who goes for the ball. */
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
  winner: Team | null; digger: number; /** Seconds since it was won. */ won: number;
  /** Seconds since the digger bent down, −1 before that. */
  digs: number;
}

/** The user's tap in a scrum or lineout. */
export interface Contest { /** When it came, seconds, −1 before. */ at: number; well: boolean; decided: boolean }
/** A scrum or lineout. The places are those of `HOLDS`, of the side that feeds or throws in first. */
export interface SetPiece {
  kind: 'lineout' | 'scrum';
  /** Who throws in or feeds, and who gets the ball: null for as long as that is open. */
  team: Team; winner: Team | null;
  places: 'scrum' | 'lineout' | 'pack' | 'lineFront' | 'lineMiddle';
  /** Only in Fifteens. */
  contest: Contest | null;
  /** How far the pack that wins has gone forward, metres. */
  push: number;
  x: number; z: number;
  /** 1 if the touchline or the narrow side is on the left of the screen, −1 if it is on the right. */
  side: -1 | 1;
  /** Seconds since everybody was in place, and who has each place. */
  time: number; who: number[];
}
/** `dropOut` is from the 22, `goalDropOut` from the goal line. A `penalty` is the wait for a choice, and the three after it are what can be chosen. */
export type PieceKind = 'kickOff' | 'dropOut' | 'goalDropOut' | 'freeKick' | 'lineout' | 'scrum' | 'penalty' | 'penaltyTap' | 'penaltyTouch' | 'shot';
export type Stoppage = 'touch' | 'dead' | 'madeDead' | 'groundedInGoal' | 'badRestart' | 'heldUp' | 'knockOn';
/** What play goes on with, and in how many seconds everybody is in place for it. */
export interface Next { kind: PieceKind; team: Team; x: number; z: number; in: number }

/** A try: on its way to the turf for `in` seconds, and then until everybody lines up for the conversion. */
export interface Scored {
  player: number; team: Team; x: number; z: number; in: number;
  /** When the ball is down, in the time of the match, and which opponent was closest. */
  at: number; by: number;
  /** How far the pictures of it have run, seconds. Below nought before they begin. */
  shown: number;
  /** The TMO gave it. Everybody has just seen it. */
  given?: true;
}

export interface Restart { kind: Exclude<PieceKind, 'lineout' | 'scrum'>; team: Team; x: number; z: number }

/** What a side is penalised for. */
export type Offence = 'holdingOn' | 'highTackle';
/** A tackle that the referee is not happy with: who tackled whom, whether it was high, when and where, and seconds until the whistle. */
export interface Foul { tackler: number; carrier: number; high: boolean; at: number; x: number; z: number; in: number }
/** What the TMO looks at, from the whistle until the decision has been told. */
export interface Review {
  what: Question;
  /** Who did it, or who scored, and the other one who had to do with it: the carrier, or the tackler, or whoever has their hands on the ball. */
  player: number; other: number;
  /** Who gets something if it stands, and where. */
  team: Team; x: number; z: number;
  /** When it happened, in the time of the match. */
  at: number;
  /** Whether it stands, which is so from the start. */
  upheld: boolean;
  /** Seconds since the whistle, and whether the decision has been told. */
  time: number; told: boolean;
  /** What play goes on with if it does not stand. */
  after: Next;
}

/** A penalty until it is used up: where the mark is, and seconds left to choose. */
export interface Penalty { team: Team; x: number; z: number; left: number }
/** A kick at goal, from the moment everybody is in place until it is over or past the posts: where the ball is struck, and what it is worth. */
export interface Shot { team: Team; kicker: number; x: number; z: number; points: 2 | 3 }

export type StatName = 'passes' | 'offloads' | 'tackles' | 'kicks' | 'interceptions' | 'tries' | 'conversions' | 'penalties' | 'dropGoals' | 'conceded';
export type StreamName = 'pass' | 'tackle' | 'ruck' | 'kick' | 'setPiece' | 'attack' | 'defence' | 'review';

export interface MatchState {
  readonly setup: MatchSetup;
  /** Seconds since the match began. */
  time: number;
  /** When everybody was last put in place, in the same time. */
  placed: number;
  /** From 3 on it is a period of extra time. */
  half: number;
  /** Seconds left in the half. */
  clock: number;
  phase: Phase;
  phaseTime: number;
  /** Rucks won in a row, starting at 1. */
  phaseCount: number;
  /** Time is up, and the half ends when play does. */
  lastPlay: boolean;
  /** Seconds since then. */
  late: number;
  attacking: Team;
  score: [number, number];
  players: PlayerState[];
  ball: BallState;
  /** Who the user controls. */
  selected: number;
  /** Seconds since that changed. */
  chosenFor: number;
  /** Seconds since the user last pressed Switch. Its place is Pass right as soon as the ball is won. */
  switchedFor: number;
  /** Seconds for which it does not change by itself, after the user has picked somebody. */
  kept: number;
  /** How far a kick is charged, 0 to 1. */
  power: number;
  /** Where a kick comes down, and in how many seconds. */
  landing: { x: number; z: number; in: number } | null;
  pass: Pass | null;
  kick: Kick | null;
  take: Take | null;
  /** Seconds since the user last called for a catch. */
  called: number;
  /** Whether the side with the ball has had it outside its own 22 since it got it. */
  brought: boolean;
  /** The same for the own half, which decides about a 50:22. */
  broughtHalf: boolean;
  /** Somebody has knocked it on: who, where, and how long until the whistle. */
  dropped: { player: number; left: number; x: number; z: number } | null;
  /** Metres that an opponent still has to run with a kick until everybody is onside. */
  onsideIn: number;
  hold: Hold | null;
  /** The user has pressed Tackle, and the carrier is almost there: who waits for them, and for how many seconds yet. */
  lunge: { player: number; left: number } | null;
  ruck: Ruck | null;
  /** Seconds since the ball last came into somebody's hands. */
  heldFor: number;
  /** Whether that was a pass from their own side. */
  caught: boolean;
  /** Seconds since a ruck was over, or since the user's side took the ball from hands or off the ground. */
  turnedFor: number;
  /** The pass that follows the one in the air. */
  queued: Side | null;
  /** Whether that one skips a player. */
  queuedSkip: boolean;
  scored: Scored | null;
  /** Who is to come on for whom of the user's side when play stands. */
  changes: { player: number; on: SquadPlayer }[];
  shot: Shot | null;
  penalty: Penalty | null;
  /** A tackle for which the whistle is about to go. */
  foul: Foul | null;
  /** What the TMO looks at, and when the last of that was over, −1 before the first. */
  review: Review | null; reviewed: number;
  /** A carrier with the pointer of a drop goal running, and seconds left. */
  aiming: { player: number; left: number } | null;
  /** The pointer of a kick at goal from −1 to 1, how far from the middle of the posts that is at the moment and at most, metres, and the time left. */
  meter: { x: number; error: number; spread: number; secondsLeft: number } | null;
  /** Seconds after which an opponent kicks at goal. */
  kicksAt: number;
  restart: Restart | null;
  next: Next | null;
  setPiece: SetPiece | null;
  stats: Record<StatName, [number, number]>;
  /** The buttons that were down in the last step. */
  pressed: Record<Press, boolean>;
  /** How far the stick is pushed to the right and up, −1 to 1. */
  stickX: number; stickY: number;
  /** What happened in this step. */
  events: SimEvent[];
  /** Every kind of chance has its own sequence. */
  dice: Record<StreamName, Stream>;
}

/** What happens or is about to happen, with the seconds until it does, so that a move can start in time. */
export type SimEvent =
  | { type: 'whistle'; why: 'start' | 'stoppage' | 'try' | 'halfTime' | 'extraTime' | 'fullTime' }
  | { type: 'windUp'; player: number; kick: KickKind; launchIn: number }
  | { type: 'launch'; player: number; kick: KickKind }
  | { type: 'pass'; player: number; to: number; side: Side; long: boolean; offload: boolean; releaseIn: number; flight: number }
  | { type: 'catch'; player: number; how: 'chest' | 'overhead' | 'low' | 'jump'; in: number }
  | { type: 'gather'; player: number; how: 'pickUp' | 'dive' | 'steal'; in: number }
  /** Somebody goes for a pass, and would have a hand on it in this many seconds. Whether they do, `turnover` tells. */
  | { type: 'intercept'; player: number; in: number }
  /** `high` is around the neck. */
  | { type: 'hit'; carrier: number; tackler: number; hit: HitId; speed: number; high: boolean }
  | { type: 'miss'; player: number }
  | { type: 'grounded'; player: number; x: number; z: number }
  /** Somebody who is down begins to rise, and is free in this many seconds. */
  | { type: 'getUp'; player: number; in: number }
  | { type: 'evade'; player: number; how: 'cut' | 'sidestep' | 'spin' | 'fend' | 'stumble'; side: Side }
  /**
   * Somebody takes a place in `HOLDS.ruck`, or in `HOLDS.steal` at the ball. `on` and `also` are the players whom their left and right
   * hand hold, −1 while there is nobody. `bind` tells it again to somebody who is there already when that changes.
   */
  | { type: 'join'; player: number; hold: 'ruck' | 'steal'; role: string; slot: number; on: number; also: number }
  | { type: 'bind'; player: number; on: number; also: number }
  | { type: 'dig'; player: number; to: number; releaseIn: number }
  | { type: 'turnover'; team: Team }
  | { type: 'knockOn'; player: number }
  | { type: 'heldUp'; player: number }
  | { type: 'fiftyTwentyTwo'; team: Team }
  | { type: 'contest'; team: Team; well: boolean }
  | { type: 'penalty'; team: Team; why: Offence; player: number }
  /** The referee calls for the TMO, and later tells what they have seen: whether it stands, who has the ball after it, and whom it is about. */
  | { type: 'review'; what: Question; player: number; other: number }
  | { type: 'verdict'; what: Question; upheld: boolean; team: Team; player: number }
  /** A reserve has come on for somebody of the user's side. */
  | { type: 'substitute'; player: number; on: SquadPlayer; off: SquadPlayer }
  /** Everybody has been moved to their places in this step. */
  | { type: 'setPiece'; kind: PieceKind | 'conversion'; team: Team; x: number; z: number }
  | { type: 'try'; player: number; x: number; z: number; how: 'dive' | 'touchDown' | 'tackled' | 'given'; in: number }
  | { type: 'conversion'; player: number; good: boolean }
  | { type: 'shot'; player: number; good: boolean; points: 3 }
  | { type: 'dropGoal'; player: number; good: boolean };

export interface Match {
  readonly setup: MatchSetup;
  /** Who plays in each place now. */
  readonly squads: [SquadPlayer[], SquadPlayer[]];
  /** Those of the user's side who can still come on, and those who have gone off for good. */
  readonly bench: readonly SquadPlayer[]; readonly gone: readonly SquadPlayer[];
  readonly state: MatchState;
  /** What the last step brought. */
  readonly events: readonly SimEvent[];
  step(input: Input): void;
  buttons(): Buttons;
  /** Somebody from the bench is to take that place of the user's side, as soon as play stands. False if that cannot be. */
  swap(player: number, shirt: number): boolean;
  /** Whoever plays there stays on after all. */
  keep(player: number): void;
}
