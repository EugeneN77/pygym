/** Sets up situations for the tests of the rules by writing to the state, and plays them on. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect } from 'vitest';
import type { Difficulty } from '../../../src/config/skill';
import { HITS } from '../../../src/core/hits';
import { HOLDS } from '../../../src/core/holds';
import { hypot, wrapAngle } from '../../../src/core/math';
import { roll, stream } from '../../../src/core/rng';
import { gather, launch, reachable, stepBall } from '../../../src/sim/ball';
import { createMatch, endPlay, enter, IDLE, STEP } from '../../../src/sim/match';
import { move, separate, steer, topSpeed } from '../../../src/sim/movement';
import { pass, tryIntercept } from '../../../src/sim/passing';
import { attemptTackle } from '../../../src/sim/tackling';
import type { BallState, Input, Match, MatchSetup, MatchState, Phase, PlayerState, Press, Side, SimEvent, StreamName, Team } from '../../../src/sim/types';

declare module 'vitest' {
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> { toBeWithin(min: number, max: number): R }
}
expect.extend({
  toBeWithin: (value: number, min: number, max: number) => ({ pass: value >= min && value <= max, message: () => `expected ${value} to be from ${min} to ${max}` }),
});

export const SETUP: MatchSetup = { seed: 27, minutes: 2, difficulty: 'medium', nation: 'RSA', userKicks: true };
export const ALL_PHASES: readonly Phase[] = ['restart', 'open', 'tackle', 'ruck', 'lineout', 'scrum', 'tap', 'try', 'conversion', 'halfTime', 'fullTime'];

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

export function inPhase(phase: Phase): Match { const m = createMatch(SETUP); enter(m.state, phase); return m; }
export function clockRuns(m: Match): boolean { const before = m.state.clock; m.step(IDLE); return m.state.clock < before; }
export function openPlayWith(values: Partial<MatchState>): Match { const m = inPhase('open'); Object.assign(m.state, { restart: null }, values); return m; }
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
  a.vz = b.vz = -speed; pass(state, 'L', false); let was = { ...ball };
  upTo(m, s => { if (s.ball.state === 'pass') { b.wishZ = -speed; was = { ...ball }; } return s.ball.holder === 1; }, 3);
  return { holder: ball.holder, jump: hypot(ball.x - was.x, ball.z - was.z), speed: hypot(b.vx, b.vz) };
}
/** A long pass by the user to the left, just thrown, with somebody on either side of who gets it. */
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
    const m = meeting({ seed, tackle: 30, speed: 7, gap: 1.4 }), [c] = m.state.players, was = c.x; m.state.selected = 3;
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
export function lateTackle(): string { const { state } = meeting({ tackle: 99, mates: [[-5, 1]] }); pass(state, 'L', false); return attemptTackle(state, state.players[7], true); }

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

const ROOT = resolve(import.meta.dirname, '../../..');
export function sources(folder: string): [file: string, text: string][] {
  return readdirSync(join(ROOT, folder), { recursive: true }).map(String).filter(f => f.endsWith('.ts')).map(f => [join(folder, f), readFileSync(join(ROOT, folder, f), 'utf8')]);
}
/** Files that a file imports, from the top of the project. */
export function importsOf(file: string): string[] {
  return [...readFileSync(join(ROOT, file), 'utf8').matchAll(/from '([^']+)'/g)].map(m => (m[1].startsWith('.') ? relative(ROOT, resolve(ROOT, dirname(file), m[1])) : m[1]));
}
