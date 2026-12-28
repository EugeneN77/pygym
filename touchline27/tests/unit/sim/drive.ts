/** Sets up situations for the tests of the rules by writing to the state, and plays them on. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect } from 'vitest';
import { hypot } from '../../../src/core/math';
import { createMatch, endPlay, enter, IDLE, STEP } from '../../../src/sim/match';
import { move, separate, steer, topSpeed } from '../../../src/sim/movement';
import type { Input, Match, MatchSetup, MatchState, Phase, PlayerState, SimEvent } from '../../../src/sim/types';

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

const ROOT = resolve(import.meta.dirname, '../../..');
export function sources(folder: string): [file: string, text: string][] {
  return readdirSync(join(ROOT, folder), { recursive: true }).map(String).filter(f => f.endsWith('.ts')).map(f => [join(folder, f), readFileSync(join(ROOT, folder, f), 'utf8')]);
}
/** Files that a file imports, from the top of the project. */
export function importsOf(file: string): string[] {
  return [...readFileSync(join(ROOT, file), 'utf8').matchAll(/from '([^']+)'/g)].map(m => (m[1].startsWith('.') ? relative(ROOT, resolve(ROOT, dirname(file), m[1])) : m[1]));
}
