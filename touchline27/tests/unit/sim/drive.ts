/** Sets up situations for the tests of the rules by writing to the state, and plays them on. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect } from 'vitest';
import type { Difficulty } from '../../../src/config/skill';
import { timing } from '../../../src/config/timing';
import { lengthOf, playbackOf } from '../../../src/config/tmo';
import { HITS } from '../../../src/core/hits';
import { HOLDS, type Slot } from '../../../src/core/holds';
import { hypot, wrapAngle } from '../../../src/core/math';
import { roll, stream } from '../../../src/core/rng';
import { gather, launch, reachable, stepBall } from '../../../src/sim/ball';
import { startKick } from '../../../src/sim/kicking';
import { timeTo as timeToMeet } from '../../../src/sim/chase';
import { NEVER } from '../../../src/sim/flow';
import { createMatch, endPlay, enter, IDLE, STEP } from '../../../src/sim/match';
import { canRun, move, runTo, separate, steer, topSpeed } from '../../../src/sim/movement';
import { pass, tryIntercept } from '../../../src/sim/passing';
import { goOnWith } from '../../../src/sim/restarts';
import { showing } from '../../../src/sim/review';
import { bot, masher } from '../../../src/dev/bot';
import { attemptTackle } from '../../../src/sim/tackling';
import type { BallState, ButtonId, Buttons, Input, Match, MatchSetup, MatchState, Phase, PlayerState, Press, Side, SimEvent, StreamName, Team } from '../../../src/sim/types';

declare module 'vitest' {
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> { toBeWithin(min: number, max: number): R }
}
expect.extend({
  toBeWithin: (value: number, min: number, max: number) => ({ pass: value >= min && value <= max, message: () => `expected ${value} to be from ${min} to ${max}` }),
});

export const SETUP: MatchSetup = { seed: 27, minutes: 2, difficulty: 'medium', nation: 'RSA', userKicks: true };
export const ALL_PHASES: readonly Phase[] = ['restart', 'open', 'tackle', 'ruck', 'lineout', 'scrum', 'tap', 'try', 'conversion', 'review', 'halfTime', 'fullTime'];

/** Plays on for some seconds, with the same input all the time or one that depends on the time. */
export function play(m: Match, seconds: number, input: Partial<Input> | ((t: number) => Partial<Input>) = {}): Match {
  for (let n = Math.round(seconds / STEP), i = 0; i < n; i++) m.step({ ...IDLE, ...(typeof input === 'function' ? input(i * STEP) : input) });
  return m;
}
export function playUntil(m: Match, done: (state: MatchState) => boolean, most: number, input: Partial<Input> = {}): Match {
  for (let t = 0; t < most && !done(m.state); t += STEP) m.step({ ...IDLE, ...input });
  if (!done(m.state)) throw new Error(`Not reached within ${most} s, phase ${m.state.phase}`);
  return m;
}

/** The user holds the stick so that whoever they control runs at this velocity, unless a step says otherwise. */
export function runs(m: Match, vx: number, vz: number): Match {
  const { step } = m;
  m.step = input => { const top = canRun(m.state.players[m.state.selected]); step({ ...input, x: input.x || vx / top, y: input.y || -vz / top }); };
  return m;
}

export function inPhase(phase: Phase, setup = SETUP): Match { const m = createMatch(setup); m.state.next = null; enter(m.state, phase); return m; }
export function clockRuns(m: Match): boolean { const before = m.state.clock; m.step(IDLE); return m.state.clock < before; }
/** In open play, where everybody does only what they are told: nobody makes up their own mind. */
export function openPlayWith(values: Partial<MatchState>, setup = SETUP): Match { const m = inPhase('open', setup); for (const p of m.state.players) p.thinks = NEVER; Object.assign(m.state, { restart: null }, values); return m; }
/** The match as its second half begins. */
export function secondHalf(setup: MatchSetup): Match {
  const m = createMatch(setup); Object.assign(m.state, { clock: 0, lastPlay: true });
  enter(m.state, 'open'); endPlay(m.state);
  return playUntil(m, s => s.half === 2, 10);
}
/** Ten seconds of a match with the stick and the buttons all over the place, always the same way. */
export function scripted(seed: number, seconds: number): Match {
  return play(createMatch({ ...SETUP, seed }), seconds, t => ({ x: Math.sin(t * 1.7), y: Math.cos(t * 0.9), main: t % 1.3 < 0.4, left: t % 2.1 < 0.1, right: t % 1.7 < 0.1, read: t % 3 < 0.1 }));
}

// Running

/** The user's shirt 10, alone, running up the screen. */
const runner = (speed: number): PlayerState => Object.assign(openPlayWith({}).state.players[1], { x: 0, z: 0, vx: 0, vz: -speed, facing: 0 });
/** Seconds from standing to a share of top speed. */
export function timeTo(share: number, pace: number): number {
  const p = runner(0), top = topSpeed(p.pace = pace);
  for (let t = 0; t < 20; t += STEP) { if (hypot(p.vx, p.vz) >= share * top) return t; steer(p, 0, -top, null, STEP); }
  return Infinity;
}
export function stoppingDistance(speed: number): number {
  const p = runner(speed); let far = 0;
  for (let i = 0; i < 600; i++) { steer(p, 0, 0, null, STEP); far += hypot(p.vx, p.vz) * STEP; }
  return far;
}
const wish = (deg: number, speed: number): [number, number] => [Math.sin(deg * Math.PI / 180) * speed, -Math.cos(deg * Math.PI / 180) * speed];
/** Speed at the moment at which they run the new way, degrees to the right. */
export function speedAfterTurn(speed: number, deg: number): number {
  const p = runner(speed), [x, z] = wish(deg, 9);
  for (let i = 0; i < 600; i++) { steer(p, x, z, null, STEP); if (Math.abs(Math.atan2(p.vx, -p.vz) * 180 / Math.PI - deg) < 3) return hypot(p.vx, p.vz); }
  return NaN;
}
export function evadesIn(speed: number, deg: number): SimEvent[] {
  const m = openPlayWith({}), p = Object.assign(m.state.players[1], { x: 0, z: 0, vx: 0, vz: -speed }); [p.wishX, p.wishZ] = wish(deg, 9); m.state.events.length = 0;
  for (let i = 0; i < 90; i++) move(m.state);
  return m.state.events.filter(e => e.type === 'evade');
}
export function reversed(speed: number, seconds: number): { vz: number; mostChange: number } {
  const p = runner(speed); let mostChange = 0;
  for (let t = 0; t < seconds; t += STEP) { const { vx, vz } = p; steer(p, 0, 9, null, STEP); mostChange = Math.max(mostChange, hypot(p.vx - vx, p.vz - vz)); }
  return { vz: p.vz, mostChange };
}
export function facingAfter({ speed, look }: { speed: number; look: number }): number { const p = runner(speed); for (let i = 0; i < 90; i++) steer(p, 0, -speed, look, STEP); return p.facing; }
/** The farthest a second tackler moves in one step when they join at full speed, over every side they can come from. */
export function longestStep(): number {
  let most = 0, joined = 0;
  for (const far of [1.1, 1.5]) for (let deg = 0; deg < 360; deg += 10) for (const speed of [5, 8]) {
    const a = deg * Math.PI / 180, m = match({ team: 1, carrier: [0, 0], foes: [[0, 0.9], [8, 8]] }), { state } = m, [first, p] = state.players, c = state.players[state.ball.holder];
    c.vz = speed; fate(state, 'tackle', true); attemptTackle(state, first, true);
    Object.assign(p, { x: c.x + Math.sin(a) * far, z: c.z + Math.cos(a) * far, vx: -Math.sin(a) * 9, vz: speed - Math.cos(a) * 9, facing: Math.atan2(-Math.sin(a), Math.cos(a)), thinks: NEVER });
    for (let i = 0; i < 20; i++) { const { x, z } = p; p.wishX = p.vx; p.wishZ = p.vz; fate(state, 'tackle', true); m.step(IDLE); if (p.mode === 'held') { joined++; most = Math.max(most, hypot(p.x - x, p.z - z)); } }
  }
  expect(joined).toBeGreaterThan(100); return most;
}
/** The highest speed of a sprinter whom somebody who is carried along runs into from the side and behind. */
export function shoved(): number {
  const { players } = openPlayWith({}).state, a = Object.assign(players[1], { x: 0, z: 0, vx: 0, vz: -9 }), b = Object.assign(players[8], { x: -0.4, z: 0.2, vx: 9, vz: -3, mode: 'held' as const });
  separate(players, STEP); void b; return hypot(a.vx, a.vz);
}
/** How far outside somebody ends up who runs over the touchline at full speed and on. */
export function offThePitch(): number { const m = openPlayWith({}), p = Object.assign(m.state.players[5], { x: 20, z: 0, vx: 9, vz: 0 }); for (let i = 0; i < 240; i++) { p.wishX = 20; p.wishZ = 0; move(m.state); } return p.x - 34; }
/** Running to a place so far ahead from standing: how far past it they get, how far off they stop, and how long it takes to be there. */
export function runningTo(far: number): { past: number; off: number; seconds: number } {
  const m = openPlayWith({}), p = Object.assign(m.state.players[1], { x: 0, z: 0, vx: 0, vz: 0 }); let past = 0, seconds = 0;
  for (let i = 0; i < 360; i++) { runTo(p, 0, -far, null); steer(p, p.wishX, p.wishZ, null, STEP); p.x += p.vx * STEP; p.z += p.vz * STEP; past = Math.max(past, -p.z - far); if (!seconds && -p.z > far - 0.3) seconds = i * STEP; }
  return { past, off: hypot(p.x, p.z + far), seconds };
}
function crowd(n: number, seconds: number, each: (players: PlayerState[]) => void): PlayerState[] {
  const { state } = openPlayWith({}), players = state.players.slice(0, n);
  players.forEach((p, i) => Object.assign(p, { x: Math.cos(i * 2.4) * (3 + i), z: Math.sin(i * 2.4) * (3 + i) }));
  // Everybody wants to be in the same place.
  for (let t = 0; t < seconds; t += STEP) { for (const p of players) { const far = hypot(p.x, p.z) || 1; p.wishX = -p.x / far * 6; p.wishZ = -p.z / far * 6; } move(state); separate(players, STEP); each(players); }
  return players;
}
export const crowded = (n: number, seconds: number): PlayerState[] => crowd(n, seconds, () => {});
export function closestPair(players: PlayerState[]): number { let least = Infinity; for (const a of players) for (const b of players) if (a.id < b.id) least = Math.min(least, hypot(a.x - b.x, a.z - b.z)); return least; }
export function longestStride(n: number, seconds: number): number {
  let most = 0, was: [number, number][] = [];
  crowd(n, seconds, players => { players.forEach((p, i) => { if (was[i]) most = Math.max(most, hypot(p.x - was[i][0], p.z - was[i][1])); }); was = players.map(p => [p.x, p.z]); });
  return most;
}
/** Speed of the carrier the user controls after five seconds with the stick held like this. */
export function settledSpeed(input: Partial<Input>): number {
  const m = openPlayWith({}), p = m.state.players[1];
  m.state.players.forEach((q, i) => { if (q !== p) Object.assign(q, { x: -30 + i * 2, z: 45 }); });
  Object.assign(p, { x: 0, z: 40 }); Object.assign(m.state.ball, { holder: 1, state: 'held' }); m.state.selected = 1;
  play(m, 5, input); return hypot(p.vx, p.vz);
}

// The ball

const freshBall = (seed = 27): BallState => Object.assign(openPlayWith({}).state.ball, { odd: stream(seed, 'bounce'), state: 'kick' });
interface Flight { ball: BallState; aim: { x: number; z: number }; seconds: number; gravity: number; highest: number; landing: { x: number; z: number; after: number }; before: { up: number; forward: number } }
/** A ball kicked from the hand towards the left, followed until the step in which it lands. */
export function kicked(range: number, height: number, seed?: number): Flight {
  const ball = freshBall(seed), aim = { x: -range * 0.6, z: -range * 0.8 }, seconds = launch(ball, [0, 0.6, 0], aim.x, aim.z, height);
  let highest = 0, gravity = 0, after = 0, was = { ...ball };
  while (ball.bounces === 0) { was = { ...ball }; stepBall(ball, STEP); after += STEP; if (ball.bounces === 0) { gravity = (ball.vy - was.vy) / STEP; highest = Math.max(highest, ball.y); } }
  // Where the straight line from the step before meets the ground.
  const u = (was.y - 0.095) / -was.vy;
  return { ball, aim, seconds, gravity, highest, landing: { x: was.x + was.vx * u, z: was.z + was.vz * u, after: after - STEP + u }, before: { up: was.vy - 9.81 * u, forward: hypot(was.vx, was.vz) } };
}
export function bounce({ ball, before }: Flight): { up: number; forward: number } {
  // Speed upwards at the ground, from the height and speed at the end of the step.
  return { up: Math.sqrt(ball.vy ** 2 + 2 * 9.81 * (ball.y - 0.095)) / -before.up, forward: hypot(ball.vx, ball.vz) / before.forward };
}
/** How far to the right of its first path the ball comes to rest, metres. */
export function hopsOf(seed: number): number {
  const { ball } = kicked(30, 12, seed); for (let i = 0; i < 900; i++) stepBall(ball, STEP);
  return ball.x * 0.8 - ball.z * 0.6;
}
export function rolling(speed: number): { stopsAfter: number; height: number } {
  const ball = Object.assign(freshBall(), { x: 0, y: 0.095, z: 0, vx: speed, vy: 0, vz: 0, bounces: 1, state: 'loose' }); let t = 0;
  while (hypot(ball.vx, ball.vy, ball.vz) > 0 && t < 30) { stepBall(ball, STEP); t += STEP; }
  return { stopsAfter: t, height: ball.y };
}
export function pickedUpBy({ away, height = 0.095, ...player }: { away: number; height?: number } & Partial<PlayerState>): boolean {
  const { state } = openPlayWith({}), p = Object.assign(state.players[3], { x: 0, z: 0 }, player);
  Object.assign(state.ball, { x: away, y: height, z: 0, holder: -1, state: 'loose' });
  if (!reachable(state, p)) return false;
  gather(state, p); return state.ball.holder === 3 && state.ball.state === 'held';
}
/** The user's shirt 10 runs up the screen with the ball. */
export function running(seconds: number): Match { const m = openPlayWith({}); Object.assign(m.state.ball, { holder: 1, state: 'held' }); return play(m, seconds, { y: 1, x: 0.3 }); }
export function gapToHolder({ state: { ball, players } }: Match): number { const p = players[ball.holder]; return hypot(ball.x - p.x, ball.z - p.z); }
/** From the user's player to the ball, wherever it is. */
const toBall = ({ state: { ball, players, selected } }: Match): number => hypot(ball.x - players[selected].x, ball.z - players[selected].z);

