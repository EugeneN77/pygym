/** Fifteens through the director: whole matches, and single moments that are set up and then watched. */
import { BONE } from '../../../src/anim/skeleton';
import { handGap } from '../../../src/anim/bodyShape';
import { Judged, SETUP } from '../../../src/dev/judge';
import { shirt } from '../../../src/sim/flow';
import { settle } from '../../../src/sim/scoring';
import { createTee } from '../../../src/render/ball';
import { createWear } from '../../../src/render/wear';
import { createTurfWear } from '../../../src/world/turfWear';
import type { Match, SimEvent, Team } from '../../../src/sim/types';
import { conversionFrom, conversionIn, passUnderPressure, penaltyAt, pieceAt, XV } from '../sim/driveXV';
import { IDLE, STEP } from '../../../src/sim/match';
import { choose } from '../../../src/sim/penalty';
import { playUntil } from '../sim/drive';
import { kit } from './director';
import { shapes } from './pair';

const o = new Float64Array(7), LINEOUT = -34;
/** Goes on with a match that has been set up, watched as whole matches are. A match is nothing but its state. */
export function watched(m: Match, thumbs: (m: Match) => object = () => ({})): Judged { const j = new Judged(kit, m.setup, thumbs); Object.assign(j.session.match.state, m.state); return j; }
/** Plays on for so many seconds, and says what happened. */
export function goOn(j: Judged, seconds: number, each: () => void = () => {}): SimEvent[] {
  const { match } = j.session, until = match.state.time + seconds, told: SimEvent[] = []; while (match.state.time < until) { j.frame(); told.push(...match.events); each(); } return told;
}

/** A scrum or lineout at each moment that matters. `won` says whether the side that feeds or throws in gets the ball. */
export function pieceWatched(kind: 'scrum' | 'lineout', { team = 0 as Team } = {}) {
  const m = pieceAt(kind, kind === 'scrum' ? 0 : LINEOUT, 0, team); m.state.players.forEach(p => { p.thinks = 1e9; });
  const j = watched(m), { state } = j.session.match, piece = state.setPiece!;
  const at = (t: number): void => { while (state.setPiece && piece.time < t - 1e-6) j.frame(); };
  return { j, state, piece, at, move: (n: number): string | null => j.animator.current(piece.who[n]) };
}
/** Furthest that a hand in the pack is from the body it holds, at a moment. */
export function looseHands({ j, piece }: ReturnType<typeof pieceWatched>, holds: readonly { on?: number; also?: number }[]): number {
  let most = 0;
  holds.forEach(({ on, also }, n) => { if (on === undefined) return; for (const h of [0, 1] as const) most = Math.max(most, handGap(shapes, j.animator, piece.who[n], h, piece.who[h && also !== undefined ? also : on])); });
  return most;
}
/** Height of the lower one of somebody's feet. */
export const feetAt = (j: Judged, i: number): number => Math.min(...[BONE.toeL, BONE.toeR].map(b => { j.animator.bone(i, b, o); return o[1]; }));

/** A pass under pressure that slips through the hands of whoever it is for. */
export function droppedPass(): { j: Judged; told: SimEvent[]; by: number } {
  for (let seed = 1; seed < 400; seed++) {
    const m = passUnderPressure(seed); if (!m.state.pass) throw new Error('nobody passes'); let falls = false; for (let t = 0; t < 1.2; t += STEP) { m.step(IDLE); falls ||= m.events.some(e => e.type === 'knockOn'); } if (!falls) continue;
    const j = watched(passUnderPressure(seed)), told = goOn(j, 1.6); return { j, told, by: (told.find(e => e.type === 'knockOn') as { player: number }).player };
  }
  throw new Error('nobody drops the ball');
}
/** A conversion from so far aside, up to the kick and a second after it. */
export function offTee(x: number, team: Team): Judged {
  const m = conversionFrom(x, team); let taps = false; m.state.kicksAt = team === 0 ? 1e9 : m.state.phaseTime + 0.8; const j = watched(m, () => ({ main: taps }));
  goOn(j, 0.8); taps = true; goOn(j, 2.4); return j;
}
/** How the ball lies on the tee: the height of its middle, and how far its long axis is from upright, degrees. */
export function onTee(x: number): { up: number; tilt: number } { const j = watched(conversionFrom(x)); goOn(j, 0.5); const { ball } = j.director, [qx, , qz] = [ball[3], ball[4], ball[5]]; return { up: ball[1], tilt: Math.acos(1 - 2 * (qx * qx + qz * qz)) * 180 / Math.PI }; }
/** A kick at goal from a penalty that goes over. */
export function penaltyGoal(): { j: Judged; told: SimEvent[]; kicker: number } {
  const m = penaltyAt(0, -20); choose(m.state, 'posts'); playUntil(m, s => s.phase === 'shot' && s.phaseTime > 0.4 && Math.abs(s.meter!.error) < 0.6, 9);
  const j = watched(m, () => ({ main: true })), { kicker } = m.state.shot!; return { j, told: goOn(j, 4.5), kicker };
}

