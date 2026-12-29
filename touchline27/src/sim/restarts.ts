/** When play stops, what it goes on with, and where everybody stands for it. */
import { errors, kicks, pieces } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { clamp } from '../core/math';
import { between, chance, dir, emit, endPlay, enter, holderOf, inOwn22, inOwnGoal, lawsOf, onward, other, shirt, STEP } from './flow';
import { startKick } from './kicking';
import { stand } from './movement';
import { AWAITS, KICKS, RECEIVES, TAPS, type Places } from './places';
import { lineUpShot, scoreTry } from './scoring';
import { callFoul, inDoubt } from './review';
import { formLineout, formScrum } from './setPieces';
import type { MatchState, Next, Phase, PieceKind, PlayerState, Stoppage, Team } from './types';

const PHASE: Readonly<Record<PieceKind, Phase>> = { kickOff: 'restart', dropOut: 'restart', goalDropOut: 'restart', freeKick: 'tap', lineout: 'lineout', scrum: 'scrum', penalty: 'penalty', penaltyTap: 'tap', penaltyTouch: 'restart', shot: 'shot' };

/** Where a restart is taken from. */
const lineOf = (kind: NonNullable<MatchState['restart']>['kind'], team: Team): number => (kind === 'kickOff' ? 0 : -dir(team) * (kind === 'goalDropOut' ? PITCH.halfLength : PITCH.twentyTwo));
/** A scrum there, or as near as it may be to the lines. */
export function scrumAt(team: Team, x: number, z: number): Next {
  const wide = PITCH.halfWidth - rules.fiveMetres, long = PITCH.halfLength - rules.fiveMetres; return { kind: 'scrum', team, x: clamp(x, -wide, wide), z: clamp(z, -long, long), in: pieces.pause };
}

/** Play is dead, wherever the ball is. */
export function halt(state: MatchState): void {
  state.ball.state = state.ball.holder >= 0 ? 'held' : 'dead';
  state.dropped = null; state.aiming = null; state.meter = null; state.pass = null; state.kick = null; state.landing = null; state.queued = null; state.power = 0; state.phaseCount = 1;
  emit(state, { type: 'whistle', why: 'stoppage' });
}

/** Play has stopped. */
export function stoppage(state: MatchState, why: Stoppage): void { const next = nextAfter(state, why); halt(state); goOnWith(state, next); }
/** What comes next, from where the ball is and who had it last. */
export function nextAfter(state: MatchState, why: Stoppage): Next {
  const { ball, players, kick, dropped } = state, { full } = lawsOf(state), holder = holderOf(state), at = holder ?? ball, last = holder ?? players[ball.last], from: Team = last.team;
  let next: Next;
  if (why === 'touch') {
    // Straight out from outside the own 22, a kick gains nothing.
    const straight = !holder && kick?.launched && !kick.home && kick.restart !== 'penaltyTouch' && ball.bounces === 0 && ball.last === kick.by, d = dir(from), z = straight ? Math.min(at.z * d, kick.fromZ * d) * d : at.z, most = PITCH.halfLength - rules.fiveMetres;
    // From the own half, by a side that won it there, and out after a bounce in the other side's 22: they throw in themselves.
    const again = kick?.restart === 'penaltyTouch', far = full && !holder && !!kick?.half && ball.bounces > 0 && ball.last === kick.by && at.z * d > PITCH.twentyTwo;
    if (far) emit(state, { type: 'fiftyTwentyTwo', team: from });
    next = { kind: 'lineout', team: far || again ? from : other(from), x: Math.sign(at.x) * PITCH.halfWidth, z: clamp(z, -most, most), in: pieces.pause };
  } else if (why === 'badRestart' && full) { const { team } = players[kick!.by]; next = scrumAt(other(team), 0, lineOf(kick!.restart!, team)); }
  else if (why === 'knockOn' && dropped!.z * dir(from) <= PITCH.halfLength) next = scrumAt(other(from), dropped!.x, dropped!.z);
  else if (why === 'badRestart') next = { kind: 'freeKick', team: other(players[kick!.by].team), x: 0, z: kick!.restart === 'dropOut' ? -dir(players[kick!.by].team) * PITCH.twentyTwo : 0, in: pieces.pause };
  else {
    const defends: Team = at.z < 0 ? 1 : 0, line = -dir(defends), short = full && why !== 'dead';
    next = why === 'madeDead'
      ? scrumAt(other(defends), at.x, line * PITCH.halfLength)
      : { kind: short ? 'goalDropOut' : 'dropOut', team: defends, x: 0, z: line * (short ? PITCH.halfLength : PITCH.twentyTwo), in: pieces.pause };
  }
  return next;
}
/** What play goes on with, if there is time for it, and once a tackle has been looked at for which the whistle was about to go. */
export function goOnWith(state: MatchState, next: Next): void {
  if (state.foul && callFoul(state, state.foul, next)) return;
  const { phase } = state;
  endPlay(state);
  if (state.phase !== phase) return;
  state.next = next; state.attacking = next.team; state.restart = next.kind === 'lineout' || next.kind === 'scrum' ? null : { kind: next.kind, team: next.team, x: next.x, z: next.z };
  enter(state, PHASE[next.kind]);
}