// Passing

type Place = readonly [x: number, z: number, mode?: PlayerState['mode']];
/** The user's player 0 has the ball, the others are where they are put, and everybody else is far away. */
export function match({ carrier, mates = [], foes = [], team = 0 }: { carrier: Place; mates?: readonly Place[]; foes?: readonly Place[]; team?: Team }): Match {
  const m = openPlayWith({ attacking: team }), own = team * 7, away = 7 - own, all = m.state.players;
  all.forEach((p, i) => Object.assign(p, { x: (i % 7) * 1.5 - 4, z: p.team === 0 ? 56 : -56, mode: 'free', vx: 0, vz: 0 }));
  const put = (i: number, [x, z, mode = 'free']: Place) => Object.assign(all[i], { x, z, mode, busy: mode === 'down' ? 9 : 0 });
  put(own, carrier); mates.forEach((p, i) => put(own + 1 + i, p)); foes.forEach((p, i) => put(away + i, p));
  Object.assign(m.state.ball, { holder: own, state: 'held', last: own, x: carrier[0], y: 1, z: carrier[1] });
  if (team === 0) m.state.selected = 0;
  return m;
}
export const line = (setup: Parameters<typeof match>[0]): MatchState => match(setup).state;
/** Presses a button for a moment. Whether anything came of it. */
export function tap(m: Match, button: Press): boolean {
  const told = () => { const { queued, pass: p, stats, ruck } = m.state; return JSON.stringify([queued, p && [p.by, p.to, p.side], stats, ruck?.committed]); }, before = told();
  m.step({ ...IDLE, [button]: true }); const did = m.events.length > 0 || told() !== before;
  m.step(IDLE); return did;
}
const upTo = (m: Match, done: (s: MatchState) => boolean, seconds = 3) => playUntil(m, done, seconds);
const inTheAir = (m: Match) => upTo(m, s => s.ball.state === 'pass');
/** Across the pitch to somebody on that side. */
export function wayOf(team: Team, side: Side): number {
  const back = team === 0 ? 1 : -1, m = match({ team, carrier: [0, 0], mates: [[-5, back], [5, back]] });
  pass(m.state, side, false); return m.state.players[m.state.pass!.to].x;
}
export function startPass(far: number): { long: boolean; releaseIn: number; leavesAfter: number } {
  const m = match({ carrier: [0, 0], mates: [[-far, 0.5]] }); m.state.events.length = 0; pass(m.state, 'L', false);
  const e = m.state.events.find(e => e.type === 'pass')!, { time } = m.state; inTheAir(m);
  return { long: e.long, releaseIn: e.releaseIn, leavesAfter: m.state.time - time };
}
export function caughtAt(speed: number): { holder: number; jump: number; speed: number } {
  const m = match({ carrier: [0, 0], mates: [[-7, 2]] }), { state } = m, { ball, players: [a, b] } = state;
  a.vz = b.vz = -speed; runs(m, 0, -speed); pass(state, 'L', false); let was = { ...ball };
  upTo(m, s => { if (s.ball.state === 'pass') { b.wishZ = -speed; was = { ...ball }; } return s.ball.holder === 1; }, 3);
  return { holder: ball.holder, jump: hypot(ball.x - was.x, ball.z - was.z), speed: hypot(b.vx, b.vz) };
}
/** A long pass by the user to the left, just thrown, with somebody on either side of who gets it. */
/** How fast a receiver runs who ran like this at the pass when nobody touches the stick: as they catch it, a third of a second after that, and two seconds after that. */
export function atSpeed(speed: number): { atCatch: number; after: number; later: number } {
  const m = match({ carrier: [0, 0], mates: [[-6, 2]] }), { state } = m, q = state.players[1], pace = (): number => hypot(q.vx, q.vz); q.vz = state.players[0].vz = -speed; q.wishZ = -speed;
  m.step({ ...IDLE, y: 1, left: true }); playUntil(m, s => s.ball.holder === 1, 2); const atCatch = pace(); play(m, 1 / 3); const after = pace(); play(m, 2); return { atCatch, after, later: pace() };
}
export function passing(): Match { const m = match({ carrier: [0, 0], mates: [[-9, 1], [4, 3], [-14, 3]] }); pass(m.state, 'L', false); return inTheAir(m); }
/** Who has the ball, one after the other, if a pass to the right is asked for while one to the left is in the air. */
export function queuedPass(): number[] {
  const m = passing(), had: number[] = []; m.state.players[2].x = -4; tap(m, 'right');
  for (let i = 0; i < 180; i++) { m.step(IDLE); const { holder } = m.state.ball; if (holder >= 0 && holder !== had.at(-1)) had.push(holder); }
  return had;
}
/** Whether a defender right beside the ball gets it when they go for it at this share of its flight. */
export function interceptAt(share: number): boolean {
  const m = passing(), { state } = m; upTo(m, s => s.pass!.time / s.pass!.flight >= share);
  const foe = Object.assign(state.players[7], { x: state.ball.x, z: state.ball.z - 0.5, vx: state.ball.vx }); tryIntercept(state, foe); m.step(IDLE);
  return state.ball.holder === 7;
}
export function intercepted(): Match { const m = match({ carrier: [0, 0], mates: [[-9, 1]], foes: [[-5, -0.3]] }); pass(m.state, 'L', false); inTheAir(m); tryIntercept(m.state, m.state.players[7]); return upTo(m, s => s.ball.holder === 7, 1); }
/** Seconds until the user's defender can try again after a tackle or an interception that came to nothing. */
/** Going for a pass that can be reached, and for one that cannot: what is announced, and how far off the moment was. */
export function attempts() {
  const go = (x: number, onside = true) => {
    const m = match({ carrier: [0, 0], mates: [[-12, 1]], foes: [[x, 0.3]] }), { state } = m, told: string[] = []; let at = -1, got = -1, t = 0; pass(state, 'L', false); inTheAir(m); state.players[7].onside = onside; if (!onside) state.onsideIn = 5; tryIntercept(state, state.players[7]);
    for (const e of state.events) if (e.type === 'intercept') { told.push(e.type); at = e.in; }
    for (; t < 1; t += STEP) { m.step(IDLE); for (const e of m.events) if ('player' in e && e.player === 7) told.push(e.type); if (got < 0 && state.ball.holder === 7) got = t; }
    return { told, off: Math.abs(got - at), got: got >= 0 };
  };
  return { good: go(-8), missed: go(-30), offside: go(-8, false) };
}
export function lockAfter(button: 'main' | 'read'): number {
  const m = match({ team: 1, carrier: [0, 0], foes: [[0, 6]] }); m.state.selected = 0; tap(m, button);
  const { lock } = m.state.players[0]; return lock > 0 ? 2 * STEP + lock : 0;
}
export function passToFallenReceiver(): Match {
  const m = match({ carrier: [0, 0], mates: [[-7, 1]] }); pass(m.state, 'L', false); inTheAir(m); Object.assign(m.state.players[1], { mode: 'down', busy: 3 });
  return upTo(m, s => s.ball.state !== 'pass');
}

// Tackling

const DEG = Math.PI / 180;
interface Meeting { /** Carrier's speed, m/s. */ speed?: number; /** Where the tackler is as the carrier sees them, degrees to the right, and how far. */ from?: number; gap?: number; /** Which way they look, degrees off the carrier. */ faces?: number; tackle?: number; seed?: number; difficulty?: Difficulty; mates?: readonly Place[] }
/** The user's player 0 runs up the screen with the ball, and opponent 7 is close by. */
function meeting({ speed = 5, from = 0, gap = 1, faces = 0, tackle = 70, seed = 1, difficulty = 'medium', mates = [] }: Meeting = {}): Match {
  const x = Math.sin(from * DEG) * gap, z = -Math.cos(from * DEG) * gap, m = match({ carrier: [0, 0], mates, foes: [[x, z]] }), { state } = m, [c] = state.players, foe = state.players[7];
  Object.assign(state, { setup: { ...SETUP, seed, difficulty } }); state.dice.tackle = stream(seed, 'tackle'); state.events.length = 0;
  Object.assign(c, { vz: -speed, wishZ: -speed, facing: 0 }); Object.assign(foe, { tackle, facing: Math.atan2(-x, z) + faces * DEG });
  for (const p of state.players) if (p.id > 7) p.onside = false;
  return m;
}
/** A meeting in which the tackle comes off, right after it. */
function caught(setup: Meeting = {}): Match {
  for (let seed = 1; ; seed++) { const m = meeting({ tackle: 99, seed, ...setup }); if (attemptTackle(m.state, m.state.players[7], true) === 'hit') return m; }
}
const events = <T extends SimEvent['type']>(m: Match, type: T) => m.events.filter(e => e.type === type) as Extract<SimEvent, { type: T }>[];

