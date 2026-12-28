/** Situations in Fifteens for the tests of the rules. */
import { hypot } from '../../../src/core/math';
import { shirt } from '../../../src/sim/flow';
import { createMatch, IDLE } from '../../../src/sim/match';
import { goOnWith } from '../../../src/sim/restarts';
import { enterRuck } from '../../../src/sim/ruck';
import { scoreTry } from '../../../src/sim/scoring';
import { PITCH } from '../../../src/config/rules';
import type { Format } from '../../../src/config/laws';
import type { Match, MatchSetup, MatchState } from '../../../src/sim/types';
import { openPlayWith, playUntil } from './drive';

export const XV: MatchSetup = { format: 'fifteens', seed: 27, minutes: 5, difficulty: 'medium', nation: 'RSA', userKicks: true };
export const AUTO_XV = (seed: number, minutes = 2): MatchSetup => ({ ...XV, seed, minutes, autoplay: true, userKicks: seed % 2 === 0 });
export const UP_TO_15 = Array.from({ length: 15 }, (_, i) => i + 1);
export const xv = (more: Partial<MatchSetup> = {}): Match => createMatch({ ...XV, ...more });
/** Open play in which nobody makes up their own mind. */
export const openIn = (format: Format, values: Partial<MatchState> = {}): Match => openPlayWith(values, { ...XV, format });

/** Who stands beside the pitch, further than a kicker near the touchline, or closer to somebody than two bodies need. Bound players are left out: they touch. */
export function crammed({ state }: Match, room = 0.9): string[] {
  const found: string[] = [], { players } = state;
  for (const p of players) {
    if (Math.abs(p.x) > PITCH.halfWidth + 1.5 || Math.abs(p.z) > PITCH.halfLength + PITCH.inGoal) found.push(`${p.team}/${p.shirt} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    for (const q of players) if (q.id < p.id && !(p.mode === 'bound' && q.mode === 'bound') && hypot(p.x - q.x, p.z - q.z) < room) found.push(`${q.team}/${q.shirt} and ${p.team}/${p.shirt} ${hypot(p.x - q.x, p.z - q.z).toFixed(2)} m apart`);
  }
  return found;
}
/** Gives somebody the ball at a place, on their way towards the line. */
export function carrier(m: Match, team: 0 | 1, n: number, x: number, z: number): Match {
  const p = shirt(m.state, team, n); Object.assign(p, { x, z, vx: 0, vz: team ? 5 : -5, mode: 'free' }); Object.assign(m.state.ball, { holder: p.id, last: p.id, state: 'held' }); m.state.attacking = team; if (team === 0) m.state.selected = p.id; return m;
}
/** Who kicks off after a try by the user's side whose conversion has gone wrong. */
export function afterTry(format: Format): number {
  const m = carrier(openIn(format), 0, 11, 20, -51); scoreTry(m.state, shirt(m.state, 0, 11));
  playUntil(m, s => s.phase === 'conversion', 10); playUntil(m, s => s.phase === 'restart' && !s.next, 90); return m.state.restart!.team;
}
/** Seconds from the start of a ruck until somebody has won it. */
export function firstRuckWon(format: Format): number {
  const m = carrier(openIn(format), 0, 12, 0, 0), { state } = m, p = shirt(state, 0, 12); p.mode = 'down'; p.busy = 5; p.rise = 1;
  enterRuck(state, { carrier: p.id, tackler: shirt(state, 1, 12).id, second: -1, hit: 'hitFrontWaist', secondHit: null, time: 1, joined: 0, speed: 5, wayX: 0, wayZ: -1, from: [0, 0, 0], secondFrom: [0, 0, 0], offloaded: false, quality: 0.5 } as Parameters<typeof enterRuck>[1]);
  playUntil(m, s => s.ruck === null || s.ruck.winner !== null, 9); return state.ruck!.time;
}
/** Seconds that a user has for a conversion they never take. */
export function conversionRunsOut(format: Format): number {
  const m = carrier(openIn(format), 0, 11, 20, -51); scoreTry(m.state, shirt(m.state, 0, 11)); playUntil(m, s => s.phase === 'conversion', 10); const from = m.state.time;
  playUntil(m, s => s.phase !== 'conversion', 90); return m.state.time - from;
}
/** The conversion of a try in this place, with everybody in place. */
export function conversionFrom(x: number, team: 0 | 1 = 0): Match { const m = carrier(openIn('fifteens'), team, 11, x, team ? 51 : -51); scoreTry(m.state, shirt(m.state, team, 11)); return playUntil(m, s => s.phase === 'conversion', 10); }
/** A set piece or restart with everybody in place. */
export function pieceAt(kind: Parameters<typeof goOnWith>[1]['kind'], x: number, z: number, team: 0 | 1 = 0, format: Format = 'fifteens'): Match { const m = openIn(format); goOnWith(m.state, { kind, team, x, z, in: 0 }); m.step(IDLE); return m; }