/** Something that has just been told in a match, and what everybody does about it in the seconds after. */
export function toldOf(e: SimEvent, seconds = 1.8): { moves: (team: Team) => string[]; of: (n: number) => string[]; unhandled: string[] } {
  const m = pieceAt('freeKick', 0, 0); m.state.players.forEach(p => { p.thinks = 1e9; }); const j = watched(m); j.frame();
  const { match } = j.session; match.state.phase = 'open'; match.state.restart = null; j.frame();
  const { step } = match; let once = true; match.step = input => { step.call(match, input); if (once) { match.state.events.push(e); once = false; } };
  const from = match.state.time; goOn(j, seconds);
  const list = (ids: number[]): string[] => j.log.filter(l => l.at >= from && ids.includes(l.player)).map(l => l.move);
  return { of: n => list([n]), moves: team => list(match.state.players.filter(p => p.team === team).map(p => p.id)), unhandled: j.verdict.unhandled };
}
export const idOf = (team: Team, n: number): number => shirt(pieceAt('freeKick', 0, 0).state, team, n).id;
export const FIFTEENS = { ...SETUP, format: XV.format };

/** Where the tee lies: before a conversion, during it, once the ball is through, and after the kick-off has been set up. The same in Sevens, where there is none. */
export function teeOver(): Record<'before' | 'during' | 'after' | 'next' | 'sevens', [number, number] | null> {
  const tee = createTee(), where = (m: Match): [number, number] | null => { tee.update(m.state, m.events); return tee.mesh.visible ? [Math.round(tee.mesh.position.x), Math.round(tee.mesh.position.z)] : null; };
  const m = conversionFrom(20), before = pieceAt('scrum', 0, 0), open = where(before), during = where(m); settle(m.state, m.state.shot!, 'good', 'conversion'); m.step(IDLE); const after = where(m); playUntil(m, s => !s.next, 5); where(m);
  const next = where(m), seven = createTee(), s = conversionIn('sevens'); seven.update(s.state, s.events); return { before: open, during, after, next, sevens: seven.mesh.visible ? [0, 0] : null };
}
/** How torn the turf is under the feet of whoever is worn least of the sixteen in a scrum, and a few metres from them. */
export function wornByScrum(): { least: number; beside: number } {
  const m = pieceAt('scrum', 0, 0), turf = createTurfWear(), { j } = pieceWatched('scrum'), wear = createWear(30, { wet: 0, turf }); wear.update(m, j.animator, m.events, 1 / 60);
  return { least: Math.min(...m.state.setPiece!.who.map(i => turf.at(m.state.players[i].x, m.state.players[i].z))), beside: turf.at(5, 0) };
}

/** What shirt 9 does with a penalty that is tapped. */
export function tapOf(kind: 'freeKick' | 'penaltyTap'): string[] {
  const m = kind === 'freeKick' ? pieceAt('freeKick', 0, 0) : penaltyAt(0, 0); if (kind === 'penaltyTap') choose(m.state, 'tap'); playUntil(m, s => s.phase === 'tap' && !s.next, 3);
  const j = watched(m), { id } = shirt(m.state, 0, 9); goOn(j, 1.5); return j.log.filter(l => l.player === id).map(l => l.move);
}