export const tackled = (): Match & { carrier: number } => Object.assign(caught(), { carrier: 0 });
export const held = (): Match => caught({ mates: [[-5, 2], [5, 2]] });
/** All phases that the next seconds go through. */
export function phasesSeen(m: Match, seconds: number): Phase[] {
  const seen = [m.state.phase];
  for (let t = 0; t < seconds; t += STEP) { m.step(IDLE); if (m.state.phase !== seen.at(-1)) seen.push(m.state.phase); }
  return seen;
}
/** Seconds during which the carrier can offload. */
export function offloadWindow({ difficulty }: { difficulty: Difficulty }): number {
  const m = caught({ difficulty, mates: [[-5, 4]] }); let n = 0;
  while (m.buttons().left?.id === 'offloadL' && m.buttons().left!.enabled) { m.step(IDLE); n++; }
  return n * STEP;
}
export function offloadAfterTackle(): boolean { const m = held(); playUntil(m, s => s.phase === 'ruck', 2); return tap(m, 'left'); }
export function offloaded() {
  const m = caught({ mates: [[-5, 3], [5, 3]] }), phases = [m.state.phase]; let leftAfter = 0;
  m.state.players[1].wishZ = -5;
  for (let t = 0; m.state.ball.holder !== 1 && t < 3; t += STEP) { m.step({ ...IDLE, left: t === 0 }); if (m.state.ball.holder === 0) leftAfter = t + STEP; if (m.state.phase !== phases.at(-1)) phases.push(m.state.phase); }
  const { players: p, ball, stats } = m.state; return { phases, holder: ball.holder, carrier: p[0].mode, tackler: p[7].mode, offloads: stats.offloads[0], leftAfter };
}
/** How far away a carrier who stands still can be and yet have to deal with the user's defender. */
export function tackleReach({ manual }: { manual: boolean }): number {
  for (let gap = 3; gap > 0.7; gap -= 0.02) {
    const m = match({ team: 1, carrier: [0, 0], foes: [[0, gap]] }), { state } = m; state.selected = 0; for (const p of state.players) if (p.id > 0 && p.id < 7) p.onside = false;
    state.players[0].facing = 0; m.step({ ...IDLE, main: manual });
    if (state.phase === 'tackle' || events(m, 'evade').length) return gap;
  }
  return 0;
}
/** How long somebody is busy with a tackle that came to nothing. */
export function actionTime(_: 'miss'): number {
  const m = match({ team: 1, carrier: [0, 0], foes: [[0, 6]] }); m.state.selected = 0; m.step({ ...IDLE, main: true }); let n = 1;
  while (m.state.players[0].mode === 'busy') { m.step(IDLE); n++; }
  return n * STEP;
}
/** Share of tackles that come off. */
export function tackleRate(setup: Meeting): number {
  let hits = 0;
  for (let seed = 1; seed <= 600; seed++) { const { state } = meeting({ seed, ...setup }); if (attemptTackle(state, state.players[7], true) === 'hit') hits++; }
  return hits / 600;
}
/** All the ways in which so many carriers beat a tackler who comes from anywhere. */
export function evasionsIn(n: number): Set<string> {
  const seen = new Set<string>();
  for (let seed = 1; seed <= n; seed++) { const m = meeting({ seed, tackle: 30, speed: 7, from: seed * 137.5 % 360 }); attemptTackle(m.state, m.state.players[7], true); for (const e of m.state.events) if (e.type === 'evade') seen.add(e.how); }
  return seen;
}
/** A carrier who beats somebody right ahead of them, for 0.6 s. */
export function beaten() {
  for (let seed = 1; ; seed++) {
    const m = meeting({ seed, tackle: 30, speed: 7, gap: 1.4 }), [c] = m.state.players, was = c.x; runs(m, 0, -7);
    if (attemptTackle(m.state, m.state.players[7], true) !== 'miss') continue;
    const how = m.state.events.flatMap(e => (e.type === 'evade' ? [e.how] : []))[0]; let largest = 0, slowest = 9;
    for (let t = 0; t < 0.6; t += STEP) { const { x, z } = c; m.step(IDLE); largest = Math.max(largest, hypot(c.x - x, c.z - z)); slowest = Math.min(slowest, hypot(c.vx, c.vz) / 7); }
    return { how, aside: Math.abs(c.x - was), largest, slowest };
  }
}
/** One tackler from ahead, and a second from the side a moment later. */
export function doubleTackle() {
  const m = caught({ speed: 8, gap: 1.5 }), { players } = m.state, late = players[8], steps: number[] = [], hits = [7], down = new Set<number>(); let was = players.map(p => [p.x, p.z]);
  for (let t = 0; t < 1.5; t += STEP) {
    if (Math.abs(t - 0.1) < STEP / 2) Object.assign(late, { x: players[0].x + 1.05, z: players[0].z, facing: -Math.PI / 2, onside: true, mode: 'free', vx: -5, vz: -4 });
    was = players.map(p => [p.x, p.z]); m.step(IDLE);
    for (const i of [0, 7, 8]) { steps.push(hypot(players[i].x - was[i][0], players[i].z - was[i][1])); if (players[i].mode === 'down') down.add(i); }
    hits.push(...events(m, 'hit').map(e => e.tackler));
  }
  return { steps, hits, down: [...down].sort() };
}
export const largestStep = ({ steps }: { steps: number[] }): number => Math.max(...steps);
const FROM = { front: 0, right: 90, behind: 180, left: -90 };
/** Where the tackler is once they have hold of the carrier, against where the move wants them. */
export function placesAfterHit(side: keyof typeof FROM) {
  const m = caught({ from: FROM[side], gap: 1.05 }), hit = m.state.hold!.hit, h = HITS[hit]; play(m, 0.2);
  const [c] = m.state.players, p = m.state.players[7], s = Math.sin(c.facing), k = Math.cos(c.facing);
  return { hit, off: hypot(p.x - (c.x + h.x * k - h.z * s), p.z - (c.z + h.x * s + h.z * k)), turned: Math.abs(wrapAngle(p.facing - c.facing - h.turn)) };
}
/** A tackle to its end. `frees` lets the ball go, so that nobody has to stay down for it. */
export function broughtDown(speed: number, side: keyof typeof FROM = 'front', { frees = false } = {}) {
  const m = caught({ speed, from: FROM[side] }), [c] = m.state.players, start = { x: c.x, z: c.z }; let ground = { x: 0, z: 0 }, target = { x: 0, z: 0 };
  const rises: { player: number; in: number; at: number; took: number }[] = [];
  for (let t = 0; t < 4; t += STEP) {
    m.step(IDLE);
    for (const e of events(m, 'grounded')) if (e.player === 0) { ground = { x: c.x, z: c.z }; target = { x: e.x, z: e.z }; if (frees) Object.assign(m.state.ball, { holder: -1, state: 'dead' }); }
    for (const e of events(m, 'getUp')) rises.push({ player: e.player, in: e.in, at: t, took: 0 });
    for (const r of rises) if (!r.took && m.state.players[r.player].mode === 'free') r.took = t - r.at;
    if (t < 1) for (const p of m.state.players) if (p.id && p.id !== 7) p.x = 30;
  }
  const end = frees ? target : { x: c.x, z: c.z };
  return { on: start.z - end.z, aside: Math.abs(end.x - start.x), afterGround: hypot(end.x - ground.x, end.z - ground.z), missesTarget: hypot(end.x - target.x, end.z - target.z), rises: rises.sort((a, b) => a.player - b.player) };
}
export function hitAgainst(tackler: Partial<PlayerState>): string { const { state } = meeting({ tackle: 99 }), p = Object.assign(state.players[7], tackler); return attemptTackle(state, p, true); }
/** Going for somebody whose arms have begun to pass. */
export function lateTackle() {
  const m = meeting({ tackle: 99, mates: [[-5, 1]] }), { state } = m; pass(state, 'L', false); fate(state, 'tackle', true); const result = attemptTackle(state, state.players[7], true);
  playUntil(m, s => s.ball.holder === 1, 2); return { result, carrier: state.players[0].mode, holder: state.ball.holder, phase: state.phase };
}
/** The longest that somebody who hits both Pass buttons all the time, and runs straight on, keeps the ball in open play, seconds. */
export function longestSpell(seed: number): number {
  const m = createMatch({ ...SETUP, seed, difficulty: (['easy', 'medium', 'hard', 'expert'] as const)[seed % 4], userKicks: seed % 4 < 2 }), { state } = m; let most = 0, now = 0;
  for (let n = 0; state.phase !== 'fullTime' && n < 60 * 600; n++) { const main = m.buttons().main?.id; m.step({ ...IDLE, ...(main === 'kickOff' || main === 'convert' ? bot(m) : { y: 1, left: n % 8 < 3, right: n % 8 > 4 }) }); now = state.phase === 'open' && state.attacking === 0 ? now + STEP : 0; most = Math.max(most, now); }
  return most;
}
/** An opponent runs straight at the user's player, who presses Tackle so many seconds before they are in reach. */
export function pressedEarly(seconds: number): string {
  const m = match({ team: 1, carrier: [0, -8], foes: [[0, 6]] }), { state } = m, c = state.players[7], reach = 1.6; state.selected = 0; Object.assign(c, { vz: 8, wishZ: 8 }); for (const p of state.players) if (p.team === 0 && p.id) p.onside = false;
  for (let t = 0; t < 4; t += STEP) {
    const p = state.players[0], gap = hypot(c.x - p.x, c.z - p.z), pace = hypot(c.vx - p.vx, c.vz - p.vz); c.wishZ = 8; fate(state, 'tackle', true);
    m.step({ ...IDLE, main: gap - reach <= pace * seconds }); for (const e of m.events) if (e.type === 'hit' || e.type === 'miss') return e.type;
  }
  return 'nothing';
}
/** The share of tackles by the user's own player that come off: when they never press, press as the carrier comes into reach, or press from too far away. */
export function tacklesBy(when: 'never' | 'timed' | 'early'): number {
  let hits = 0, all = 0; const at = { never: 0, timed: 1.8, early: 4.5 }[when];
  for (let seed = 1; seed <= 60; seed++) {
    const m = createMatch({ ...SETUP, seed, userKicks: seed % 4 < 2 }), { state } = m;
    while (state.phase !== 'fullTime') {
      const main = m.buttons().main?.id, p = state.players[state.selected], c = state.ball.holder >= 7 ? state.players[state.ball.holder] : null, near = c !== null && state.phase === 'open' && hypot(c.x - p.x, c.z - p.z) < at, id = p.id;
      m.step({ ...IDLE, ...(main === 'kickOff' || main === 'convert' ? bot(m) : { y: state.attacking === 0 ? 1 : 0, main: near }) });
      for (const e of m.events) if (e.type === 'hit' && e.tackler === id) { hits++; all++; } else if (e.type === 'miss' && e.player === id) all++;
    }
  }
  return hits / all;
}
/** How close two players who do not hold on to each other are when everybody is put in their places. */
export function closestInPlace(matches: number): number {
  let least = Infinity;
  for (let seed = 1; seed <= matches; seed++) {
    const m = createMatch({ ...SETUP, seed, autoplay: true }), { players } = m.state;
    while (m.state.phase !== 'fullTime') { m.step(IDLE); if (m.events.some(e => e.type === 'setPiece')) for (const p of players) for (const q of players) if (p.id < q.id && (p.mode !== 'bound' || q.mode !== 'bound')) least = Math.min(least, hypot(p.x - q.x, p.z - q.z)); }
  }
  return least;
}
/** Somebody who gets up where somebody else stands: how far apart the two are at the end, and who has moved how far. */
export function risesUnder(mode: 'free' | 'bound') {
  const { players } = openPlayWith({}).state, a = Object.assign(players[1], { x: 0, z: 0, vx: 0, vz: 0, mode, busy: 0, rise: 0 }), b = Object.assign(players[8], { x: 0.1, z: 0, vx: 0, vz: 0, mode: 'down' as const, busy: 1.2, rise: 1.2, slide: 0 }); let most = 0;
  for (let i = 0; i < 60; i++) { const { x, z } = b; separate(players, STEP); most = Math.max(most, hypot(b.x - x, b.z - z) / STEP); }
  return { apart: hypot(a.x - b.x, a.z - b.z), moved: hypot(a.x, a.z), fastest: most };
}
/** How close two tacklers of the same carrier come to each other once both have hold of them. */
export function tacklersApart(matches: number) {
  let least = Infinity, pairs = 0, last = -1;
  for (let seed = 1; seed <= matches; seed++) {
    const m = createMatch({ ...SETUP, seed, autoplay: true }), { state } = m;
    while (state.phase !== 'fullTime') {
      m.step(IDLE); const { hold, players } = state; if (!hold || hold.second < 0 || hold.time - hold.joined < timing.align || hold.time >= timing.fallAfter) continue;
      const a = players[hold.tackler], b = players[hold.second]; least = Math.min(least, hypot(a.x - b.x, a.z - b.z)); if (last !== hold.second * 1e6 + Math.round((state.time - hold.time) * 60)) { pairs++; last = hold.second * 1e6 + Math.round((state.time - hold.time) * 60); }
    }
  }
  return { least, pairs };
}

// Rucks

