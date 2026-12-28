/** Situations in Fifteens for the tests of the rules. */
import { hypot } from '../../../src/core/math';
import { backThree } from '../../../src/sim/ai/defence';
import { enter, other, shirt } from '../../../src/sim/flow';
import { createMatch, IDLE } from '../../../src/sim/match';
import { receiverOn } from '../../../src/sim/passing';
import { goOnWith } from '../../../src/sim/restarts';
import { enterRuck } from '../../../src/sim/ruck';
import { scoreTry } from '../../../src/sim/scoring';
import { PITCH } from '../../../src/config/rules';
import type { Format } from '../../../src/config/laws';
import type { Match, MatchSetup, MatchState, PlayerState } from '../../../src/sim/types';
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

/** A ruck in the middle of play, once everybody has found their place. */
export function ruckAt(x: number, z: number, team: 0 | 1 = 0, minutes = 80): Match {
  const m = xv({ minutes, autoplay: true, userKicks: team === 0 }), { state } = m; state.next = null; goOnWith(state, { kind: 'freeKick', team, x, z, in: 0 }); state.next = null; enter(state, 'open');
  const d = team ? -1 : 1, p = shirt(state, team, 12), q = shirt(state, team ? 0 : 1, 12); Object.assign(p, { x, z: z - 5 * d, vx: 0, vz: 0, mode: 'down', busy: 5, rise: 1 }); Object.assign(q, { x, z: z - 6 * d, mode: 'down', busy: 5, rise: 1 });
  Object.assign(state.ball, { holder: p.id, last: p.id, state: 'held' }); state.attacking = team;
  enterRuck(state, { carrier: p.id, tackler: q.id, second: -1, hit: 'hitFrontWaist', secondHit: null, time: 1, joined: 0, speed: 5, wayX: 0, wayZ: -d, from: [0, 0, 0], secondFrom: [0, 0, 0], offloaded: false, quality: 0.5 });
  // They start from places that are good for something else.
  for (let t = 0; t < 4; t += 1 / 60) { state.ruck!.time = 1; m.step(IDLE); }
  return m;
}
interface Moment { forwards: { aside: number; behind: number }; backs: { aside: number; behind: number }; open: number; gap: number; back: number; ahead: number; digger: number }
/** What a computer match looks like at each ruck, at the moment when it is decided. */
export function moments(seed: number): Moment[] {
  const m = createMatch(AUTO_XV(seed, 10)), { state } = m, all: Moment[] = []; let told = false;
  while (state.phase !== 'fullTime') {
    m.step(IDLE); const r = state.ruck; if (!r || r.winner === null) { told = false; continue; } if (told) continue; told = true;
    if (r.winner !== r.team || state.phaseCount < 2) continue;
    const d = r.team ? -1 : 1, theirs = other(r.team), of = (who: (n: number) => boolean) => { const some = state.players.filter(p => p.team === r.team && p.mode === 'free' && p.id !== r.digger && who(p.shirt)), mean = (f: (p: PlayerState) => number) => some.reduce((s, p) => s + f(p), 0) / some.length; return { aside: mean(p => Math.abs(p.x - r.x)), behind: mean(p => (p.z - r.z) * d) }; };
    const out = new Set(backThree(state, theirs)), xs = state.players.filter(p => p.team === theirs && p.mode === 'free' && !out.has(p.id) && (r.z - p.z) * d < 9).map(p => p.x).sort((a, b) => a - b), to = receiverOn(state, r.x * d > 0 ? 'L' : 'R', state.players[r.digger]);
    all.push({ forwards: of(n => n <= 8), backs: of(n => n > 9), open: to < 0 ? 0 : state.players[to].shirt, gap: Math.max(...xs.slice(1).map((x, i) => x - xs[i])), back: state.players.filter(p => p.team === theirs && (r.z - p.z) * d > 9).length, ahead: -r.z * d, digger: state.players[r.digger].shirt });
  }
  return all;
}
export const median = (all: number[]): number => all.slice().sort((a, b) => a - b)[all.length >> 1];
/** Computer matches: kicks from the own half that are not from the own 22, and how many of them go straight out. */
export function kicksForGround(): { all: number; out: number } {
  let all = 0, out = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const m = createMatch(AUTO_XV(seed, 10)), { state } = m;
    for (let from = 0, bounced = true, flying = false; state.phase !== 'fullTime';) {
      m.step(IDLE); const { kick, ball } = state;
      if (kick?.launched && !flying && !kick.restart && kick.kind === 'punt' && !state.lastPlay) { const z = kick.fromZ * (state.players[kick.by].team ? -1 : 1); if (z > 0 && z < 28) { all++; from = 1; bounced = false; } }
      flying = !!kick?.launched; if (ball.bounces > 0) bounced = true;
      if (from && state.events.some(e => e.type === 'setPiece' && e.kind === 'lineout')) { if (!bounced) out++; from = 0; } else if (from && ball.holder >= 0) from = 0;
    }
  }
  return { all, out: out / all };
}
/** Metres a second at which the defence comes up while a carrier stands still, away from the ball. */
export function lineSpeed(minutes: number): number {
  const m = ruckAt(0, 10, 0, minutes), { state } = m; state.ruck!.winner = 0; playUntil(m, s => s.phase === 'open' && s.ball.holder >= 0, 5);
  const c = state.players[state.ball.holder]; c.z += 12; const out = new Set(backThree(state, 1)), wide = state.players.filter(p => p.team === 1 && !out.has(p.id) && Math.abs(p.x - c.x) > 12), before = wide.map(p => p.z); let t = 0;
  for (; t < 2; t += 1 / 60) { c.thinks = 9; Object.assign(c.go, { x: c.x, z: c.z, vx: 0, vz: 0, chase: false }); state.heldFor = 0; m.step(IDLE); }
  return wide.reduce((s, p, i) => s + p.z - before[i], 0) / wide.length / t;
}
/** Milliseconds a step of the rules takes on average over a match. */
export function stepCostXV(): number { const m = createMatch(AUTO_XV(4, 5)); let n = 0; const began = performance.now(); while (m.state.phase !== 'fullTime') { m.step(IDLE); n++; } return (performance.now() - began) / n; }

