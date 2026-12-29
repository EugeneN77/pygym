/** Tries, and the kick at goal that follows. */
import { handling, kicks, penalties, scoring } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { timing } from '../config/timing';
import { lengthOf, reaches, tmo } from '../config/tmo';
import { kickerAt, kickTimes, launchPoint, type KickKind } from '../core/kickPath';
import { clamp, hypot } from '../core/math';
import { chance, decide, dir, emit, enter, lawsOf, onward, other, STEP, skillOf, sudden } from './flow';
import { startGoalKick } from './kicking';
import { stand } from './movement';
import { kickerOf } from './penalty';
import { AWAITS, WATCH } from './places';
import { form, goOnWith, scrumAt } from './restarts';
import type { MatchState, PlayerState, Shot, Team } from './types';

/** The kick at goal of somebody rated `goal` from `x` metres beside the middle, `t` seconds after they got ready. For kicks worth three, `ahead` says how far beyond halfway it is: from further out it swings more. */
export function meterOf(x: number, goal: number, t: number, ahead = scoring.nearBy): { spread: number; speed: number; error: number; green: number } {
  const spread = (scoring.spread + scoring.byWidth * Math.abs(x) + scoring.byDepth * Math.max(0, scoring.nearBy - ahead)) * (scoring.wild - scoring.byGoal * goal), speed = scoring.pointer - scoring.pointerByGoal * goal;
  return { spread, speed, error: spread * Math.cos(t * speed), green: Math.min(1, rules.goalWidth / spread) };
}
export const isGood = (error: number): boolean => Math.abs(error) <= rules.goalWidth;

/** The carrier is over the line. The points count at once, the ball is on the turf a moment later. */
export function scoreTry(state: MatchState, p: PlayerState): void {
  const speed = hypot(p.vx, p.vz), tackled = p.mode === 'held' || p.mode === 'down', how = tackled ? 'tackled' : speed > scoring.dives || chased(state, p) ? 'dive' : 'touchDown';
  const wait = how === 'dive' ? timing.dive : how === 'touchDown' ? timing.touchDown : timing.fallAfter; count(state, p);
  state.pass = null; state.kick = null; state.take = null; state.landing = null; state.queued = null; state.power = 0;
  if (!tackled) { p.mode = 'busy'; p.act = 'ground'; p.busy = rules.tryPause; p.dodge = p.plant = 0; }
  state.scored = { player: p.id, team: p.team, x: p.x, z: p.z, in: wait, at: state.time + wait, by: nearest(state, p).id, shown: -1 };
  enter(state, 'try'); emit(state, { type: 'whistle', why: 'try' }); emit(state, { type: 'try', player: p.id, x: p.x + p.vx * wait * 0.75, z: p.z + p.vz * wait * 0.75, how, in: wait });
}
/** The ball is on the turf in front of them. */
export function putDown(state: MatchState, p: PlayerState): void {
  Object.assign(state.ball, { holder: -1, last: p.id, state: 'dead', x: p.x + Math.sin(p.facing) * 0.45, y: handling.lies, z: p.z - Math.cos(p.facing) * 0.45, vx: 0, vy: 0, vz: 0 });
}
/** The TMO has seen it grounded there. Everybody is on their feet again by now. */
export function giveTry(state: MatchState, p: PlayerState, x: number, z: number): void {
  count(state, p); state.scored = { player: p.id, team: p.team, x, z, in: 0, at: state.time, by: nearest(state, p).id, shown: -1, given: true };
  enter(state, 'try'); emit(state, { type: 'whistle', why: 'try' }); emit(state, { type: 'try', player: p.id, x: p.x, z: p.z, how: 'given', in: 0 });
}
function count(state: MatchState, { team }: PlayerState): void { state.score[team] += rules.tryPoints; state.stats.tries[team]++; state.attacking = team; state.foul = null; }
/** The opponent who is closest to them. */
function nearest({ players }: MatchState, p: PlayerState): PlayerState {
  let best = p, least = Infinity; for (const q of players) if (q.team !== p.team) { const far = hypot(q.x - p.x, q.z - p.z); if (far < least) { least = far; best = q; } } return best;
}
const chased = (state: MatchState, p: PlayerState): boolean => { const q = nearest(state, p); return hypot(q.x - p.x, q.z - p.z) < scoring.near; };