/** Sets a stream of chance so that its next number is as low or as high as it gets. */
function fate(state: MatchState, of: StreamName, low: boolean): void {
  for (let at = 1; ; at++) { const x = roll({ at }); if (low ? x < 0.05 : x > 0.98) { state.dice[of] = { at }; return; } }
}
/** Everybody around a tackle about to happen: shirt 13 has the ball, their team behind them and the others in front. `far` stretches it. */
const AROUND: readonly Place[] = [[-1.5, 5], [9, 6], [16, 8], [3, 4], [0, 0], [-8, 7], [-4, 4]], AHEAD: readonly Place[] = [[0, -1], [-3, -4], [4, -5], [-9, -6], [10, -6], [18, -8], [1, -16]];
interface RuckSetup { team?: Team; far?: number; seed?: number; /** Shirts of the side with the ball who lie on the ground. */ fallen?: readonly number[] }
function lineUp(m: Match, { team = 0, far = 1, seed = 1, fallen = [] }: RuckSetup = {}): Match {
  const { state } = m, s = team === 0 ? 1 : -1;
  state.players.forEach((p, id) => {
    const own = p.team === team, [x, z] = (own ? AROUND : AHEAD)[id % 7], near = own ? id % 7 === 4 : id % 7 === 0, k = near ? 1 : far, down = own && fallen.includes(p.shirt);
    Object.assign(p, { x: x * k * s, z: z * k * s, vx: 0, vz: near && own ? -5 * s : 0, wishX: 0, wishZ: 0, facing: (own ? 0 : Math.PI) + (team === 0 ? 0 : Math.PI), mode: down ? 'down' : 'free', act: null, busy: down ? 30 : 0, lock: 0, dodge: 0, slide: 0, rise: 0, onside: true });
  });
  const holder = team * 7 + 4; Object.assign(state, { attacking: team, pass: null, selected: 2 }); Object.assign(state.ball, { holder, last: holder, state: 'held' });
  if (state.phase !== 'open') enter(state, 'open');
  state.dice.ruck = stream(seed, 'ruck'); fate(state, 'tackle', true); attemptTackle(state, state.players[(1 - team) * 7], true);
  return playUntil(m, q => q.phase === 'ruck', 1);
}
/** A ruck that has just begun. */
export const rucking = (setup: RuckSetup = {}): Match => lineUp(openPlayWith({}), setup);
export function commitAt(seconds: number): boolean { return tap(play(rucking(), seconds - STEP), 'main'); }
export function decisionTimes(n: number): number[] {
  return Array.from({ length: n }, (_, seed) => { const m = rucking({ seed, far: 0.5 + seed % 20 / 5 }); playUntil(m, s => s.ruck?.winner !== null, 5); return m.state.ruck!.time; });
}
export function afterRuck(how: 'kept' | 'lost', setup: RuckSetup = {}): Match {
  const m = rucking(setup); fate(m.state, 'ruck', how === 'kept'); m.state.ruck!.quality = 0;
  return playUntil(m, s => s.phase === 'open' && s.ruck === null, 8);
}
/** Seconds until the ball is out of a full ruck, for whoever wins it and from wherever the one who fetches it starts, as the side with the ball sees it from the middle. */
export function outOfRuck(how: 'kept' | 'lost', x: number, z: number): number {
  const m = rucking(), { state } = m; fate(state, 'ruck', how === 'kept'); state.players[5].x = state.players[12].x = 33;
  playUntil(m, s => s.ruck!.winner !== null, 5); const r = state.ruck!, p = state.players.find(q => q.team === r.winner && q.mode === 'free')!, from = r.time;
  Object.assign(p, { x: r.x + x, z: r.z + z, vx: 0, vz: 0 }); r.digger = p.id; r.digs = -1;
  for (let t = 0; t < 10; t += STEP) { m.step(IDLE); if (!state.ruck) return t; } void from; return Infinity;
}
/** A defender is at a ruck long before anybody of the side with the ball. What they do there, how far they are from where the move wants them, and how long after winning the ball they have it. */
export function firstOver() {
  const m = rucking(), { state } = m, r = state.ruck!; for (const p of state.players) if (p.team === 0 && p.id !== r.tackled) Object.assign(p, { x: p.id * 5 - 15, z: 45 }); fate(state, 'ruck', false); r.who.fill(-1, 1); let role = '', stealer = -1, off = 9, won = 0;
  Object.assign(state.players[8], { x: r.x + 1, z: r.z - 3 }); r.who[HOLDS.ruck.length] = 8;
  for (let t = 0; t < 5 && state.ruck; t += STEP) {
    m.step(IDLE); for (const e of events(m, 'join')) { role = e.role; stealer = e.player; } if (r.winner === null) { const p = state.players[8], { x, z } = HOLDS.steal[1]; off = hypot(p.x - r.x - x, p.z - r.z - z); } else won += STEP;
  }
  return { role, off, after: won, holder: state.ball.holder === stealer ? 'stealer' : `player ${state.ball.holder}` };
}
/** The rucks of sixteen matches: how many there are, in how many somebody walks through others, and how many last more than four seconds. */
export function crowds(): { rucks: number; jams: number; long: number } {
  let rucks = 0, jams = 0, long = 0;
  for (let seed = 1; seed <= 16; seed++) {
    const [m, thumbs] = wholeMatch(seed, bot), { state } = m; let r = state.ruck, jam = false, time = 0;
    checkEnd(m, thumbs, () => {
      if (state.ruck !== r) { if (r) { rucks++; if (jam) jams++; if (time > 4) long++; } r = state.ruck; jam = false; } if (!r) return; time = r.time;
      if (r.digger >= 0 && state.players[r.digger].act === 'through') jam = true;
    });
  }
  return { rucks, jams, long };
}
/** Follows who has been told to hold on to whom, and compares it with who is there. */
export function bindings(): { joins: number; wrong: string[] } {
  let joins = 0; const wrong: string[] = [];
  for (let seed = 1; seed <= 12; seed++) {
    const [m, thumbs] = wholeMatch(seed, bot), { state } = m; let told = new Map<number, [hold: 'ruck' | 'steal', slot: number, on: number, also: number]>(), r = state.ruck;
    checkEnd(m, thumbs, () => {
      if (state.ruck !== r) { r = state.ruck; told = new Map(); } if (!r) return;
      for (const e of events(m, 'join')) { joins++; told.set(e.player, [e.hold, e.slot, e.on, e.also]); if (HOLDS[e.hold][e.slot].role !== e.role) wrong.push(`seed ${seed}: ${e.role}`); } for (const e of events(m, 'bind')) told.set(e.player, [told.get(e.player)![0], told.get(e.player)![1], e.on, e.also]);
      if (r.winner !== null) return;
      const at = (slot: number | undefined): number => slot === undefined ? -1 : [...told].find(([id, [hold, n]]) => hold === 'ruck' && n === slot && state.players[id].mode === 'bound')?.[0] ?? -1;
      for (const [id, [hold, n, on, also]] of told) { const slot: Slot = HOLDS[hold][n]; if (on !== (hold === 'ruck' ? at(slot.on) : -1) || also !== (hold === 'ruck' ? at(slot.also) : -1)) wrong.push(`seed ${seed}, ${state.time.toFixed(2)} s: player ${id} in ${hold} ${n} has ${on} and ${also}`); }
    });
  }
  return { joins, wrong: wrong.slice(0, 5) };
}
/** The phase after a ball has been lost in a ruck when time has been up for so long, to a side that is so many points ahead. */
export function lostAfterTime(ahead: number, late: number): Phase { const m = rucking(), { state } = m; Object.assign(state, { lastPlay: true, clock: 0, late, score: [10 - ahead, 10] }); fate(state, 'ruck', false); return playUntil(m, s => s.phase !== 'ruck', 8).state.phase; }
/** The same with everybody who is free standing shoulder to shoulder round the ruck. */
export function outOfCrowd(how: 'kept' | 'lost'): number {
  const m = rucking(), { state } = m; fate(state, 'ruck', how === 'kept'); playUntil(m, s => s.ruck!.winner !== null, 5);
  const r = state.ruck!, ring = state.players.filter(p => p.mode === 'free' && p.team !== r.winner), digger = state.players.find(q => q.team === r.winner && q.mode === 'free')!;
  // One who has nowhere to go does not move. The body on the ground is no way out here.
  const hold = (): void => ring.forEach((p, i) => { const a = i / ring.length * 2 * Math.PI; Object.assign(p, { x: r.ballX + Math.sin(a) * 0.62, z: r.ballZ + Math.cos(a) * 0.62, vx: 0, vz: 0, mode: 'bound' }); });
  Object.assign(digger, { x: r.x + 2.4, z: r.z, vx: 0, vz: 0 }); r.digger = digger.id; r.digs = -1;
  for (let t = 0; t < 12; t += STEP) { hold(); m.step(IDLE); if (!state.ruck) return t; } return Infinity;
}
export function keptRucks(n: number): Match {
  const m = openPlayWith({});
  for (let i = 0; i < n; i++) { lineUp(m); fate(m.state, 'ruck', true); playUntil(m, s => s.phase === 'open' && s.ruck === null, 8); }
  return m;
}
export function whoDigs() {
  const dug = (m: Match) => { let who = -1; playUntil(m, () => { for (const e of events(m, 'dig')) who = e.player; return who >= 0; }, 8); return m.state.players[who]; };
  const m = rucking(); fate(m.state, 'ruck', true); const usual = dug(m).shirt;
  const n = rucking({ fallen: [9] }), { x, z } = n.state.ruck!; fate(n.state, 'ruck', true);
  const nearest = n.state.players.filter(p => p.team === 0 && p.mode === 'free').sort((a, b) => hypot(a.x - x, a.z - z - 1.12) - hypot(b.x - x, b.z - z - 1.12))[0].id;
  return { usual, whenShirt9IsDown: dug(n).id === nearest ? 'nearest' : 'somebody else' };
}
export function ruckPlaces({ commit = false } = {}) {
  const m = rucking(), { state } = m, { players } = state, roles: string[] = [], joined: [number, number] = [0, 0]; let largest = 0, off = 0, turned = 0;
  for (let t = 0; state.ruck?.winner === null && t < 5; t += STEP) {
    const was = players.map(p => [p.x, p.z]); m.step({ ...IDLE, main: commit && t < 0.1 });
    for (const e of events(m, 'join')) { roles.push(e.role); joined[players[e.player].team]++; }
    players.forEach((p, i) => { largest = Math.max(largest, hypot(p.x - was[i][0], p.z - was[i][1])); });
  }
  const r = state.ruck!;
  HOLDS.ruck.forEach(({ x, z, turn }, n) => { if (r.who[n] < 0 || r.since[n] < 0 || r.time - r.since[n] < 0.2) return; const p = players[r.who[n]]; off = Math.max(off, hypot(p.x - r.x - x, p.z - r.z - z)); if (n) turned = Math.max(turned, Math.abs(wrapAngle(p.facing - turn))); });
  return { roles, joined, largest, off, turned };
}
/** Where the ball of a ruck lies as the side that brought it in sees it from the middle, metres to the right and back. */
export function ballInRuck(team: Team): [number, number] { const { ruck: r } = play(rucking({ team }), 0.6).state, s = team === 0 ? 1 : -1; return [(r!.ballX - r!.x) * s, (r!.ballZ - r!.z) * s]; }
/** Somebody goes to ground just inside a touchline, and their side keeps the ball. What comes after the ruck. */
export function ruckOnTheLine(side: -1 | 1, team: Team): Phase {
  const m = rucking({ team }), { state } = m, r = state.ruck!, by = side * 33.7 - state.players[r.tackled].x; fate(state, 'ruck', true);
  for (const p of state.players) p.x = p.id === r.tackled ? p.x + by : Math.max(-33, Math.min(33, p.x + by)); r.x += by; r.ballX += by; state.ball.x += by;
  playUntil(m, s => s.phase !== 'ruck', 8); return state.phase;
}
/** The way out of a ruck, from the moment at which the scrum-half bends down. */
export function digging() {
  const m = rucking(), { state } = m; fate(state, 'ruck', true); let releaseIn = 0, digger = -1, inHandsAfter = 0, leavesAfter = 0; const phases = [state.phase];
  for (let t = 0, from = 0; t < 8 && !leavesAfter; t += STEP) {
    m.step(IDLE); if (state.phase !== phases.at(-1)) phases.push(state.phase);
    for (const e of events(m, 'dig')) { ({ releaseIn, player: digger } = e); from = t; }
    if (digger >= 0 && !inHandsAfter && state.ball.holder === digger) inHandsAfter = t - from;
    if (inHandsAfter && state.ball.state === 'pass') leavesAfter = t - from;
  }
  m.step(IDLE); if (state.phase !== phases.at(-1)) phases.push(state.phase);
  return { releaseIn, inHandsAfter, leavesAfter, phases };
}
export function digsAlone() {
  const m = rucking({ fallen: [10, 11, 12, 14, 15] }), digger = m.state.ruck!.digger; fate(m.state, 'ruck', true); playUntil(m, s => s.phase === 'open' && s.ball.holder >= 0, 8);
  return { holder: m.state.ball.holder === digger ? 'digger' : m.state.ball.holder, phase: m.state.phase };
}

// Kicks

export const SEEDS: readonly number[] = [1, 2, 3, 5, 8, 13, 21, 34];
/** The user's shirt 10 has the ball at a place, on the way up the screen, and everybody else is out of the way behind them. */
function kicker(z = 0, x = 0, seed = 1): Match {
  const m = openPlayWith({ attacking: 0, selected: 1 }), { state } = m; Object.assign(state, { setup: { ...SETUP, seed } }); state.dice.kick = stream(seed, 'kick');
  state.players.forEach((p, i) => Object.assign(p, { x: (i % 7) * 1.5 - 4, z: p.team === 0 ? 56 : -56, vx: 0, vz: 0 }));
  Object.assign(state.players[1], { x, z, facing: 0 }); Object.assign(state.ball, { holder: 1, last: 1, state: 'held' }); state.brought = z < 28; state.heldFor = 9;
  return m;
}
const launched = (m: Match): Match => playUntil(m, s => s.kick?.launched === true, 3);
export function powerAfter(seconds: number): number { return play(kicker(), seconds, { main: true }).state.power; }
export function timeToFullPower(): number { const m = kicker(); playUntil(m, s => s.power >= 1, 3, { main: true }); return m.state.phaseTime; }
export function chargedRange(seconds: number): number { const m = kicker(); play(m, seconds, { main: true }); m.step(IDLE); return m.state.kick!.range; }
export function windUp(kind: 'punt' | 'dropKick'): number {
  const m = kicker(); startKick(m.state, kind, 0, 0.6); const e = m.state.events.find(e => e.type === 'windUp')!, from = m.state.time; launched(m);
  expect(events(m, 'launch')[0].kick).toBe(kind); expect(m.state.time - from).toBeCloseTo((e as Extract<SimEvent, { type: 'windUp' }>).launchIn, 1.5); return m.state.time - from;
}
/** The largest steps of ball and kicker from a run until after the kick. */
export function kickerStep() {
  const m = kicker(), p = m.state.players[1], { ball } = m.state; p.vz = -8; play(m, 0.1, { y: 1 }); startKick(m.state, 'punt', 0.5, 0.5); let kickerMost = 0, ballMost = 0;
  while (m.state.landing === null || m.state.landing.in > 2) { const was = [p.x, p.z, ball.x, ball.y, ball.z]; m.step(IDLE); kickerMost = Math.max(kickerMost, hypot(p.x - was[0], p.z - was[1])); ballMost = Math.max(ballMost, hypot(ball.x - was[2], ball.y - was[3], ball.z - was[4])); }
  return { kicker: kickerMost, ball: ballMost };
}
export function kickBall(power: number, aim: number) {
  const m = kicker(); startKick(m.state, 'punt', aim, power); launched(m); const ring = { ...m.state.landing! }, { ball } = m.state; let seconds = 0, was = { ...ball };
  while (ball.bounces === 0) { was = { ...ball }; m.step(IDLE); seconds += STEP; }
  const u = (was.y - 0.095) / -was.vy; return { seconds, x: ring.x, off: hypot(was.x + was.vx * u - ring.x, was.z + was.vz * u - ring.z) };
}
export const airTime = (power: number): number => kickBall(power, 0).seconds;
export function tackledWhileCharging(): Match {
  const m = kicker(); play(m, 0.3, { main: true }); expect(m.state.power).toBeGreaterThan(0.2);
  const foe = Object.assign(m.state.players[7], { x: 0, z: m.state.players[1].z - 1, facing: Math.PI }); fate(m.state, 'tackle', true); attemptTackle(m.state, foe, true); return play(m, 0.2, { main: true });
}
/** How far to the side of a kick the user's player can stand and still catch it. */
export function catchReach({ timed }: { timed: boolean }): number {
  for (let away = 3; away > 0; away -= 0.02) {
    const m = kicker(0, 0), { state } = m; startKick(state, 'chip', 0, 0.2); launched(m); const p = Object.assign(state.players[3], { x: state.landing!.x + away, onside: true }), { ball } = state, t = (ball.vy + Math.sqrt(ball.vy ** 2 + 2 * 9.81 * (ball.y - 1.35))) / 9.81; p.z = state.ball.z + state.ball.vz * t; state.selected = 3;
    const { x, z } = p;
    while (state.landing && state.ball.holder < 0) { p.onside = true; state.selected = 3; if (!state.take) Object.assign(p, { x, z, vx: 0, vz: 0 }); m.step({ ...IDLE, read: timed && state.landing.in < 0.55 }); }
    if (state.ball.holder === 3) return away;
  }
  return 0;
}
/** An opponent waits where a chip comes down. */
export function waitsForIt() {
  const m = kicker(), { state } = m; startKick(state, 'chip', 0, 0); launched(m); Object.assign(state.players[8], { x: state.landing!.x + 0.4, z: state.landing!.z, facing: Math.PI }); let from = NaN, how = '';
  playUntil(m, s => { for (const e of events(m, 'catch')) { from = s.time; how = e.how; } return s.ball.holder >= 0; }, 4);
  return { holder: state.ball.holder, how, lead: state.time - from };
}
const loose = (m: Match, x: number, z: number, vx = 0, vz = 0): BallState => Object.assign(m.state.ball, { holder: -1, last: 1, state: 'loose', x, y: 0.095, z, vx, vy: 0, vz, bounces: 2 });
export function pickUpRolling() {
  const m = kicker(), { state } = m, p = state.players[1]; loose(m, 1, -4, 0, 2); p.vz = -5; let largest = 0, from = NaN, lead = NaN;
  for (let t = 0; t < 3 && state.ball.holder < 0; t += STEP) { const { x, z } = p; m.step({ ...IDLE, x: (state.ball.x - p.x) / 4, y: 0.5 }); largest = Math.max(largest, hypot(p.x - x, p.z - z)); for (const e of events(m, 'gather')) { from = t; expect(e.how).toBe('pickUp'); } if (state.ball.holder === 1) lead = t - from; }
  return { holder: state.ball.holder === 1, lead, largest };
}
/** Seconds from having picked the ball up to the run of a kick, for a tap on the button right away. */
export function kickOffTheTurf(): number {
  const m = kicker(); loose(m, 1, -2, 0, 0); playUntil(m, s => s.ball.holder === 1, 3); let t = 0;
  for (; t < 2 && !events(m, 'windUp').length; t += STEP) m.step({ ...IDLE, main: t < 0.05 }); return t;
}
/** What somebody does who begins to kick and is missed by a tackler from the side. */
export function missedInRunUp(): string[] {
  const m = kicker(), { state } = m; startKick(state, 'punt', 0, 1); m.step(IDLE);
  Object.assign(state.players[7], { x: state.players[1].x + 1.2, z: state.players[1].z, facing: -Math.PI / 2 }); fate(state, 'tackle', false); state.events.length = 0; attemptTackle(state, state.players[7], true);
  const seen: string[] = state.events.map(e => e.type); for (let i = 0; i < 40; i++) { m.step(IDLE); seen.push(...m.events.map(e => e.type)); } return seen;
}
export function contested(): string {
  const m = kicker(20), { state } = m; loose(m, 0, 0); Object.assign(state.players[3], { x: -0.8, z: 0 }); Object.assign(state.players[9], { x: 0.5, z: 0 }); playUntil(m, s => s.ball.holder >= 0, 2); return state.ball.holder === 9 ? 'nearer' : 'further';
}
/** A chip over somebody of the own team who waits right where it comes down. */
function offside(): Match { const m = kicker(), { state } = m; startKick(state, 'chip', 0, 0); launched(m); Object.assign(state.players[1], { mode: 'down', busy: 9 }); Object.assign(state.players[3], { x: state.landing!.x, z: state.landing!.z }); return m; }
export function offsideCatch(): boolean {
  const m = kicker(), { state } = m; Object.assign(state.players[3], { x: 0, z: -13.6 }); startKick(state, 'chip', 0, 0); launched(m); Object.assign(state.players[3], { x: state.landing!.x, z: state.landing!.z }); Object.assign(state.players[1], { mode: 'down', busy: 9, rise: 0 });
  play(m, 3); return state.ball.holder === 3;
}
export function onsideAfterKickerPasses(): boolean {
  const m = kicker(), { state } = m, p = Object.assign(state.players[3], { x: 3, z: -4 }); startKick(state, 'chip', 0, 0.5); launched(m); expect(p.onside).toBe(false); play(m, 2, { y: 1 }); expect(state.players[1].z).toBeLessThan(-4); return p.onside;
}
/** An opponent has caught a kick over somebody who was ahead of the kicker. */
function caughtByFoe(): Match {
  const m = offside(), { state } = m, p = state.players[3]; p.onside = false; Object.assign(state.players[7], { x: state.landing!.x, z: state.landing!.z, facing: Math.PI }); p.x += 6; Object.assign(state.players[1], { z: 40 });
  return playUntil(m, s => s.ball.holder === 7, 4);
}
export function offsideTackle(): string { const m = caughtByFoe(), { players } = m.state; Object.assign(players[3], { x: players[7].x + 1, z: players[7].z }); return attemptTackle(m.state, players[3], true); }
export function onsideAfterFiveMetres(): number {
  const m = caughtByFoe(), { players } = m.state, foe = players[7], start = { x: foe.x, z: foe.z }; players[3].x = 25;
  while (!players[3].onside && m.state.time < 30) { foe.wishZ = 7; m.step(IDLE); } return hypot(foe.x - start.x, foe.z - start.z);
}

