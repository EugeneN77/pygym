/** Situations in Fifteens for the tests of the rules. */
import { expect } from 'vitest';
import { HOLDS } from '../../../src/core/holds';
import { hypot } from '../../../src/core/math';
import { backThree } from '../../../src/sim/ai/defence';
import { enter, other, shirt } from '../../../src/sim/flow';
import { createMatch, IDLE } from '../../../src/sim/match';
import { receiverOn } from '../../../src/sim/passing';
import { startKick } from '../../../src/sim/kicking';
import { goOnWith, stepLines } from '../../../src/sim/restarts';
import { choiceOf } from '../../../src/sim/ai/kicker';
import { award, choose, type Choice } from '../../../src/sim/penalty';
import { enterRuck, stepRuck } from '../../../src/sim/ruck';
import { scoreTry, shoot } from '../../../src/sim/scoring';
import { running } from '../../../src/config/play';
import { PITCH } from '../../../src/config/rules';
import type { Format } from '../../../src/config/laws';
import type { Hold, Match, MatchSetup, MatchState, Next, PlayerState, Press } from '../../../src/sim/types';
import { bot } from '../../../src/dev/bot';
import { playSeason, type Tally } from '../../../src/dev/season';
import { openPlayWith, play, playUntil } from './drive';

export const XV: MatchSetup = { format: 'fifteens', seed: 27, minutes: 5, difficulty: 'medium', nation: 'RSA', userKicks: true };
export const AUTO_XV = (seed: number, minutes = 2): MatchSetup => ({ ...XV, seed, minutes, autoplay: true, userKicks: seed % 2 === 0 });
export const UP_TO_15 = Array.from({ length: 15 }, (_, i) => i + 1);
export const xv = (more: Partial<MatchSetup> = {}): Match => createMatch({ ...XV, ...more });
/** Open play in which nobody makes up their own mind. */
export const openIn = (format: Format, values: Partial<MatchState> = {}): Match => openPlayWith(values, { ...XV, format });

