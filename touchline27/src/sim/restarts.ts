/** When play stops, what it goes on with, and where everybody stands for it. */
import { kicks, pieces } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { clamp } from '../core/math';
import { between, chance, dir, emit, endPlay, enter, holderOf, inOwn22, inOwnGoal, onward, other, STEP } from './flow';
import { startKick } from './kicking';
import { stand } from './movement';
import { scoreTry } from './scoring';
import { formLineout, formScrum } from './setPieces';
import type { MatchState, Next, Phase, PieceKind, PlayerState, Stoppage, Team } from './types';

const PHASE: Readonly<Record<PieceKind, Phase>> = { kickOff: 'restart', dropOut: 'restart', freeKick: 'tap', lineout: 'lineout', scrum: 'scrum' };

/** Play has stopped. Chooses what comes next, from where the ball is and who had it last. */
export function stoppage(state: MatchState, why: Stoppage): void {
  const { ball, players, kick } = state, holder = holderOf(state), at = holder ?? ball, last = holder ?? players[ball.last], from: Team = last.team;
  let next: Next;
  if (why === 'touch') {
    // Straight out from outside the own 22, a kick gains nothing.
    const straight = !holder && kick?.launched && !kick.home && ball.bounces === 0 && ball.last === kick.by, d = dir(from), z = straight ? Math.min(at.z * d, kick.fromZ * d) * d : at.z, most = PITCH.halfLength - rules.fiveMetres;
    next = { kind: 'lineout', team: other(from), x: Math.sign(at.x) * PITCH.halfWidth, z: clamp(z, -most, most), in: pieces.pause };
  } else if (why === 'badRestart') next = { kind: 'freeKick', team: other(players[kick!.by].team), x: 0, z: kick!.restart === 'dropOut' ? -dir(players[kick!.by].team) * PITCH.twentyTwo : 0, in: pieces.pause };
  else {
    const defends: Team = at.z < 0 ? 1 : 0, line = -dir(defends);
    next = why === 'madeDead'
      ? { kind: 'scrum', team: other(defends), x: clamp(at.x, rules.fiveMetres - PITCH.halfWidth, PITCH.halfWidth - rules.fiveMetres), z: line * (PITCH.halfLength - rules.fiveMetres), in: pieces.pause }
      : { kind: 'dropOut', team: defends, x: 0, z: line * PITCH.twentyTwo, in: pieces.pause };
  }
  ball.state = holder ? 'held' : 'dead';
  state.pass = null; state.kick = null; state.landing = null; state.queued = null; state.power = 0; state.phaseCount = 1;
  emit(state, { type: 'whistle', why: 'stoppage' });
  goOnWith(state, next);
}
/** What play goes on with, if there is time for it. */
export function goOnWith(state: MatchState, next: Next): void {
  const { phase } = state;
  endPlay(state);
  if (state.phase !== phase) return;
  state.next = next; state.attacking = next.team; state.restart = next.kind === 'lineout' || next.kind === 'scrum' ? null : { kind: next.kind, team: next.team, x: next.x, z: next.z };
  enter(state, PHASE[next.kind]);
}

/** Metres to the right as the team sees it, and forwards from the mark, for shirts 9 to 15. */
type Places = readonly (readonly [number, number])[];
const KICKS: Places = [[-16, -1.6], [0, -2.6], [-27, -1.6], [-8, -1.6], [8, -1.6], [26, -1.6], [15, -10]];
const RECEIVES: Places = [[0, -20], [-12, -29], [-24, -31], [-9, -13], [8, -13], [21, -29], [4, -38]];
const TAPS: Places = [[0, 0], [7, -3], [-17, -8], [-7, -3], [13, -6], [21, -9], [-10, -14]];
const AWAITS: Places = [[0, -11.5], [-7, -11], [-23, -12.5], [7, -11], [14, -11.5], [23, -12.5], [0, -25]];

function form(state: MatchState, team: Team, places: Places, x: number, z: number): void {
  const d = dir(team);
  for (const p of state.players) if (p.team === team) { const [a, f] = places[p.id % rules.perSide]; stand(p, clamp(x - a * d, 1 - PITCH.halfWidth, PITCH.halfWidth - 1), z + f * d, onward(team)); }
}

/** Puts everybody in their places, all in one step. */
export function lineUp(state: MatchState, next: Next): void {
  const { kind, team, x, z } = next, { ball } = state;
  state.next = null; state.hold = null; state.ruck = null; state.take = null; state.attacking = team; state.brought = false; state.onsideIn = 0; ball.bounces = 0;
  state.restart = null; state.setPiece = null;
  if (kind === 'lineout') formLineout(state, next); else if (kind === 'scrum') formScrum(state, next);
  else {
    const tap = kind === 'freeKick', taker = team * rules.perSide + (tap ? 0 : 1);
    state.restart = { kind, team, x, z };
    form(state, team, tap ? TAPS : KICKS, x, z); form(state, other(team), tap ? AWAITS : RECEIVES, x, z);
    ball.holder = ball.last = taker; ball.state = 'held';
    if (team === 0) state.selected = taker;
  }
  enter(state, PHASE[kind]);
  if (kind === 'kickOff') emit(state, { type: 'whistle', why: 'start' });
  emit(state, { type: 'setPiece', kind, team, x, z });
}

/** Whether the user can take their kick now. */
export const canStart = (state: MatchState, team: Team): boolean => state.phase === 'restart' && state.restart?.team === team && !state.next && !state.kick;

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
  const { phase, ball, kick } = state;
  if (phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') return;
  const holder = holderOf(state), at = holder ?? ball, wide = Math.abs(at.x) >= PITCH.halfWidth, long = Math.abs(at.z), inGoal = long > PITCH.halfLength;
  if (holder && !inOwn22(holder.team, holder.z)) state.brought = true;
  if (kick?.launched && kick.restart && !holder) {
    const { team } = state.players[kick.by], gone = (ball.z - (kick.restart === 'kickOff' ? 0 : -dir(team) * PITCH.twentyTwo)) * dir(team);
    if (ball.bounces === 0 ? wide && !inGoal : ball.bounces === 1 && gone < (kick.restart === 'kickOff' ? rules.tenMetres : 0)) { stoppage(state, 'badRestart'); return; }
  }
  const mine = inOwnGoal(holder?.team ?? state.players[ball.last].team, at.z);
  // Whoever carries it over the goal line and a touchline at once is in touch.
  if (wide && (!inGoal || holder && !mine)) { stoppage(state, 'touch'); return; }
  if (holder && !mine && (inGoal || drives(holder))) { scoreTry(state, holder); return; }
  if (!inGoal) return;
  if (wide || long >= PITCH.halfLength + PITCH.inGoal) stoppage(state, mine ? 'madeDead' : 'dead');
  else if (holder && mine && holder.mode === 'down') stoppage(state, 'madeDead');
}