// Restarts and set pieces

/** A match at a kick-off by a team, everybody in place. */
function atKickOff(seed = 1, team: Team = 0): Match { const m = createMatch({ ...SETUP, seed, userKicks: team === 0 }); m.step(IDLE); return m; }
export function kickOff(seed: number, how: 'deep' | 'short'): number {
  const m = atKickOff(seed); play(m, 0.1, { y: how === 'short' ? -1 : 0 }); m.step({ ...IDLE, y: how === 'short' ? -1 : 0, main: true }); launched(m); const { x, z } = m.state.landing!; return hypot(x, z);
}
export function linedUp() { const { players, ball } = atKickOff().state; return { kickersBehindBall: players.every(p => p.team === 1 || p.z >= Math.min(0, ball.z)), receiversBeyond10m: players.every(p => p.team === 0 || p.z <= -10) }; }
export function opening() {
  const m = createMatch(SETUP), was = JSON.stringify(m.state.players.map(p => [p.x, p.z])); m.step(IDLE); const { state } = m;
  return { phase: state.phase, events: m.events.map(e => e.type), moved: JSON.stringify(state.players.map(p => [p.x, p.z])) !== was, holder: state.players[state.ball.holder].shirt };
}
export function kickOffWait(team: Team): number { const m = atKickOff(3, team); for (let t = 0; t < 10; t += STEP) { if (m.state.kick) return t; m.step(IDLE); } return Infinity; }
const untilStopped = (m: Match, seconds = 8): Match => playUntil(m, s => s.next !== null, seconds);
const inPlace = (m: Match): Match => playUntil(m, s => s.next === null && s.phase !== 'open', 4);
/** A kick-off by the user that goes somewhere else than it should. */
function badKickOff(change: (kick: NonNullable<MatchState['kick']>) => void): Match { const m = atKickOff(); m.step({ ...IDLE, main: true }); change(m.state.kick!); return untilStopped(m); }
export const shortKickOff = (): Match => badKickOff(k => { k.range = 8; });
export const kickOffIntoTouch = (): Match => badKickOff(k => { k.range = 44; k.way = -60 * DEG; });
export function defenceGrounds(): Match { const m = kicker(-20), { state } = m; startKick(state, 'punt', 0, 0.55); launched(m); Object.assign(state.players[8], { x: state.landing!.x, z: state.landing!.z }); expect(state.landing!.z).toBeLessThan(-50); return untilStopped(m); }
export function kickDead(): Match { const m = kicker(-20); startKick(m.state, 'punt', 0, 1); return untilStopped(m); }
/** An opponent with the ball near their own goal line, on the way back. */
function backwards(z: number): Match { const m = match({ team: 1, carrier: [3, z] }), [p] = m.state.players.slice(7); Object.assign(p, { vz: -6, wishZ: -6, facing: 0 }); m.state.players.forEach(q => { if (q.team === 1 && q !== p) q.z = -40; }); return m; }
export const madeDead = (): Match => inPlace(untilStopped(backwards(-47)));
export function tackledInOwnInGoal(): Match { const m = backwards(-49), { players } = m.state; playUntil(m, () => players[7].z < -52, 3); fate(m.state, 'tackle', true); Object.assign(players[0], { x: 3, z: players[7].z + 0.9, facing: 0 }); attemptTackle(m.state, players[0], true); return untilStopped(m, 2); }
export function dropOut() {
  const m = inPlace(kickDead()), { state } = m, phases = [state.phase], behind = state.players.every(p => p.team === 0 || p.z <= -28) && state.players.every(p => p.team === 1 || p.z >= -18) && state.ball.z <= -28;
  for (let t = 0; t < 3; t += STEP) { m.step(IDLE); if (state.phase !== phases.at(-1)) phases.push(state.phase); } return { behind, phases };
}
export function afterTap() {
  const m = inPlace(shortKickOff()), { state } = m, from = state.time, nearest = Math.min(...state.players.filter(p => p.team === 0).map(p => hypot(p.x - state.restart!.x, p.z - state.restart!.z))); playUntil(m, s => s.phase === 'open', 3);
  return { after: state.time - from, nearest, holder: state.players[state.ball.holder].shirt };
}
/** A lineout or scrum from the moment at which everybody is in place. */
function setPiece(kind: 'lineout' | 'scrum', team: Team, side: -1 | 1, seed = 1): Match {
  const m = openPlayWith({}); m.state.dice.setPiece = stream(seed, 'setPiece'); goOnWith(m.state, { kind, team, x: -side * (kind === 'lineout' ? 34 : 20), z: 5, in: 0 }); m.step(IDLE); return m;
}
export function setPieceRun(kind: 'lineout' | 'scrum', team: Team, side: -1 | 1) {
  const m = setPiece(kind, team, side), { state } = m, { players, ball } = state, piece = state.setPiece!, { winner } = piece, bound = players.filter(p => p.mode === 'bound').length, inside = players.every(p => Math.abs(p.x) <= 34); let ballJump = 0, seconds = 0;
  HOLDS[kind].forEach((slot, n) => { const p = players[piece.who[n]], d = team === 0 ? 1 : -1; expect(p.team).toBe(n < 3 ? team : 1 - team); expect((p.x - piece.x) * (kind === 'scrum' ? d : side)).toBeCloseTo(slot.x, 5); if (kind === 'scrum') expect(wrapAngle(p.facing - slot.turn - (d > 0 ? 0 : Math.PI))).toBeCloseTo(0, 5); expect((p.z - piece.z) * d).toBeCloseTo(slot.z, 5); expect(p.build).toBeLessThan(3); });
  while (state.phase === kind && seconds < 5) { const { x, y, z } = ball; m.step(IDLE); seconds += STEP; ballJump = Math.max(ballJump, hypot(ball.x - x, ball.y - y, ball.z - z)); }
  const h = players[ball.holder]; return { seconds, bound, ballJump, inside, after: { phase: state.phase, shirt: h.shirt, winner: h.team === winner, bound: players.filter(p => p.mode === 'bound').length } };
}
export function setPieceShare(kind: 'lineout' | 'scrum'): number { let own = 0; for (let seed = 1; seed <= 1500; seed++) if (setPiece(kind, 0, 1, seed).state.setPiece!.winner === 0) own++; return own / 1500; }
/** Everybody who moves more than a step can be, in half a minute with some of everything, without an event to say so. */
export function teleports(): string[] {
  const found: string[] = [], ms = [atKickOff(5, 1), kicker(-20), backwards(-47), setPiece('scrum', 1, 1), setPiece('lineout', 0, -1)]; startKick(ms[1].state, 'punt', 0, 1);
  for (const m of ms) for (let t = 0; t < 8; t += STEP) { const { players } = m.state, was = players.map(p => [p.x, p.z]); m.step(IDLE); if (!events(m, 'setPiece').length) players.forEach((p, i) => { const far = hypot(p.x - was[i][0], p.z - was[i][1]); if (far > 0.25) found.push(`${m.state.phase} ${i} ${far.toFixed(2)}`); }); }
  return found;
}

// Touch

/** The user's carrier runs out of the field on the right. */
export function carriedOut({ z }: { z: number }): Match { const m = runs(match({ carrier: [31, z] }), 6, 0); m.state.players[0].vx = 6; return inPlace(untilStopped(m)); }
export function slidOut(): Match { const m = caught({ speed: 8, from: 0, gap: 1 }), { state } = m, [c] = state.players; const at = 33.2 - c.x; for (const p of state.players) if (p.mode === 'held') p.x += at; Object.assign(state.hold!, { wayX: 1, wayZ: 0 }); return inPlace(untilStopped(m, 2)); }
/** Where the lineout is after the user's kicker has put the ball out on the full. */
function outFrom(z: number, brought = z < 28): string {
  const m = kicker(z, 24), { state } = m; state.brought = brought; startKick(state, 'punt', 1, 1); launched(m); const { fromZ } = state.kick!; let crossed = 0; playUntil(m, s => { crossed = s.ball.z; return s.next !== null; }, 5);
  expect(state.attacking).toBe(1); expect(state.ball.bounces).toBe(0); expect(crossed).toBeLessThan(fromZ - 5); return whereIs(state.next!.z, fromZ, crossed);
}
const whereIs = (z: number, from: number, crossed: number): string => (Math.abs(z - from) < 0.5 ? 'level with the kick' : Math.abs(z - crossed) < 0.5 ? 'where it crossed' : `at ${z}`);
export const lineoutAfterPunt = (z: number): string => outFrom(z);
export function broughtBack(): string { const m = match({ carrier: [24, 20] }), [p] = m.state.players; p.vz = 6; runs(m, 0, 6); playUntil(m, () => p.z > 35, 5); expect(m.state.brought).toBe(true); return outFrom(40, m.state.brought); }
export function bouncedOut() {
  const m = kicker(-5, 23), { state } = m; startKick(state, 'punt', 0.5, 0.35); launched(m); const { fromZ } = state.kick!; let crossed = 0; playUntil(m, s => { crossed = s.ball.z; return s.next !== null; }, 9);
  expect(state.ball.bounces).toBeGreaterThan(0); return { where: whereIs(state.next!.z, fromZ, crossed), attacking: state.attacking };
}
export function passedOut(): Match { const m = match({ carrier: [26, 0], mates: [[33, 1]] }); pass(m.state, 'R', false); inTheAir(m); Object.assign(m.state.players[1], { mode: 'down', busy: 3, x: 40 }); return inPlace(untilStopped(m)); }
export function cornerFlagDive() { const m = match({ carrier: [33.95, -49.95] }), [p] = m.state.players; Object.assign(p, { vx: 5, vz: -5, wishX: 5, wishZ: -5 }); m.state.selected = 3; m.step(IDLE); const { phase, score } = m.state; return { phase, score }; }

// Tries and conversions