/** Who stands beside the pitch, further than the boards are, or closer to somebody than two bodies need. Bound players are left out: they touch. */
export function crammed({ state }: Match, room = 0.9): string[] {
  const found: string[] = [], { players } = state;
  for (const p of players) {
    if (Math.abs(p.x) > PITCH.halfWidth + running.boards || Math.abs(p.z) > PITCH.halfLength + PITCH.inGoal) found.push(`${p.team}/${p.shirt} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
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
export function conversionIn(format: Format, x = 0, team: 0 | 1 = 0): Match { const m = carrier(openIn(format), team, 11, x, team ? 51 : -51); scoreTry(m.state, shirt(m.state, team, 11)); return playUntil(m, s => s.phase === 'conversion', 10); }
export const conversionFrom = (x: number, team: 0 | 1 = 0): Match => conversionIn('fifteens', x, team);
/** A set piece or restart with everybody in place. */
export function pieceAt(kind: Parameters<typeof goOnWith>[1]['kind'], x: number, z: number, team: 0 | 1 = 0, format: Format = 'fifteens'): Match { const m = openIn(format); goOnWith(m.state, { kind, team, x, z, in: 0 }); m.step(IDLE); return m; }

/** A ruck in the middle of play, once everybody has found their place. */
export function ruckAt(x: number, z: number, team: 0 | 1 = 0, minutes = 80, autoplay = true): Match {
  const m = xv({ minutes, autoplay, userKicks: team === 0 }), { state } = m; state.next = null; goOnWith(state, { kind: 'freeKick', team, x, z, in: 0 }); state.next = null; enter(state, 'open');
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
  for (let seed = 1; seed <= 6; seed++) {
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
/** Metres a second at which the defence comes up while a carrier stands still, away from the ball, once they have set off. */
export function lineSpeed(minutes: number): number {
  const m = ruckAt(0, 10, 0, minutes), { state } = m; state.ruck!.winner = 0; playUntil(m, s => s.phase === 'open' && s.ball.holder >= 0, 5);
  const c = state.players[state.ball.holder]; c.z += 12; const out = new Set(backThree(state, 1)), wide = state.players.filter(p => p.team === 1 && !out.has(p.id) && Math.abs(p.x - c.x) > 12), before = wide.map(p => p.z); const SETS_OFF = 1; let t = 0;
  for (; t < SETS_OFF + 0.8; t += 1 / 60) { if (t < SETS_OFF) wide.forEach((p, i) => { before[i] = p.z; }); c.thinks = 9; Object.assign(c.go, { x: c.x, z: c.z, vx: 0, vz: 0, chase: false }); state.heldFor = 0; m.step(IDLE); }
  return wide.reduce((s, p, i) => s + p.z - before[i], 0) / wide.length / (t - SETS_OFF);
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

/** Who throws in after a kick from `z` that goes out at `outZ`: the kicker's side is 0. */
export function kickedOut({ z = 10, outZ = -35, bounces = 1, won = true, format = 'fifteens' as Format, restart = false }): { team: number; z: number } {
  const m = restart ? pieceAt('dropOut', 0, 28, 0, format) : carrier(openIn(format), 0, 10, 20, z), { state } = m; if (!restart) { state.broughtHalf = !won; state.brought = true; state.heldFor = 9; }
  startKick(state, restart ? 'dropKick' : 'punt', 0, 0.5); playUntil(m, s => s.kick!.launched, 3);
  Object.assign(state.ball, { x: 33.9, y: 0.3, z: outZ, vx: 8, vy: 0, vz: 0, bounces }); state.landing = null; for (const p of state.players) if (p.id !== state.kick!.by) p.x = -20; playUntil(m, s => s.next !== null, 1);
  return { team: state.next!.team, z: state.next!.z };
}
/** What comes next after somebody of the user's side has been wrapped up on their feet over the line, or dives over it. */
export function overTheLine(how: 'held' | 'free' | 'down', format: Format = 'fifteens', n = 400): number {
  let up = 0; const m = openIn(format), { state } = m;
  for (let i = 0; i < n; i++) {
    state.next = null; state.restart = null; state.scored = null; enter(state, 'open'); carrier(m, 0, 12, 0, -50.2); const p = shirt(state, 0, 12), q = shirt(state, 1, 9); state.ball.holder = p.id; state.hold = null;
    Object.assign(p, { x: 0, z: -50.2, vx: 0, vz: -2 }); Object.assign(q, { x: 0, z: -51, mode: 'free' }); Object.assign(state.ball, { x: 0, z: -50.2 });
    if (how === 'held') { p.mode = q.mode = 'held'; state.hold = holdOf(p, q, 0.1); enter(state, 'tackle'); } else if (how === 'down') Object.assign(p, { mode: 'down', slide: 0.3, busy: 3, rise: 1 });
    stepLines(state); if ((state.next as Next | null)?.kind === 'goalDropOut') up++; else if (state.phase !== 'try') throw new Error(`Neither a try nor held up but ${state.phase}`);
  }
  return up / n;
}
export const holdOf = (c: PlayerState, t: PlayerState, time: number): Hold => ({ carrier: c.id, tackler: t.id, second: -1, hit: 'hitFrontWaist', secondHit: null, time, joined: 0, speed: 5, wayX: 0, wayZ: c.team ? 1 : -1, from: [0, 0, 0], secondFrom: [0, 0, 0], offloaded: false, quality: 0.5 });
/** Passes to a runner with an opponent so far away, and the share of them that go to ground. */
export function dropped(far: number, format: Format = 'fifteens', n = 500): number {
  let drops = 0; const m = openIn(format), { state } = m;
  for (let i = 0; i < n; i++) { const { q } = passTo(m, far); m.step(IDLE); m.step(IDLE); if (state.events.some(e => e.type === 'knockOn') || state.dropped) drops++; else if (state.ball.holder !== q.id) throw new Error('Nobody has it'); }
  return drops / n;
}
/** A pass that arrives in the next step. */
function passTo(m: Match, far: number, x = 0, z = 0): { q: PlayerState } {
  const { state } = m; state.next = state.setPiece = state.restart = state.hold = state.ruck = state.dropped = null; enter(state, 'open'); for (const p of state.players) { Object.assign(p, { mode: 'free', act: null, busy: 0, x: (p.id % 15) * 2 - 14, z: p.team ? -80 : 80, vx: 0, vz: 0, lock: 0 }); p.thinks = 1e9; }
  const p = Object.assign(shirt(state, 0, 9), { x: x - 6, z: z + 2 }), q = Object.assign(shirt(state, 0, 12), { x, z, vz: -4 }), o = Object.assign(shirt(state, 1, 12), { x: x + far, z, lock: 9 }); o.mode = 'busy'; o.busy = 9; state.attacking = 0; state.selected = p.id;
  Object.assign(state.ball, { holder: -1, last: p.id, state: 'pass', x, y: 1.1, z, bounces: 0 });
  state.pass = { by: p.id, to: q.id, side: 'R', offload: false, wait: 0, time: 0.4, flight: 0.41, fromX: p.x, fromY: 1.1, fromZ: p.z, toX: x, toZ: z }; return { q };
}
/** A pass to the right on the run, with an opponent beside whoever it is for. What becomes of it depends on the seed. */
export function passUnderPressure(seed: number): Match {
  const m = openPlayWith({}, { ...XV, seed }), { state } = m; for (const p of state.players) Object.assign(p, { x: (p.id % 15) * 2 - 14, z: p.team ? -40 : 40 });
  carrier(m, 0, 10, -5, 0); const q = Object.assign(shirt(state, 0, 12), { x: 2, z: 2.5, vz: -5 }), o = shirt(state, 1, 12); Object.assign(o, { x: 4.2, z: 1.5, vz: -5, lock: 9 }); for (const p of [q, o]) p.wishZ = -5;
  for (const p of [shirt(state, 0, 10), q, o]) Object.assign(p.go, { x: p.x, z: -45, vx: 0, vz: 0, pace: 0.6, chase: false }); state.heldFor = 9; m.step({ ...IDLE, y: 0.6 }); m.step({ ...IDLE, y: 0.6, right: true }); return m;
}
/** Passes under pressure at a place until one goes to ground, and what comes of it. */
export function knockOn(x = 0, z = 0): { forwards: boolean; seconds: number; kind: string; team: number; x: number; z: number } {
  const m = openIn('fifteens'), { state } = m;
  for (let i = 0; i < 400; i++) {
    passTo(m, 1, x, z); m.step(IDLE); m.step(IDLE); if (!state.dropped) continue;
    const from = state.ball.z; let t = 0; while (!state.next && t < 3) { m.step(IDLE); t += 1 / 60; } const next = state.next!; return { forwards: state.ball.z < from - 0.4, seconds: t, kind: next.kind, team: next.team, x: next.x, z: next.z };
  }
  throw new Error('Nobody dropped it');
}
/** A restart that goes wrong, by the side whose line it is. */
export function badRestart(kind: 'kickOff' | 'dropOut' | 'goalDropOut', format: Format = 'fifteens'): { kind: string; team: number; x: number; z: number } {
  const from = { kickOff: 0, dropOut: 28, goalDropOut: 50 }[kind], m = pieceAt(kind, 0, from, 0, format), { state } = m; startKick(state, 'dropKick', 0, 0); playUntil(m, s => !!s.kick?.launched, 3);
  Object.assign(state.ball, { x: 0, y: 0.05, z: from + (kind === 'dropOut' ? 1 : -1), vx: 0, vy: -1, vz: 0 }); state.landing = null; for (const p of state.players) p.x = 30; playUntil(m, s => s.next !== null, 2); const { next } = state; return { kind: next!.kind, team: next!.team, x: next!.x, z: next!.z };
}

/** How often a side that loses the ball in a ruck is penalised for it, with a defender on the ball and their own support there or not. */
export function holdingOn({ support }: { support: boolean }, n = 500): number {
  let lost = 0, given = 0; const m = openIn('fifteens'), { state } = m, [c, t, s, o] = [shirt(state, 0, 12), shirt(state, 1, 12), shirt(state, 0, 7), shirt(state, 1, 7)];
  for (let i = 0; i < n; i++) {
    state.next = state.penalty = state.restart = null; for (const p of state.players) Object.assign(p, { mode: 'free', x: p.id - 15, z: p.team ? -40 : 40 });
    Object.assign(c, { x: 0, z: 0, mode: 'down', busy: 5, rise: 1 }); Object.assign(state.ball, { holder: c.id, last: c.id, state: 'held' }); state.attacking = 0; enterRuck(state, holdOf(c, t, 1));
    const r = state.ruck!; r.who = r.who.map((w, k) => (k ? -1 : w)); r.since = r.since.map((w, k) => (k ? -1 : w)); r.who[HOLDS.ruck.length] = o.id; r.since[HOLDS.ruck.length] = 0.5; o.mode = 'bound'; if (support) { r.who[1] = s.id; r.since[1] = 0.3; s.mode = 'bound'; }
    r.strength = [0, 9]; r.time = 2.6; stepRuck(state); if (state.penalty) { given++; lost++; } else if (state.ruck?.winner === 1) lost++;
  }
  return given / lost;
}
/** A penalty for the user's side, or for the other one, so far from the posts. */
export function penaltyAt(x: number, z: number, team: 0 | 1 = 0, more: Partial<MatchSetup> = {}): Match {
  const m = openPlayWith({}, { ...XV, ...more }), { state } = m; state.lastPlay = false; award(state, team, x, z, shirt(state, other(team), more.format === 'sevens' ? 12 : 5).id, 'holdingOn'); playUntil(m, s => s.phase === 'penalty' && !s.next, 3); return m;
}
export function penaltyButtons({ far, after = 0.5 }: { far: number; after?: number }): string[] {
  const m = penaltyAt(0, -50 + far); play(m, after); const { left, right, main } = m.buttons(); return [left, right, main].filter(b => b?.enabled).map(b => b!.id);
}
/** The set pieces that follow from presses of two buttons in one step. */
export function pressBoth(...names: Press[]): string[] { const m = penaltyAt(0, 0), all: string[] = []; play(m, 0.5); for (let i = 0; i < 9; i++) { m.step({ ...IDLE, ...Object.fromEntries(names.map(n => [n, true])) }); all.push(...m.state.events.filter(e => e.type === 'setPiece').map(e => (e as { kind: string }).kind)); } return all; }
export function leftAlone(far: number): string { const m = penaltyAt(0, -50 + far); let t = 0; while (m.state.phase === 'penalty') { m.step(IDLE); t += 1 / 60; } expect(t).toBeCloseTo(30, 0); return m.state.phase === 'shot' ? 'shot' : m.state.restart!.kind; }
/** A penalty kicked to touch: metres won, who throws in, and where. */
export function toTouch({ x = 0, z = 0, punt = 70 }: { x?: number; z?: number; punt?: number }): { gain: number; throws: number; z: number; x: number } {
  const m = penaltyAt(x, z); shirt(m.state, 0, 10).punt = punt; choose(m.state, 'touch'); playUntil(m, s => s.phase === 'lineout' && !s.next, 12); const piece = m.state.setPiece!; return { gain: z - piece.z, throws: piece.team, z: piece.z, x: piece.x };
}
export function tapped(): { phase: string; shirt: number } { const m = penaltyAt(5, 5); choose(m.state, 'tap'); playUntil(m, s => s.phase === 'open', 2); return { phase: m.state.phase, shirt: m.state.players[m.state.ball.holder].shirt }; }
/** What comes of a kick at goal from a penalty. */
export function shotAtGoal(how: 'good' | 'wide' | 'late', x = 8, z = -20): { score: number[]; next: string; by: number; seconds: number } {
  const m = penaltyAt(x, z); choose(m.state, 'posts'); const { state } = m, from = state.time;
  if (how !== 'late') { playUntil(m, s => s.phase === 'shot' && s.phaseTime > 0.4 && (how === 'good' ? Math.abs(s.meter!.error) < 0.6 : Math.abs(s.meter!.error) > 4), 9); m.step({ ...IDLE, main: true }); }
  playUntil(m, s => s.next !== null, 70); const { next } = state; return { score: [...state.score], next: next!.kind, by: next!.team, seconds: state.time - from };
}
/** Where the boot meets the ball, how far that is from the tee, and whether the ball lay still on it before. */
export function offTheTee(x: number, team: 0 | 1 = 0): { off: number; lay: number; tee: [number, number] } {
  const m = conversionFrom(x, team), { state } = m, { x: bx, y, z } = state.ball; expect(y).toBeLessThan(0.25); play(m, 0.5); const lay = hypot(state.ball.x - bx, state.ball.z - z); shoot(state); playUntil(m, s => !!s.kick?.launched, 3); return { off: hypot(state.kick!.fromX - bx, state.kick!.fromZ - z), lay, tee: [bx, z] };
}
/** Time is up before this happens. What comes after it. */
export function timeIsUpAt(what: string): string {
  if (what === 'knock-on') { const m = openIn('fifteens'), { state } = m; Object.assign(state, { clock: 0, lastPlay: true }); state.dropped = { player: 3, left: 0.02, x: 0, z: 0 }; m.step(IDLE); m.step(IDLE); return state.phase; }
  const m = openIn('fifteens'), { state } = m; Object.assign(state, { clock: 0, lastPlay: true }); award(state, 0, 0, 0, 20, 'holdingOn'); playUntil(m, s => s.phase !== 'penalty' || !s.next, 3); if (what === 'penalty') return state.phase;
  choose(state, 'touch'); playUntil(m, s => s.phase !== 'open' && s.phase !== 'restart', 9); play(m, 1.5); return state.phase;
}
/** What the computer makes of a penalty, near the end of the match. */
export function chosenBy1({ far, behind, left, x = 0 }: { far: number; behind: number; left: number; x?: number }): Choice {
  const m = penaltyAt(x, 50 - far, 1), { state } = m; Object.assign(state, { half: 2, clock: left, lastPlay: left <= 0 }); state.score = [behind, 0]; if (behind < 0) state.score = [0, -behind]; return choiceOf(state, 1);
}

/** The user's fly-half with the ball in front of the posts, and nobody near. */
export function inPocket(x = 0, z = -25, format: Format = 'fifteens'): Match {
  const m = openIn(format), { state } = m; for (const p of state.players) Object.assign(p, { x: p.x * 0.3, z: p.team ? 30 : 34 + p.id % 9, thinks: 1e9 }); carrier(m, 0, 10, x, z); shirt(state, 0, 10).goal = 80; state.heldFor = 9; state.turnedFor = 9; m.step(IDLE); return m;
}
export const offered = ({ out, format = 'fifteens' as Format }: { out: number; format?: Format }): boolean => inPocket(0, out - 50 + 0.1, format).buttons().read?.id === 'dropGoal';
export function aimOut(): { seconds: number; moved: boolean; swings: boolean; button: string | undefined } {
  const m = inPocket(0, -8), { state } = m, p = shirt(state, 0, 10), from = p.z; m.step({ ...IDLE, y: 0.4, read: true }); const began = state.time, seen: number[] = []; expect(m.buttons().read?.id).toBe('shootDrop');
  while (state.aiming) { m.step({ ...IDLE, y: 0.4 }); if (state.meter) seen.push(state.meter.error); } return { seconds: state.time - began, moved: p.z < from - 3, swings: Math.max(...seen) > 3 && Math.min(...seen) < -3, button: m.buttons().read?.id };
}
export function dropFrom(how: 'good' | 'wide', x = 0, z = -25): { score: number[]; next: string; by: number; inside: boolean } {
  const m = inPocket(x, z), { state } = m, move = { ...IDLE, y: 0.5 }; m.step({ ...move, read: true }); playUntil(m, s => s.aiming !== null && s.aiming.left < 3 && (how === 'good' ? Math.abs(s.meter!.error) < 0.6 : Math.abs(s.meter!.error) > 4), 3.4, { y: 0.5 });
  m.step({ ...move, read: true }); let was = { x: 0, z: 0 }, inside = false; for (let t = 0; t < 6 && !state.next; t += 1 / 60) { was = { x: state.ball.x, z: state.ball.z }; m.step(move); if (was.z > -50 && state.ball.z <= -50) { const u = (was.z + 50) / (was.z - state.ball.z); inside = Math.abs(was.x + (state.ball.x - was.x) * u) < 2.8 && state.ball.y > 3; } }
  return { score: [...state.score], next: state.next!.kind, by: state.next!.team, inside };
}
export function tackledWhile(when: 'aiming' | 'runUp'): Pick<MatchState, 'phase' | 'aiming' | 'kick' | 'meter'> {
  const m = inPocket(), { state } = m, p = shirt(state, 0, 10), q = shirt(state, 1, 7); m.step({ ...IDLE, read: true }); play(m, 0.5); if (when === 'runUp') { m.step({ ...IDLE, read: true }); expect(state.kick).not.toBeNull(); }
  Object.assign(q, { x: p.x, z: p.z - 1.2, vx: 0, vz: 4, facing: Math.PI, tackle: 99, mode: 'free', onside: true }); playUntil(m, s => s.phase !== 'open', 0.6); const { phase, aiming, kick, meter } = state; return { phase, aiming, kick, meter };
}
export function passWhileAiming(): Match { const m = inPocket(), { state } = m; Object.assign(shirt(state, 0, 12), { x: 8, z: -22 }); m.step({ ...IDLE, read: true }); play(m, 0.3); expect(state.aiming).not.toBeNull(); m.step({ ...IDLE, right: true }); expect(state.pass).not.toBeNull(); m.step(IDLE); return m; }
/** What follows when the user has time up, holds the stick back and taps Kick. */
export function kickOutOf(format: Format, x: number, z: number): string {
  const m = inPocket(x, z, format), { state } = m; Object.assign(state, { half: 2, clock: 0, lastPlay: true }); for (const p of state.players) if (p.team) { p.thinks = 0; Object.assign(p, { x: x > 0 ? 33 - (p.id % 7) * 3 : (p.id % 7) * 3 - 33, z: z - 15 - p.id % 5 }); }
  playUntil(m, () => m.buttons().main?.id === 'kickOut' && m.buttons().main!.enabled, 1, { y: -1 }); m.step({ ...IDLE, y: -1, main: true }); playUntil(m, s => s.phase !== 'open', 6); return state.phase;
}
export function mainButton({ back, late }: { back: boolean; late: boolean }): string | undefined { const m = inPocket(0, 0); m.state.lastPlay = late; if (late) m.state.clock = 0; play(m, 0.3, { y: back ? -1 : 0.2 }); return m.buttons().main?.id; }
/** Share of attacks in front of the posts in which the computer kicks for a drop goal within a while. */
export function dropsWhen({ behind, left }: { behind: number; left: number }, n = 16): number {
  let kicked = 0;
  for (let i = 0; i < n; i++) {
    const m = ruckAt(i % 5 * 4 - 8, i % 2 ? 26 : -26, i % 2 ? 1 : 0, 20 + i), { state } = m, us = i % 2; Object.assign(state, { half: 2, clock: left }); state.score = us ? [behind, 0] : [0, behind];
    for (let t = 0; t < 45 && state.phase !== 'fullTime' && !state.next; t += 1 / 60) { m.step(IDLE); if (state.events.some(e => e.type === 'windUp' && e.kick === 'dropKick') && state.kick!.goal !== null) { kicked++; break; } }
  }
  return kicked / n;
}

/** The computer has the ball 25 m out in front of the posts, two points behind in the last minute and with nobody near: whether that shirt drops for goal. */
export function dropsAs(n: number): boolean {
  const m = carrier(openIn('fifteens', { half: 2, clock: 40, score: [2, 0] }), 1, n, 0, 25), { state } = m, p = shirt(state, 1, n); p.thinks = 0; for (const q of state.players) if (q.team === 0) { q.z = 45; q.x = q.shirt * 4 - 32; }
  for (let i = 0; i < 90 && state.ball.holder === p.id; i++) { m.step(IDLE); if (state.kick?.goal != null) return true; }
  return false;
}

/** So many matches between two sides of the computer. */
export const seasonXV = (n: number, minutes: number): Tally[] => Array.from({ length: n }, (_, i) => playSeason(AUTO_XV(i + 1, minutes)));
/** How often the bot taps in scrums and lineouts, in six games of five minutes. */
export function botGames(): { pieces: number; taps: number; well: number } {
  const n = { pieces: 0, taps: 0, well: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const m = xv({ seed, userKicks: seed % 2 === 0 });
    while (m.state.phase !== 'fullTime') { m.step({ ...IDLE, ...bot(m) }); for (const e of m.state.events) if (e.type === 'setPiece' && (e.kind === 'scrum' || e.kind === 'lineout')) n.pieces++; else if (e.type === 'contest') { n.taps++; if (e.well) n.well++; } }
  }
  return n;
}
/** What the bot makes of so many penalties in front of the posts. */
export function botAtPenalty(n: number): { chosen: number; soon: number; shots: number; good: number } {
  const all = { chosen: 0, soon: 0, shots: 0, good: 0 };
  for (let seed = 1; seed <= n; seed++) {
    const m = penaltyAt(seed % 9 - 4, -22, 0, { seed }), { state } = m; let asked = 0, chose = false;
    for (let t = 0; t < 14; t += 1 / 60) {
      m.step({ ...IDLE, ...bot(m) }); if (state.phase === 'penalty') asked = state.phaseTime; else if (!chose) { chose = true; all.chosen++; all.soon = Math.max(all.soon, asked); }
      const shot = state.events.find(e => e.type === 'shot'); if (shot?.type === 'shot') { all.shots++; if (shot.good) all.good++; break; }
      if (chose && state.phase !== 'shot' && !state.next && !state.kick) break;
    }
  }
  return all;
}
/** Share of matches in which the bot, a few points behind with a minute left and a ruck in front of the posts, kicks a drop goal. */
export function afterBoot({ behind }: { behind: number }, n = 12): number {
  let kicked = 0;
  for (let i = 0; i < n; i++) {
    const m = ruckAt(i % 5 * 4 - 8, -26, 0, 80, false), { state } = m; Object.assign(state, { half: 2, clock: 60, score: [0, behind] });
    for (let t = 0; t < 45 && state.phase !== 'fullTime' && !state.next; t += 1 / 60) { m.step({ ...IDLE, ...bot(m) }); if (state.kick?.kind === 'dropKick' && state.kick.goal !== null) { kicked++; break; } }
  }
  return kicked / n;
}
/** Posts or Drop goal, and the same place on the screen again so many seconds later. Whether that second tap kicked, and whether one after a second does. */
export function tappedTwice(what: 'posts' | 'dropGoal', after: number): { kicks: boolean; later: boolean } {
  const m = what === 'posts' ? penaltyAt(0, -20) : inPocket(), { state } = m, press = { ...IDLE, y: what === 'posts' ? 0 : 0.5, [what === 'posts' ? 'main' : 'read']: true }, on = (): boolean => what === 'posts' ? state.phase === 'shot' : state.aiming !== null;
  if (what === 'posts') play(m, 0.5); m.step(press); while (!on()) m.step(IDLE); play(m, after); m.step(press); const kicks = state.kick !== null; play(m, 1 - after); m.step(press); return { kicks, later: state.kick !== null };
}
/** A kick out that comes down in the field and stops there: seconds until somebody has it. */
export function shortKickOut(format: Format): number {
  const m = inPocket(20, 10, format), { state } = m; Object.assign(state, { half: 2, clock: 0, lastPlay: true }); playUntil(m, () => m.buttons().main?.id === 'kickOut' && m.buttons().main!.enabled, 1, { y: -1 }); m.step({ ...IDLE, y: -1, main: true }); playUntil(m, s => !!s.kick?.launched, 2); expect(state.kick!.out).toBe(true);
  Object.assign(state.ball, { x: 28, y: 0.2, z: 0, vx: 0, vy: -1, vz: 0 }); state.landing = null; for (const p of state.players) p.thinks = 0; let t = 0; while (state.phase === 'open' && state.ball.holder < 0 && t < 30) { m.step(IDLE); t += 1 / 60; } return t;
}