/** Nobody stands further back than this. */
const DEEP = PITCH.halfLength + PITCH.inGoal - 1;
export function form(state: MatchState, team: Team, places: Places, x: number, z: number): void {
  const d = dir(team), at = places[state.setup.format ?? 'sevens'], from = team * at.length, room = DEEP + z * d, line = room - DEEP + PITCH.halfLength; let least = Infinity, most = 0;
  // Near a touchline all but the one at the mark move over, so that the last of them is still on the pitch.
  const wide = PITCH.halfWidth - 1; let left = -wide, right = wide;
  for (const [a, f] of at) { least = Math.min(least, -f); most = Math.max(most, -f); left = Math.min(left, x - a * d); right = Math.max(right, x - a * d); }
  // Near their own line there is less room behind them, and nobody has to go further back than that line for the first of them.
  const moves = wide - right - (left + wide), tight = most > room, first = Math.min(least, Math.max(0, line + 0.2));
  for (const p of state.players) if (p.team === team) {
    const [a, f] = at[p.id - from], back = tight ? first + (-f - least) * (room - first) / (most - least) : -f;
    stand(p, clamp(x - a * d + (a || f ? moves : 0), -wide, wide), clamp(z - back * d, -DEEP, DEEP), onward(team));
  }
}

/** Puts everybody in their places, all in one step. */
export function lineUp(state: MatchState, next: Next): void {
  const { kind, team, x, z } = next, { ball } = state;
  state.next = null; state.foul = null; state.hold = null; state.ruck = null; state.take = null; state.attacking = team; state.brought = state.broughtHalf = false; state.dropped = null; state.onsideIn = 0; ball.bounces = 0;
  state.restart = null; state.setPiece = null; if (kind !== 'penalty' && kind !== 'penaltyTouch') state.penalty = null;
  if (kind === 'shot') { lineUpShot(state, team, x, z, 3); return; }
  if (kind === 'lineout') formLineout(state, next); else if (kind === 'scrum') formScrum(state, next);
  else {
    const tap = PHASE[kind] !== 'restart' || kind === 'penaltyTouch', taker = shirt(state, team, tap && kind !== 'penaltyTouch' ? 9 : 10).id;
    state.restart = { kind, team, x, z };
    form(state, team, tap ? TAPS : KICKS, x, z); form(state, other(team), tap ? AWAITS : RECEIVES, x, z);
    // The kicker changes places with whoever stands at the mark.
    if (kind === 'penaltyTouch') { const p = state.players[taker], q = shirt(state, team, 9), { x: px, z: pz } = p; stand(p, q.x, q.z, p.facing); stand(q, px, pz, q.facing); }
    ball.holder = ball.last = taker; ball.state = 'held';
    if (team === 0) state.selected = taker;
  }
  enter(state, PHASE[kind]);
  if (kind === 'kickOff') emit(state, { type: 'whistle', why: 'start' });
  emit(state, { type: 'setPiece', kind, team, x, z });
}