/** The user's player 0 on the way to the line, `short` metres in front of it, with nobody near. */
export function breakaway({ x = 0, short = 1, speed = 8 } = {}): Match { const m = match({ carrier: [x, -50 + short] }), [p] = m.state.players; Object.assign(p, { vz: -speed, facing: 0 }); return runs(m, 0, -speed); }
const untilTry = (m: Match): Match => playUntil(m, s => s.phase === 'try', 3);
/** To the moment from which a tap on Convert counts. */
export const untilConversion = (m: Match): Match => playUntil(m, s => s.phase === 'conversion' && s.phaseTime >= 0.46, 16);
export const runOver = (): Match => untilTry(breakaway());
/** Follows a try to what comes after it. */
export interface Aftermath { m: Match; /** Seconds of the whole phase, and from which to which of them the pictures are shown. */ lasts: number; from: number; to: number; /** The moments shown first and last, in seconds from the one at which the ball is down. */ first: number; last: number; clock: number; conversions: number }
export function aftermath(m: Match, press: (seconds: number, shown: number) => Partial<Input> = () => ({})): Aftermath {
  const { state } = m, out: Aftermath = { m, lasts: 0, from: -1, to: -1, first: NaN, last: NaN, clock: state.clock, conversions: 0 };
  while (state.phase === 'try') {
    const now = showing(state); if (now) { const { time } = playbackOf(now.what, now.time); if (out.from < 0) { out.from = out.lasts; out.first = time; } out.to = out.lasts; out.last = time; }
    m.step({ ...IDLE, ...press(out.lasts, now ? out.lasts - out.from : -1) }); out.lasts += STEP; out.conversions += m.events.filter(e => e.type === 'setPiece' && e.kind === 'conversion').length;
  }
  out.clock -= state.clock; return out;
}
/** Taps Convert as soon as the pointer is where it should be. */
function shoot(m: Match, when: (error: number) => boolean): Match { playUntil(m, s => when(s.meter!.error), 30); m.step({ ...IDLE, main: true }); expect(m.state.kick).not.toBeNull(); return m; }
interface Shot { good: boolean; x: number; y: number }
/** Follows a kick at goal to the posts, and asks the ball itself where it passes. */
function follow(m: Match): Shot {
  const { ball } = m.state; let was = { ...ball }, good: boolean | null = null, shot: Shot | null = null;
  for (let t = 0; t < 5 && (good === null || !shot); t += STEP) { was = { ...ball }; m.step(IDLE); if (!shot && was.z > -50 && ball.z <= -50) { const u = (was.z + 50) / (was.z - ball.z); shot = { good: false, x: was.x + (ball.x - was.x) * u, y: was.y + (ball.y - was.y) * u }; } for (const e of events(m, 'conversion')) good = e.good; }
  return { ...shot!, good: good! };
}
export function conversion(seed: number): Shot { const m = untilConversion(breakaway({ x: seed * 7 % 50 - 25 })); play(m, 0.3 + seed * 0.37 % 3); return follow(shoot(m, () => true)); }
export const goodKick = (): Shot => follow(shoot(untilConversion(breakaway({ x: 30 })), e => Math.abs(e) < 1));
export const heightAtPosts = ({ y }: Shot): number => y;
export const crossesInside = ({ x, y }: Shot): boolean => Math.abs(x) <= 2.72 && y > 3.1;
export function converted(): Match { const m = shoot(untilConversion(breakaway()), e => Math.abs(e) < 0.5); return playUntil(m, s => s.phase === 'restart', 4); }
export function grounding(speed: number) {
  const m = untilTry(breakaway({ speed })), { state } = m, p = state.players[0], e = events(m, 'try')[0]; let after = 0, off = NaN, furthest = 0, largest = 0;
  while (state.phase === 'try') { const { x, z } = p; m.step(IDLE); if (state.phase !== 'try') break; if (state.ball.holder < 0 && !after) { after = state.phaseTime; off = hypot(p.x - e.x, p.z - e.z); } furthest = Math.max(furthest, -p.z, -state.ball.z); largest = Math.max(largest, hypot(p.x - x, p.z - z)); }
  return { how: e.how, after, off, furthest, largest };
}
/** The moment at which the boot meets the ball for the conversion of a try at x. */
export function afterTry({ x }: { x: number }): Match { const m = shoot(untilConversion(breakaway({ x })), () => true); return launched(m); }
export function waiting(seconds: number): Match { return play(untilConversion(breakaway()), seconds); }
export function opponentsConvert(): Match { const m = match({ team: 1, carrier: [5, 49] }), p = m.state.players[7]; Object.assign(p, { vz: 7, wishZ: 7 }); untilTry(m); return playUntil(m, s => s.phase === 'restart', 22); }
/** The opponents are about to kick at goal after a try at x. */
export function opponentsAtGoal(x: number): Match { const m = match({ team: 1, carrier: [x, 49] }), p = m.state.players[7]; Object.assign(p, { vz: 7, wishZ: 7 }); return playUntil(untilTry(m), s => s.phase === 'conversion', 15); }
export function kickedOver(): Match { const m = breakaway({ speed: 5 }), { state } = m, p = state.players[0]; loose(m, p.x, -52); return untilTry(m); }
const LATE = { pass: (m: Match) => { pass(m.state, 'L', false); }, kick: (m: Match) => { startKick(m.state, 'punt', 0, 0.8); }, tackle: (m: Match) => { fate(m.state, 'tackle', true); attemptTackle(m.state, m.state.players[7], true); }, ruck: (m: Match) => { LATE.tackle(m); playUntil(m, s => s.phase === 'ruck', 2); } };
export function nearTheEnd(what: keyof typeof LATE): Match { const m = match({ carrier: [0, 0], mates: [[-9, 1]], foes: [[0, -1]] }); m.state.players[7].facing = Math.PI; if (what !== 'tackle' && what !== 'ruck') m.state.players[7].z = -30; LATE[what](m); m.state.clock = 0.05; return m; }
export function carryIntoTouch({ state }: Match): void { state.pass = null; state.kick = null; state.hold = null; state.ruck = null; enter(state, 'open'); Object.assign(state.players[1], { x: 34.5, z: 0, mode: 'free', act: null }); Object.assign(state.ball, { holder: 1, last: 1, state: 'held' }); }
export function phasesAfterLateTry(): Phase[] { const m = breakaway({ short: 6 }); Object.assign(m.state, { clock: 0.1 }); const seen: Phase[] = []; for (let t = 0; t < 50 && m.state.phase !== 'halfTime'; t += STEP) { m.step({ ...IDLE, main: m.state.phaseTime > 1 && m.state.phase === 'conversion' }); if (m.state.phase !== 'open' && m.state.phase !== seen.at(-1)) seen.push(m.state.phase); } return seen; }
/** Points for a carrier who is brought down on the way to the line and comes to rest so far in front of it. */
export function tackledShort(short: number): number {
  const m = match({ carrier: [0, 0], foes: [[0, -1]] }), { state } = m, [c] = state.players; Object.assign(c, { vz: -5, facing: 0 }); state.players[7].facing = Math.PI; fate(state, 'tackle', true); attemptTackle(state, state.players[7], true);
  // Where they will come to rest, tried out on a copy that is far from any line.
  const trial = createMatch(SETUP); Object.assign(trial.state, structuredClone(state)); let rest = 0; playUntil(trial, () => { for (const e of events(trial, 'grounded')) if (e.player === 0) rest = e.z; return rest !== 0; }, 1);
  for (const p of state.players) p.z += -50 + short - rest; play(m, 2); return state.score[0];
}
export function carrierRunsBackOverOwnLine(): Match { const m = match({ carrier: [0, 49] }), [p] = m.state.players; p.vz = 5; runs(m, 0, 5); return play(m, 0.6); }
export function interceptedOnLine(): Match { const m = match({ carrier: [0, -48], mates: [[-9, -47]], foes: [[-5, -48]] }); pass(m.state, 'L', false); inTheAir(m); tryIntercept(m.state, m.state.players[7]); return upTo(m, s => s.ball.holder === 7, 1); }

// Control

const only = (some: Partial<Buttons>): Buttons => ({ main: null, left: null, right: null, read: null, skipL: null, skipR: null, ...some });
const on = (id: ButtonId, enabled = true) => ({ id, enabled });
const between3 = (): Match => match({ carrier: [0, 0], mates: [[-5, 2], [5, 2]] });
/** One for every line of the table of buttons. */
export const SITUATIONS: { name: string; make: () => Match; buttons: Buttons }[] = [
  { name: 'your kick-off', make: () => atKickOff(), buttons: only({ main: on('kickOff') }) },
  { name: 'your drop-out', make: () => { const m = openPlayWith({}); goOnWith(m.state, { kind: 'dropOut', team: 0, x: 0, z: 28, in: 0 }); m.step(IDLE); return m; }, buttons: only({ main: on('kickOff') }) },
  { name: 'their kick-off', make: () => atKickOff(1, 1), buttons: only({}) },
  { name: 'you carry, with receivers', make: between3, buttons: only({ main: on('kick'), left: on('passL'), right: on('passR'), skipL: on('skipL', false), skipR: on('skipR', false) }) },
  { name: 'you carry, with nobody on the right', make: () => match({ carrier: [0, 0], mates: [[-5, 2]] }), buttons: only({ main: on('kick'), left: on('passL'), right: on('passR', false), skipL: on('skipL', false), skipR: on('skipR', false) }) },
  { name: 'your pass in the air', make: passing, buttons: only({ main: on('kick', false), left: on('passL'), right: on('passR'), skipL: on('skipL', false), skipR: on('skipR', false) }) },
  { name: 'held, with the window open', make: held, buttons: only({ left: on('offloadL'), right: on('offloadR') }) },
  { name: 'a ruck with your ball', make: () => rucking(), buttons: only({ main: on('secure') }) },
  { name: 'a ruck with their ball', make: () => rucking({ team: 1 }), buttons: only({ main: on('steal') }) },
  { name: 'a kick in the air', make: () => { const m = kicker(); startKick(m.state, 'punt', 0, 0.5); return launched(m); }, buttons: only({ read: on('catch') }) },
  { name: 'they carry', make: () => match({ team: 1, carrier: [0, 0] }), buttons: only({ main: on('tackle'), read: on('intercept'), right: on('switch') }) },
  { name: 'they carry, and only one of yours can go after them', make: () => { const m = match({ team: 1, carrier: [0, 0], foes: [[0, 8]] }); for (const p of m.state.players) if (p.team === 0 && p.id) p.onside = false; m.state.selected = 0; return m; }, buttons: only({ main: on('tackle'), read: on('intercept'), right: on('switch', false) }) },
  { name: 'your conversion', make: () => { const m = untilConversion(breakaway()); m.step(IDLE); return m; }, buttons: only({ main: on('convert') }) },
  { name: 'a lineout', make: () => setPiece('lineout', 0, 1), buttons: only({}) },
];
export function heldKickThroughTry(): Match { const m = breakaway({ short: 3 }); return playUntil(m, s => s.phase === 'conversion', 16, { main: true, y: 1 }); }
export function passAtTackleEnd(): Match { const m = held(); playUntil(m, s => s.phase === 'ruck', 2); tap(m, 'left'); return m; }
/** The user's defender is out of it. Who they control a fifth of a second later. */
export function selectionAfterFall(how: 'down' | 'offside' | 'missed'): PlayerState {
  const m = match({ team: 1, carrier: [0, 0], foes: [[0, 4], [6, 6]] }), { state } = m, [p] = state.players; state.selected = 0;
  if (how === 'down') Object.assign(p, { mode: 'down', busy: 2 }); else if (how === 'offside') p.onside = false; else m.step({ ...IDLE, main: true });
  play(m, 0.2); return state.players[state.selected];
}
/** How often control goes from somebody who could still play to another defender while the opponents run with the ball, how often it comes straight back, and how long somebody usually keeps it, seconds. */
export function takenAway(x: number, y: number): { aMinute: number; backAndForth: number; spell: number } {
  let seconds = 0, times = 0, backAndForth = 0; const spells: number[] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const [m] = wholeMatch(seed, bot), { state } = m; let last = -1, at = 0, before = -1;
    while (state.phase !== 'fullTime') {
      const main = m.buttons().main?.id, ours = state.attacking === 0; m.step({ ...IDLE, ...(main === 'kickOff' || main === 'convert' ? bot(m) : ours ? { y: 1 } : { x, y }) });
      if (state.attacking === 0 || state.phase !== 'open' || state.ball.holder < 7) { last = -1; continue; }
      seconds += STEP; const { selected } = state; if (last < 0) { at = state.time; before = -1; }
      if (last >= 0 && last !== selected) { const p = state.players[last]; if (p.mode === 'free' && p.onside) { times++; spells.push(state.time - at); if (before === selected && state.time - at < 1) backAndForth++; } before = last; at = state.time; }
      last = selected;
    }
  }
  return { aMinute: times / seconds * 60, backAndForth, spell: spells.sort((a, b) => a - b)[spells.length >> 1] };
}
export function twoEqualDefenders(seconds: number): number[] {
  const m = match({ team: 1, carrier: [0, 0], foes: [[-4, 14], [4, 14]] }), { state } = m, c = state.players[7], had: number[] = []; state.selected = 0; c.wishZ = 1; for (const p of state.players) if (p.team === 0 && p.id > 1) p.onside = false;
  for (let t = 0; t < seconds; t += STEP) { c.wishX = Math.sin(t * 5) * 3; Object.assign(state.players[1], { x: c.x * 2 - state.players[0].x, z: state.players[0].z }); m.step({ ...IDLE, y: 0.13 }); had.push(state.selected); } return had;
}
export const selectionChanges = (had: number[]): number => had.filter((id, i) => i > 0 && id !== had[i - 1]).length;
export function selectedDuring(what: 'pass' | 'interception' | 'ruck' | 'farDefender'): string {
  if (what === 'pass') { const { state } = passing(); return state.selected === state.pass!.to ? 'receiver' : `player ${state.selected}`; }
  if (what === 'ruck') { const m = rucking(); play(m, 1); return m.state.selected === m.state.ruck!.digger ? 'digger' : `player ${m.state.selected}`; }
  if (what === 'farDefender') { const m = match({ team: 1, carrier: [0, 0], foes: [[0, 40], [2, 6]] }); m.state.selected = 0; m.step(IDLE); return m.state.selected === 1 ? 'nearest' : `player ${m.state.selected}`; }
  const m = match({ team: 1, carrier: [0, 0], mates: [[-9, -1]], foes: [[20, 20], [-5, 0.3]] }), { state } = m; pass(state, 'R', false); inTheAir(m); tryIntercept(state, state.players[1]); state.selected = 0; upTo(m, s => s.ball.holder === 1, 1);
  return state.selected === 1 ? 'interceptor' : `player ${state.selected}`;
}
/** The user's defender some way off a carrier who runs across. */
export function defending({ stick }: { stick: number }): { m: Match; stick: number } { const m = match({ team: 1, carrier: [-10, 0], foes: [[8, 16]] }), c = m.state.players[7]; m.state.selected = 0; c.wishX = 2; c.wishZ = 4; for (const p of m.state.players) if (p.team === 0 && p.id) p.onside = false; return { m, stick }; }
export function gapAfter({ m, stick }: { m: Match; stick: number }, seconds: number): number { play(m, seconds, { y: stick }); const [p] = m.state.players, c = m.state.players[7]; return hypot(p.x - c.x, p.z - c.z); }
export function underTheBall(): { far: number; holder: number } {
  const m = match({ team: 1, carrier: [0, -10], foes: [[6, 22]] }), { state } = m, [p] = state.players; state.selected = 0; startKick(state, 'punt', 0, 0.5); launched(m); const far = hypot(p.x - state.landing!.x, p.z - state.landing!.z); playUntil(m, s => s.ball.holder >= 0 || s.landing === null, 4); return { far, holder: state.ball.holder };
}
/** An opponent runs up the pitch past defenders at these places. After so many seconds the user presses Switch, as often as it says, so many seconds apart. Who is theirs then. */
export function chasing(foes: readonly [number, number][], { presses = 1, apart = 1, selected = 0, wait = 1 }: { presses?: number; apart?: number; selected?: number; wait?: number } = {}): { m: Match; had: number[] } {
  const m = match({ team: 1, carrier: [0, 0], foes }), { state } = m, had: number[] = []; for (const p of state.players) if (p.team === 0 && p.id >= foes.length) p.onside = false;
  // Nobody moves, so that the distances stay as they are.
  const still = (seconds: number, input: Partial<Input> = {}): void => { for (let t = STEP / 2; t < seconds; t += STEP) { for (const p of state.players) p.wishX = p.wishZ = p.vx = p.vz = 0; m.step({ ...IDLE, x: 0.5, ...input }); foes.forEach(([x, z], i) => Object.assign(state.players[i], { x, z })); Object.assign(state.players[7], { x: 0, z: 0, vx: 0, vz: 0, wishX: 0, wishZ: 0 }); } };
  state.selected = selected; state.chosenFor = 0; still(wait); state.selected = selected;
  for (let n = 0; n < presses; n++) { still(STEP, { right: true }); had.push(state.selected); still(apart - STEP); } return { m, had };
}
/** They kick high. The user steers a player so many metres from where it will land, and a team-mate stands `mate` metres from there. Who is the user's a moment later. */
export function steeredUnderKick(own: number, mate: number): number {
  const m = match({ team: 1, carrier: [0, -10], foes: [[0, 40], [0, 40]] }), { state } = m, [p, q] = state.players; state.selected = 0; startKick(state, 'punt', 0, 0.5); launched(m); const { x, z } = state.landing!;
  Object.assign(p, { x: x - own, z, vx: 0, vz: 0, onside: true }); Object.assign(q, { x: x + mate, z, vx: 0, vz: 0, onside: true }); state.selected = 0; state.chosenFor = 0;
  play(m, 0.3, { x: 1 }); return state.selected;
}
/** Somebody who taps on six times a second for a quarter of a second longer than the button is there. What came of it in twenty matches: balls won, kicks nobody meant, and dives at nobody just after a ruck. */
export function tapsOn(what: 'steal' | 'secure'): { won: number; kicks: number; dives: number } {
  let won = 0, kicks = 0, dives = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const [m] = wholeMatch(seed, bot), { state } = m; let since = 9, out = 9;
    while (state.phase !== 'fullTime') {
      const main = m.buttons().main?.id, mine = state.ball.holder === state.selected; since = main === what || what === 'steal' && main === 'tackle' && state.phase === 'open' && !state.ruck && out > 1 ? 0 : since + STEP; out = state.ruck ? 0 : out + STEP;
      m.step({ ...IDLE, y: mine ? 1 : 0, ...(main === 'kickOff' || main === 'convert' ? bot(m) : { main: since < 0.25 && state.time * 6 % 1 < 0.4 }) });
      for (const e of m.events) { if (e.type === 'turnover' && e.team === 0) won++; if (e.type === 'windUp' && e.player < 7 && state.phase === 'open') kicks++; if (e.type === 'miss' && e.player === state.selected && out < 0.4 && toBall(m) > 2) dives++; }
    }
  }
  return { won, kicks, dives };
}
export function statsAfterOffload() { const m = held(); tap(m, 'left'); playUntil(m, s => s.ball.state === 'pass', 1); return m.state.stats; }