type Contested = 'scrum' | 'lineout';
/** The contest after a tap at each of these times. */
export function timed(kind: Contested, ...at: number[]): boolean {
  const m = pieceAt(kind, kind === 'scrum' ? 0 : -34, 0), { state } = m; let n = 0;
  while (state.phaseTime < 1.7) { const down = n < at.length && state.phaseTime >= at[n] - 1e-9; m.step({ ...IDLE, main: down }); if (down) n++; }
  return state.setPiece!.contest!.well;
}
/** How often the user's side gets the ball, in many set pieces from the start until they are decided. */
export function wins(kind: Contested, own: boolean, tap: number | null, difficulty: MatchSetup['difficulty'] = 'medium'): number {
  const m = createMatch({ ...XV, difficulty }), { state } = m; let won = 0; const n = 600;
  for (let i = 0; i < n; i++) {
    state.next = null; goOnWith(state, { kind, team: own ? 0 : 1, x: kind === 'scrum' ? 0 : -34, z: 0, in: 0 }); m.step(IDLE); const piece = state.setPiece!;
    if (tap !== null) { state.phaseTime = piece.time = tap; m.step({ ...IDLE, main: true }); } state.phaseTime = 1.66; m.step(IDLE); if (piece.winner === 0) won++;
  }
  return won / n;
}
/** When the ball is out of a set piece, and who has it. */
export function outOf(kind: Contested): { at: number; shirt: number; winners: boolean } {
  const m = pieceAt(kind, kind === 'scrum' ? 0 : -34, 0), { state } = m, piece = state.setPiece!; let at = 0;
  while (state.phase !== 'open') { m.step(IDLE); at += 1 / 60; } const p = state.players[state.ball.holder]; return { at, shirt: p.shirt, winners: p.team === piece.winner };
}
/** Least distance of anybody from behind their own last forward in a scrum, and from the mark of a lineout, of those who take no part. */
export function backsOff(kind: Contested, x: number, z: number): number {
  const { state } = pieceAt(kind, x, z), piece = state.setPiece!; let least = 99;
  for (const p of state.players) if (!piece.who.includes(p.id) && p.shirt !== 9) { const d = p.team ? -1 : 1, last = kind === 'scrum' ? Math.max(...piece.who.filter(i => state.players[i].team === p.team).map(i => (state.players[i].z - z) * d)) : 0; least = Math.min(least, (p.z - z) * d - last); }
  return least;
}