/** The scorer slows down before the end of the in-goal. */
function slow(p: PlayerState): void {
  const d = dir(p.team), most = Math.sqrt(2 * 9 * Math.max(0, PITCH.halfLength + PITCH.inGoal - 0.6 - p.z * d));
  if (p.vz * d > most) p.vz = most * d;
}

const MARK = new Float64Array(2), LOST = new Float64Array(2);
/** Heading from a place to the middle of the posts. */
export const wayTo = (team: Team, x: number, z: number): number => Math.atan2(-x, z - dir(team) * PITCH.halfLength);
/** The ground that a kicker who stands still covers until the boot is at the ball: they set off from standing, which costs them the ground of half the time it takes to be up to speed. */
function runUp(kind: KickKind): void { kickerAt(kind, kickTimes(kind).contact, MARK); kickerAt(kind, kicks.settles / 2, LOST); MARK[0] -= LOST[0]; MARK[1] -= LOST[1]; }

/** Everybody in place for a kick at goal: a conversion in line with the try, or a penalty at the mark. */
export function lineUpShot(state: MatchState, team: Team, x: number, z: number, points: Shot['points']): void {
  const d = dir(team), mark = clamp(x, 1 - PITCH.halfWidth, PITCH.halfWidth - 1), from = points === 2 ? d * (PITCH.halfLength - rules.conversionFrom) : d * Math.min(z * d, PITCH.halfLength - penalties.nearest), way = wayTo(team, mark, from), { players, ball } = state;
  const { perSide, tee } = lawsOf(state), watch = WATCH[state.setup.format ?? 'sevens'], apart = perSide === 7 ? 5 : 4, kind = tee ? 'placeKick' : 'dropKick';
  if (points === 3) form(state, other(team), AWAITS, mark, from);
  for (const p of players) {
    const n = p.id % perSide;
    if (p.team !== team) { if (points === 2) stand(p, (n - (perSide - 1) / 2) * apart * d, d * (PITCH.halfLength + 1.5), onward(other(team))); }
    // Whoever would be off the pitch stands on the other side of the kicker.
    else { const at = mark - watch[n][0] * d; stand(p, Math.abs(at) < PITCH.halfWidth - 1 ? at : mark + watch[n][0] * d, from + watch[n][1] * d, onward(team)); }
  }
  // So far back that the run brings the boot to the ball on the mark.
  const p = kickerOf(state, team), [right, up, back] = launchPoint(kind), s = Math.sin(way), c = Math.cos(way); runUp(kind);
  const a = MARK[0] + right, b = MARK[1] + back;
  stand(p, mark - (c * a - s * b), from - (s * a + c * b), way);
  Object.assign(ball, tee ? { holder: -1, last: p.id, state: 'tee', bounces: 0, x: mark, y: up, z: from, vx: 0, vy: 0, vz: 0 } : { holder: p.id, last: p.id, state: 'held', bounces: 0 }); state.hold = null; state.ruck = null;
  if (team === 0) state.selected = p.id;
  state.shot = { team, kicker: p.id, x: mark, z: from, points }; state.scored = null;
  const { speed } = meterAt(state, 0), off = Math.sqrt(-2 * Math.log(1 - chance(state, 'kick') * 0.999)) * Math.cos(2 * Math.PI * chance(state, 'kick'));
  // The first time after they have steadied themselves at which the pointer is in the middle, give or take.
  let best = Math.PI / 2 / speed; while (best < scoring.steadies) best += Math.PI / speed;
  state.kicksAt = Math.max(0.5, best + off * skillOf(state, team).goalKickError);
  enter(state, points === 2 ? 'conversion' : 'shot'); emit(state, { type: 'setPiece', kind: points === 2 ? 'conversion' : 'shot', team, x: mark, z: from }); aim(state);
}
/** The meter of the kick at goal that is on, so many seconds after everybody was in place. */
export function meterAt({ shot, players }: MatchState, t: number): ReturnType<typeof meterOf> { const { kicker, x, z, team, points } = shot!; return meterOf(x, players[kicker].goal, t, points === 3 ? z * dir(team) : undefined); }
function aim(state: MatchState): void {
  const { spread, error } = meterAt(state, state.phaseTime);
  state.meter = { x: error / spread, error, spread, secondsLeft: Math.max(0, lawsOf(state).shotTime - state.phaseTime) };
}