/** How far from somebody at rest a runner is at the moment said to be when they meet, and how far that player gets by then. */
export function meets(x: number, z: number, vx: number, vz: number): { far: number; reaches: number; time: number } {
  const p = Object.assign(openPlayWith({}).state.players[2], { x: 0, z: 0, vx: 0, vz: 0, tired: 0 }), time = timeToMeet(p, x, z, vx, vz);
  return { far: hypot(x + vx * time, z + vz * time), reaches: canRun(p) * time, time };
}

// Opponents and team-mates

interface Wits { autoplay?: boolean; difficulty?: Difficulty; seed?: number }
/** A match in which everybody makes up their own mind, in open play. */
function awake({ autoplay = true, difficulty = 'medium', seed = 1 }: Wits = {}): Match { const m = createMatch({ ...SETUP, seed, difficulty, autoplay }); m.state.next = null; m.state.restart = null; enter(m.state, 'open'); return m; }
/** Puts a team in places from its own player 0 on, as it sees them: metres to the right and forwards from a point. */
function set(m: Match, team: Team, x: number, z: number, places: readonly Place[]): void {
  const d = team === 0 ? -1 : 1;
  places.forEach(([a, f], i) => Object.assign(m.state.players[team * 7 + i], { x: x - a * d, z: z + f * d, vx: 0, vz: 0, facing: team === 0 ? 0 : Math.PI }));
}
const give = (m: Match, id: number): Match => { Object.assign(m.state.ball, { holder: id, last: id, state: 'held' }); Object.assign(m.state, { attacking: id < 7 ? 0 : 1, heldFor: 0, selected: Math.min(id, 6) }); return m; };
const LINE_BEHIND: readonly Place[] = [[0, 0], [8, -4], [-8, -4], [16, -7], [-16, -7], [24, -10], [-22, -10]], WALL: readonly Place[] = [[0, 0], [-10, 0], [10, 0], [-20, 0], [20, 0], [28, 0], [0, -14]];
/** Some seconds into an attack by the user's team against a line that is still far away. */
export function open(seconds: number, wits: Wits = {}): Match { const m = awake(wits); set(m, 0, 0, 20, LINE_BEHIND); set(m, 1, 0, -14, WALL); give(m, 0); return play(m, seconds); }
/** Defenders in disorder in front of a carrier who stands and waits, just before the first of them is there. */
export function scrambled(seed: number): Match {
  const m = awake({ seed }), dice = stream(seed, 'places'), { players } = m.state; give(m, 1);
  for (const p of players) Object.assign(p, p.team === 0 ? { x: p.id * 9 - 30, z: 48 } : { x: roll(dice) * 60 - 30, z: roll(dice) * 15 }); Object.assign(players[1], { x: 0, z: 45, thinks: NEVER });
  playUntil(m, () => players.some(p => p.team === 1 && hypot(p.x, p.z - 45) < 4), 6); return m;
}
export function support({ state: { players, ball } }: Match) {
  const c = players[ball.holder], own = players.filter(p => p.team === c.team && p !== c && p.mode === 'free'), d = c.team === 0 ? -1 : 1;
  return { ahead: own.filter(p => (p.z - c.z) * d > 0.5).length, left: own.filter(p => p.x < c.x - 0.85 && hypot(p.x - c.x, p.z - c.z) < 15).length, right: own.filter(p => p.x > c.x + 0.85 && hypot(p.x - c.x, p.z - c.z) < 15).length };
}
export function defence({ state: { players, ball, attacking } }: Match) {
  const foes = players.filter(p => p.team !== attacking && p.mode === 'free'), d = attacking === 0 ? -1 : 1, depth = (p: PlayerState) => (p.z - ball.z) * d, line = foes.filter(p => p.id % 7 !== 6 && !p.go.chase), wide = foes.filter(p => p.id % 7 !== 6).map(p => p.x).sort((a, b) => a - b), front = Math.max(...line.map(depth));
  return { lineDepth: front - Math.min(...line.map(depth)), sweepers: foes.filter(p => depth(p) > front + 5).length, widestGap: Math.max(...wide.slice(1).map((x, i) => x - wide[i])) };
}
/** The shortest time for which an opponent under pressure holds the ball before they begin to pass. */
export function earliestPass({ difficulty }: { difficulty: Difficulty }): number {
  let least = Infinity;
  for (let seed = 1; seed <= 60; seed++) { const m = twoOnOne(seed, { autoplay: false, difficulty }); for (const p of m.state.players) p.swift = 1; for (let t = STEP; t < 2; t += STEP) { m.step(IDLE); if (events(m, 'pass').length) { least = Math.min(least, t); break; } } }
  expect(least).toBeLessThan(2); return least;
}
type Scene = (seed: number, wits?: Wits) => Match;
/** What an opponent does with the ball before anybody has them, or within three seconds. */
function choice(m: Match): 'run' | 'pass' | 'kick' { for (let t = 0; t < 3 && m.state.phase === 'open'; t += STEP) { m.step(IDLE); if (events(m, 'pass').length) return 'pass'; if (events(m, 'windUp').length) return 'kick'; } return 'run'; }
export function decision(make: Scene): string { const all = Array.from({ length: 40 }, (_, seed) => choice(make(seed + 1))), of = (what: string) => all.filter(a => a === what).length; return ['run', 'pass', 'kick'].sort((a, b) => of(b) - of(a))[0]; }
export const kickShare = (make: Scene): number => Array.from({ length: 200 }, (_, seed) => choice(make(seed + 1))).filter(a => a === 'kick').length / 200;
const attackBy1 = (seed: number, wits: Wits, x: number, z: number, wall: readonly Place[], from: number): Match => { const m = awake({ seed, ...wits }); set(m, 1, x, z, LINE_BEHIND); set(m, 0, x, z + from, wall); return give(m, 7); };
export const openGrass: Scene = (seed, wits = {}) => attackBy1(seed, wits, 0, -10, WALL, 32);
/** One defender right ahead, a team-mate free on the left, and all the others out of the way. */
export const twoOnOne: Scene = (seed, wits = {}) => { const m = attackBy1(seed, wits, 0, 0, [[0, 0], [40, -40], [-40, -40], [40, -45], [-40, -45], [30, -45], [-30, -40]], 9); for (const p of m.state.players) p.x = Math.max(-33, Math.min(33, p.x)); return m; };
export const pinnedInOwn22: Scene = (seed, wits = {}) => attackBy1(seed, wits, 0, -40, WALL, 8);
export const fiveMetresOut: Scene = (seed, wits = {}) => attackBy1(seed, wits, 0, 45, WALL.map(([a]) => [a, 0] as const), 4);
export function offloadShare(): number { let some = 0; for (let seed = 1; seed <= 300; seed++) { const m = attackBy1(seed, {}, 0, 0, WALL, 1); fate(m.state, 'tackle', true); attemptTackle(m.state, m.state.players[0], true); expect(m.state.phase).toBe('tackle'); play(m, 0.5); some += m.state.stats.offloads[1]; } return some / 300; }
export function underAKick() {
  let caught = 0, chasers = 0; const n = 40;
  for (let seed = 1; seed <= n; seed++) {
    const m = open(0, { seed }), { state } = m; startKick(state, 'punt', (seed % 5 - 2) / 3, 0.3 + seed % 7 / 10); launched(m); playUntil(m, s => s.landing === null || s.ball.holder >= 0 || s.landing.in < 0.35, 5);
    chasers += state.players.filter(p => p.team === 0 && p.go.chase).length / n; playUntil(m, s => s.ball.holder >= 0 || s.ball.bounces > 0 || s.phase !== 'open', 2); if (state.ball.holder >= 0) caught++;
  }
  return { caught: caught / n, chasers };
}
/** Share of conversions that opponents get, by difficulty. */
export function rates(_: 'conversion'): number[] {
  return (['easy', 'medium', 'hard', 'expert'] as const).map(difficulty => {
    let good = 0; const n = 250;
    for (let seed = 1; seed <= n; seed++) {
      const m = awake({ autoplay: false, difficulty, seed }), { state } = m, p = Object.assign(state.players[7], { x: seed * 17 % 60 - 30, z: 51 }); give(m, 7); m.step(IDLE); expect(state.phase).toBe('try'); void p; state.phaseTime = 2.5; state.scored!.shown = lengthOf('try');
      let done = false; for (let t = 0; t < 10 && !done; t += STEP) { m.step(IDLE); for (const e of events(m, 'conversion')) { done = true; if (e.good) good++; } } expect(done).toBe(true);
    }
    return good / n;
  });
}
/** The ways of holding the stick, in degrees from straight up or swinging about, that make a pass to a receiver there fall to the ground. Both are running. */
export function dropped(mate: readonly [number, number]): string[] {
  const bad: string[] = [], ways: [string, (t: number) => number][] = [0, 45, 90, 135, 180, 225, 270, 315].map(deg => [String(deg), () => deg]); ways.push(['swinging', t => (t * 4 % 2 < 1 ? 90 : 270)], ['turning round', t => (t < 0.3 ? 0 : 180)]);
  for (const speed of [0, 7]) for (const [name, way] of ways) {
    const m = match({ carrier: [0, 0], mates: [[...mate]] }), { state } = m, q = state.players[1]; for (const p of [state.players[0], q]) p.vz = -speed;
    m.step({ ...IDLE, y: speed / 7, left: true }); expect(state.pass?.to).toBe(1);
    for (let t = 0; t < 2 && state.pass; t += STEP) { const a = way(t) * Math.PI / 180; m.step({ ...IDLE, x: Math.sin(a), y: Math.cos(a) }); }
    if (state.ball.holder !== 1) bad.push(`${name} at ${speed} m/s`);
  }
  return bad;
}
/** What is announced when somebody presses Pass just after they have let go of Kick. */
export function passInRunUp(): string[] {
  const m = match({ carrier: [0, 0], mates: [[-8, 3], [8, 3]] }), seen: string[] = [], note = (): void => { for (const e of m.events) if (['windUp', 'launch', 'pass'].includes(e.type)) seen.push(e.type); };
  for (let t = 0; t < 0.4; t += STEP) { m.step({ ...IDLE, y: 1, main: true }); note(); } for (let i = 0; i < 6; i++) { m.step({ ...IDLE, y: 1 }); note(); }
  for (let i = 0; i < 60; i++) { m.step({ ...IDLE, y: 1, left: i < 4 }); note(); } return seen;
}
/** How often opponents who have the ball after time end the half with a kick within eight seconds, given how far they are ahead. */
export function afterTime(ahead: number, half: 1 | 2 = 2, late = 0): number {
  let out = 0; const n = 40;
  for (let seed = 1; seed <= n; seed++) { const m = attackBy1(seed, {}, seed % 40 - 20, 0, WALL, 25), { state } = m; Object.assign(state, { clock: 0, lastPlay: true, late, half, score: ahead > 0 ? [0, ahead] : [-ahead, 0] }); let kicked = false; for (let t = 0; t < 8 && state.phase !== 'fullTime' && state.phase !== 'halfTime'; t += STEP) { m.step(IDLE); if (events(m, 'windUp').length) kicked = true; } if (kicked && (state.phase === 'fullTime' || state.phase === 'halfTime')) out++; }
  return out / n;
}
/** How far from the middle the user's teammates get while the user runs from their 22 to just before the dead-ball line. */
export function deepestSupport(): number {
  const m = openPlayWith({}), { players } = m.state; let most = 0;
  players.forEach((p, i) => Object.assign(p, p.team ? { x: i * 4 - 40, z: -20 } : { x: i * 7 - 21, z: 32, thinks: 0 })); gather(m.state, players[3]); m.state.selected = 3;
  for (let t = 0; t < 5; t += STEP) { m.step({ ...IDLE, y: players[3].z < 50 ? -1 : 0 }); for (const p of players) if (p.team === 0 && p.id !== m.state.selected) most = Math.max(most, p.z); }
  expect(players[3].z).toBeGreaterThan(50); return most;
}
/** How often the user's side gets the opponents' kick-off while the user holds the stick like this. */
export function receives(x: number, y: number): number {
  let ours = 0; const n = 60;
  for (let seed = 1; seed <= n; seed++) { const m = createMatch({ ...SETUP, seed, userKicks: false }), { state } = m; for (let t = 0; t < 20 && !(state.phase === 'open' && state.ball.holder >= 0) && state.phase !== 'scrum'; t += STEP) m.step({ ...IDLE, x, y }); if (state.ball.holder >= 0 && state.ball.holder < 7) ours++; }
  return ours / n;
}
/** How often a lone defender gets close enough to a carrier who runs for the line to go for them. One who veers turns aside by 45° when they are 7 m apart. */
export function reached(x: number, z: number, veers: boolean): number {
  let got = 0; const n = 40;
  for (let seed = 1; seed <= n; seed++) {
    const m = awake({ seed }), { players } = m.state; for (const p of players) Object.assign(p, { x: 30, z: 45, thinks: NEVER });
    const c = Object.assign(players[1], { x: 0, z: 10, vz: -8, facing: 0, wishZ: -20 }); Object.assign(players[13], { x, z: 10 - z, vx: 0, vz: 0, facing: Math.PI, thinks: seed / n * 0.35 }); give(m, 1);
    for (let t = 0; t < 4 && c.z > -30; t += STEP) { if (veers && c.wishX === 0 && hypot(players[13].x - c.x, players[13].z - c.z) < 7) { c.wishX = seed % 2 ? 8 : -8; c.wishZ = -8; } m.step(IDLE); if (events(m, 'hit').length || events(m, 'miss').length) { got++; break; } }
  }
  return got / n;
}
/** An offload that an opponent picks off, who is brought down while the first two are still falling: what has become of everybody half a second later. */
export function tackledTwice(): { hits: number; held: number; phase: Phase } {
  const m = match({ carrier: [0, 0], mates: [[2.5, 1.2], [1.6, 0.6]], foes: [[0, -0.9], [1.2, 0.2]] }), { state } = m, { players } = state;
  fate(state, 'tackle', true); attemptTackle(state, players[7], true); pass(state, 'R', true); state.hold!.offloaded = true; playUntil(m, s => s.phase === 'open', 1);
  expect(state.hold).not.toBeNull(); state.pass = null; gather(state, players[8]); fate(state, 'tackle', true); const hit = attemptTackle(state, players[2], true); expect(state.stats.tackles).toEqual([1, 1]);
  play(m, 0.5); return { hits: hit === 'hit' ? 2 : 1, held: [0, 7].filter(id => players[id].mode === 'held').length, phase: state.phase };
}
/** How often somebody of the same pace gets a carrier down within 30 m who runs for the line, starting beside or behind them at the same speed. */
export function runDown(x: number, z: number): number {
  let down = 0; const n = 60;
  for (let seed = 1; seed <= n; seed++) {
    const m = awake({ seed }), { players } = m.state; for (const p of players) Object.assign(p, { x: 30, z: 45, thinks: NEVER });
    const c = Object.assign(players[1], { x: 0, z: 10, vz: -8, facing: 0, wishZ: -20 }); Object.assign(players[8], { x, z: 10 + z, vz: -8, facing: 0, thinks: 0, pace: c.pace }); give(m, 1);
    playUntil(m, s => s.phase !== 'open' || c.z < -20, 6); if (m.state.phase === 'tackle') down++;
  }
  return down / n;
}
export interface Watched extends Match { near: number }
/** A whole match, played by the computer on both sides, or by somebody whose thumbs are given. */
export function fullMatch(seed: number, thumbs?: (m: Match) => Partial<Input>, each?: (m: Match) => void, setup: Partial<MatchSetup> = {}): Watched {
  const m = createMatch({ ...SETUP, seed, autoplay: !thumbs, ...setup }), { state } = m; let near = 0, open = 0;
  for (let n = 0; state.phase !== 'fullTime'; n++) {
    if (n * STEP > m.setup.minutes * 60 * 4) throw new Error(`Seed ${seed} is still in phase ${state.phase} after ${(n * STEP).toFixed(0)} s, clock ${state.clock.toFixed(1)}, half ${state.half}`);
    m.step({ ...IDLE, ...thumbs?.(m) }); each?.(m);
    if (state.phase === 'open') { open++; for (const p of state.players) if (hypot(p.x - state.ball.x, p.z - state.ball.z) < 5) near++; }
  }
  return Object.assign(m, { near: near / open });
}
export const playersNearBall = ({ near }: Watched): number => near;