/** Whether the user can take their kick now. */
export const canStart = (state: MatchState, team: Team): boolean => state.phase === 'restart' && state.restart?.team === team && state.restart.kind !== 'penaltyTouch' && !state.next && !state.kick;

/** One step of a pause, and of whoever has to start play again. */
export function stepRestart(state: MatchState): void {
  const { next, restart, phase } = state;
  if (phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') for (const p of state.players) p.wishX = p.wishZ = 0;
  if (next) { if ((next.in -= STEP) <= STEP / 2) lineUp(state, next); return; }
  if (!restart) return;
  if (phase === 'tap' && state.phaseTime >= pieces.tap) { state.restart = null; enter(state, 'open'); return; }
  if ((restart.team === 1 || state.setup.autoplay) && canStart(state, restart.team) && state.phaseTime >= kicks.waits) {
    const short = chance(state, 'kick') < kicks.short; startKick(state, 'dropKick', between(state, 'kick', -0.6, 0.6), short ? 0 : 1);
  }
}

/** Whether somebody who goes to ground will come to rest so close to the line that they get the ball over it. */
function drives(p: PlayerState): boolean {
  const d = dir(p.team), v = p.vz * d;
  return p.mode === 'down' && p.slide > 0 && v > 0.3 && PITCH.halfLength - (p.z * d + v * p.slide / 2) <= rules.tackledShort;
}

/** Looks whether the ball or its carrier has crossed a line. */
export function stepLines(state: MatchState): void {
  const { phase, ball, kick, hold } = state;
  if (state.dropped || phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') return;
  const holder = holderOf(state), at = holder ?? ball, wide = Math.abs(at.x) >= PITCH.halfWidth, long = Math.abs(at.z), inGoal = long > PITCH.halfLength;
  if (holder && !inOwn22(holder.team, holder.z)) state.brought = true;
  if (holder && holder.z * dir(holder.team) > 0) state.broughtHalf = true;
  if (kick?.launched && kick.restart && kick.restart !== 'penaltyTouch' && !holder) {
    const { team } = state.players[kick.by], gone = (ball.z - lineOf(kick.restart, team)) * dir(team), least = kick.restart === 'kickOff' ? rules.tenMetres : kick.restart === 'goalDropOut' ? rules.fiveMetres : 0;
    if (ball.bounces === 0 ? wide && !inGoal : ball.bounces === 1 && gone < least) { stoppage(state, 'badRestart'); return; }
  }
  const mine = inOwnGoal(holder?.team ?? state.players[ball.last].team, at.z);
  // Whoever carries it over the goal line and a touchline at once is in touch.
  if (wide && (!inGoal || holder && !mine)) { stoppage(state, 'touch'); return; }
  if (holder && !mine && (inGoal || drives(holder))) {
    if (inGoal && hold?.carrier === holder.id && holder.mode === 'held' && inDoubt(state, hold)) return;
    if (lawsOf(state).full && holder.mode === 'held' && hold?.carrier === holder.id && chance(state, 'tackle') < errors.heldUp) { emit(state, { type: 'heldUp', player: holder.id }); stoppage(state, 'heldUp'); return; }
    scoreTry(state, holder); return;
  }
  if (!inGoal) return;
  if (wide || long >= PITCH.halfLength + PITCH.inGoal) stoppage(state, mine ? 'madeDead' : 'dead');
  else if (holder && mine && holder.mode === 'down') stoppage(state, 'madeDead');
}