export const canShoot = (state: MatchState, team: Team): boolean => (state.phase === 'conversion' || state.phase === 'shot') && state.meter !== null && state.shot?.team === team && !state.kick;
/** Kicks at goal with the pointer where it is now. */
export function shoot(state: MatchState): void {
  const { meter } = state, { team, kicker, x, z } = state.shot!;
  startGoalKick(state, state.players[kicker], lawsOf(state).tee ? 'placeKick' : 'dropKick', meter!.error, wayTo(team, x, z));
}
/** A kick at goal is over, one way or another. */
export function settle(state: MatchState, { team, kicker, x, z, points }: Shot, how: 'good' | 'wide' | 'late', type: 'conversion' | 'shot' | 'dropGoal'): void {
  const good = how === 'good';
  if (good) { state.score[team] += points === 2 ? rules.conversionPoints : rules.penaltyPoints; state.stats[type === 'conversion' ? 'conversions' : type === 'shot' ? 'penalties' : 'dropGoals'][team]++; }
  emit(state, type === 'shot' ? { type, player: kicker, good, points: 3 } : { type, player: kicker, good });
  const { scorersKickOff } = lawsOf(state), theirs = other(team); state.shot = null; state.kick = null; state.meter = null;
  if (good && sudden(state)) { decide(state); return; }
  if (points === 2 || good) goOnWith(state, { kind: 'kickOff', team: scorersKickOff ? team : theirs, x: 0, z: 0, in: scoring.watch });
  else if (how === 'wide') goOnWith(state, { kind: 'dropOut', team: theirs, x: 0, z: dir(team) * PITCH.twentyTwo, in: scoring.watch });
  else goOnWith(state, scrumAt(theirs, x, z));
}

/** One step of a try or a kick at goal. */
export function stepScoring(state: MatchState): void {
  const { scored, shot, ball, phase, kick } = state;
  if (phase === 'try' && scored) {
    const scorer = state.players[scored.player]; slow(scorer);
    if (scored.in > 0 && (scored.in -= STEP) <= STEP / 2) {
      scored.in = 0; scored.x = scorer.x; scored.z = scorer.z;
      putDown(state, scorer);
    }
    if (state.phaseTime < rules.tryPause + (scored.given ? tmo.joy : 0)) return;
    // It is shown again, from when everybody had been put in place at the earliest. The TMO has shown it already.
    if (!scored.given && (scored.shown = scored.shown < 0 ? reaches('try', state.placed - scored.at) : scored.shown + STEP) < lengthOf('try') - STEP / 2) return;
    state.scored = null; if (sudden(state)) decide(state); else lineUpShot(state, scored.team, scored.x, 0, 2);
    return;
  }
  if (phase !== 'conversion' && phase !== 'shot' || !shot) return;
  const { team, points } = shot, type = points === 2 ? 'conversion' : 'shot';
  if (!kick) {
    if (!state.meter) return;
    aim(state);
    if (state.phaseTime >= lawsOf(state).shotTime) { settle(state, shot, 'late', type); return; }
    if ((team === 1 || state.setup.autoplay) && state.phaseTime >= state.kicksAt) shoot(state);
    return;
  }
  // It counts as it passes the posts, and they watch it down.
  if (!kick.launched || ball.z * dir(team) < PITCH.halfLength) return;
  settle(state, shot, isGood(kick.goal!) ? 'good' : 'wide', type);
}