const ROOT = resolve(import.meta.dirname, '../../..');
export function sources(folder: string): [file: string, text: string][] {
  return readdirSync(join(ROOT, folder), { recursive: true }).map(String).filter(f => f.endsWith('.ts')).map(f => [join(folder, f), readFileSync(join(ROOT, folder, f), 'utf8')]);
}
/** Files that a file imports, from the top of the project. */
export function importsOf(file: string): string[] {
  return [...readFileSync(join(ROOT, file), 'utf8').matchAll(/from '([^']+)'/g)].map(m => (m[1].startsWith('.') ? relative(ROOT, resolve(ROOT, dirname(file), m[1])) : m[1]));
}

export { bot, masher };
type Thumbs = (m: Match) => Partial<Input>;
/** A fresh match, a different sort for every seed, and who plays it. */
export const wholeMatch = (seed: number, thumbs: Thumbs, format: MatchSetup['format'] = 'sevens'): [Match, Thumbs] => [createMatch({ format, seed, minutes: 2, difficulty: (['easy', 'medium', 'hard', 'expert'] as const)[seed % 4], nation: seed % 3 ? 'RSA' : 'NZL', userKicks: seed % 4 < 2 }), thumbs];

/** The ball lies in the in-goal of the defenders and everybody is far away. */
export function ballDeadInGoal(): Match {
  const m = openPlayWith({}); m.state.players.forEach((p, i) => Object.assign(p, { x: i * 4 - 26, z: 30, thinks: 0 }));
  Object.assign(m.state.ball, { x: 0, y: 0.1, z: -55, holder: -1, state: 'loose', last: 3 }); return m;
}
/** Everybody lies on the ground round a loose ball. */
export function everyoneDownNearBall(): Match {
  const m = openPlayWith({}); m.state.players.forEach((p, i) => Object.assign(p, { x: Math.sin(i / 14 * 2 * Math.PI) * 3, z: Math.cos(i / 14 * 2 * Math.PI) * 3, mode: 'down', busy: 2 + i * 0.1, thinks: 0 }));
  Object.assign(m.state.ball, { x: 0, y: 0.1, z: 0, holder: -1, state: 'loose', last: 3 }); return m;
}
/** The ball lies on the touchline, a long way from everybody. */
export function ballOnTheLine(): Match {
  const m = openPlayWith({}); m.state.players.forEach((p, i) => Object.assign(p, { x: -30, z: i * 5 - 30, thinks: 0 }));
  Object.assign(m.state.ball, { x: 33.99, y: 0.1, z: 0, holder: -1, state: 'loose', last: 3 }); return m;
}
/** Whether the phase or who has the ball changes in time. */
export function phaseChangesWithin(m: Match, seconds: number): boolean {
  const { phase, ball: { holder } } = m.state; for (let t = 0; t < seconds; t += STEP) { m.step(IDLE); if (m.state.phase !== phase || m.state.ball.holder !== holder) return true; } return false;
}

/** What there is to see six seconds after the end of a match. */
export function afterTheEnd(seed: number): { ball: number; fastest: number; jump: number; score: boolean; phase: Phase } {
  const [m, thumbs] = wholeMatch(seed, bot), { state } = m; checkEnd(m, thumbs, () => {}); const score = String(state.score); let jump = 0;
  for (let t = 0; t < 6; t += STEP) { const was = state.players.map(p => [p.x, p.z]); m.step(IDLE); state.players.forEach((p, i) => { jump = Math.max(jump, hypot(p.x - was[i][0], p.z - was[i][1])); }); }
  return { ball: state.ball.holder >= 0 ? 0 : state.ball.y, fastest: Math.max(...state.players.map(p => hypot(p.vx, p.vz))), jump, score: String(state.score) === score, phase: state.phase };
}
interface Told { at: number; e: SimEvent }
interface Story { told: Told[]; got: { at: number; player: number }[]; left: { at: number; player: number }[] }
/** Everything that is announced in a match between a side with the bot and the computer's, and when the ball changes hands. */
export function eventsOf(seed: number): Story {
  const [m, thumbs] = wholeMatch(seed, bot), story: Story = { told: [], got: [], left: [] }; let had = -1;
  while (m.state.phase !== 'fullTime') { m.step({ ...IDLE, ...thumbs(m) }); const { time, ball: { holder } } = m.state; for (const e of m.events) story.told.push({ at: time, e }); if (holder !== had) { if (had >= 0) story.left.push({ at: time, player: had }); if (holder >= 0) story.got.push({ at: time, player: holder }); had = holder; } }
  return story;
}
const leadOf = (e: SimEvent): number | null => 'launchIn' in e ? e.launchIn : 'releaseIn' in e ? e.releaseIn : 'in' in e ? e.in : null;
export const leadTimes = ({ told }: Story): { type: string; lead: number }[] => told.flatMap(({ e }) => { const lead = leadOf(e); return lead === null ? [] : [{ type: `${e.type}${'how' in e ? ` ${e.how}` : ''}`, lead }]; });
/** For every kind of announcement how often it came true, and how many seconds it was off at most when it did. */
export function moments({ told, got, left }: Story): Record<string, { kept: number; off: number }> {
  const all: Record<string, { kept: number; off: number }> = {};
  for (const { at, e } of told) {
    const lead = leadOf(e); if (lead === null || !['windUp', 'pass', 'dig', 'catch', 'gather', 'intercept'].includes(e.type) || !('player' in e)) continue;
    const when = e.type === 'windUp' ? told.filter(o => o.e.type === 'launch' && o.e.player === e.player) : (e.type === 'catch' || e.type === 'gather' || e.type === 'intercept' ? got : left).filter(o => o.player === e.player), next = when.find(o => o.at >= at)?.at ?? Infinity, off = Math.abs(next - at - lead), sum = all[e.type] ??= { kept: 0, off: 0 };
    // The whistle may go first. And later than this it is another ball.
    if (told.some(o => o.e.type === 'whistle' && o.at >= at && o.at <= at + lead)) continue;
    if (off < 1) { sum.kept++; sum.off = Math.max(sum.off, off); }
  }
  return all;
}
/** All that has happened in a match, in short. */
export function digestOf(seed: number): string { const [m, thumbs] = wholeMatch(seed, bot); let h = 0; checkEnd(m, thumbs, () => { for (const p of m.state.players) h = (h * 31 + Math.round((p.x * 7 + p.z) * 1e4)) | 0; }); return `${h} ${m.state.score} ${m.state.time.toFixed(2)}`; }
function checkEnd(m: Match, thumbs: Thumbs, each: () => void): void { while (m.state.phase !== 'fullTime') { m.step({ ...IDLE, ...thumbs(m) }); each(); } }
/** Milliseconds a step takes in the middle of a match. */
export function stepCost(): { ms: number; open: number } {
  const m = createMatch({ ...SETUP, seed: 5, autoplay: true }), { state } = m; play(m, 20); const n = 3000, t = performance.now(); let open = 0;
  for (let i = 0; i < n; i++) { m.step(IDLE); if (state.phase === 'open') open++; } return { ms: (performance.now() - t) / n, open: open / n };
}
