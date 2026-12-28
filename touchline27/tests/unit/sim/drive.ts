/** Sets up situations for the tests of the rules by writing to the state, and plays them on. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect } from 'vitest';
import { createMatch, endPlay, enter, IDLE, STEP } from '../../../src/sim/match';
import type { Input, Match, MatchSetup, MatchState, Phase } from '../../../src/sim/types';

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

const ROOT = resolve(import.meta.dirname, '../../..');
export function sources(folder: string): [file: string, text: string][] {
  return readdirSync(join(ROOT, folder), { recursive: true }).map(String).filter(f => f.endsWith('.ts')).map(f => [join(folder, f), readFileSync(join(ROOT, folder, f), 'utf8')]);
}
/** Files that a file imports, from the top of the project. */
export function importsOf(file: string): string[] {
  return [...readFileSync(join(ROOT, file), 'utf8').matchAll(/from '([^']+)'/g)].map(m => (m[1].startsWith('.') ? relative(ROOT, resolve(ROOT, dirname(file), m[1])) : m[1]));
}
