/** Tries, and the kick at goal that follows. */
import { handling, kicks, scoring } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { SKILL } from '../config/skill';
import { timing } from '../config/timing';
import { kickerAt, kickTimes, launchPoint } from '../core/kickPath';
import { clamp, hypot } from '../core/math';
import { chance, dir, emit, enter, lawsOf, onward, other, shirt, STEP } from './flow';
import { startGoalKick } from './kicking';
import { stand } from './movement';
import { WATCH } from './places';
import { goOnWith } from './restarts';
import type { MatchState, PlayerState, Team } from './types';

/** The kick at goal of somebody rated `goal` from `x` metres beside the middle, `t` seconds after they got ready. */
export function meterOf(x: number, goal: number, t: number): { spread: number; speed: number; error: number; green: number } {
  const spread = (scoring.spread + scoring.byWidth * Math.abs(x)) * (scoring.wild - scoring.byGoal * goal), speed = scoring.pointer - scoring.pointerByGoal * goal;
  return { spread, speed, error: spread * Math.cos(t * speed), green: Math.min(1, rules.goalWidth / spread) };
}
export const isGood = (error: number): boolean => Math.abs(error) <= rules.goalWidth;

/** The carrier is over the line. The points count at once, the ball is on the turf a moment later. */
export function scoreTry(state: MatchState, p: PlayerState): void {
  const speed = hypot(p.vx, p.vz), tackled = p.mode === 'held' || p.mode === 'down', how = tackled ? 'tackled' : speed > scoring.dives || chased(state, p) ? 'dive' : 'touchDown';
  const wait = how === 'dive' ? timing.dive : how === 'touchDown' ? timing.touchDown : timing.fallAfter;
  state.score[p.team] += rules.tryPoints; state.stats.tries[p.team]++; state.attacking = p.team;
  state.pass = null; state.kick = null; state.take = null; state.landing = null; state.queued = null; state.power = 0;
  if (!tackled) { p.mode = 'busy'; p.act = 'ground'; p.busy = rules.tryPause; p.dodge = p.plant = 0; }
  state.scored = { player: p.id, team: p.team, x: p.x, z: p.z, in: wait };
  enter(state, 'try'); emit(state, { type: 'whistle', why: 'try' }); emit(state, { type: 'try', player: p.id, x: p.x + p.vx * wait * 0.75, z: p.z + p.vz * wait * 0.75, how, in: wait });
}
function chased(state: MatchState, p: PlayerState): boolean {
  for (const q of state.players) if (q.team !== p.team && hypot(q.x - p.x, q.z - p.z) < scoring.near) return true;
  return false;
}

/** The scorer slows down before the end of the in-goal. */
function slow(p: PlayerState): void {
  const d = dir(p.team), most = Math.sqrt(2 * 9 * Math.max(0, PITCH.halfLength + PITCH.inGoal - 0.6 - p.z * d));
  if (p.vz * d > most) p.vz = most * d;
}

const MARK = new Float64Array(2), LOST = new Float64Array(2);
/** Heading from the mark of a conversion to the middle of the posts. */
const wayTo = (team: Team, x: number): number => Math.atan2(-x, -dir(team) * rules.conversionFrom);
function lineUpConversion(state: MatchState, team: Team, x: number): void {
  const d = dir(team), mark = clamp(x, 1 - PITCH.halfWidth, PITCH.halfWidth - 1), z = d * (PITCH.halfLength - rules.conversionFrom), way = wayTo(team, mark), { players, ball } = state;
  const { perSide } = lawsOf(state), watch = WATCH[state.setup.format ?? 'sevens'], apart = perSide === 7 ? 5 : 4;
  for (const p of players) {
    const n = p.id % perSide;
    if (p.team !== team) stand(p, (n - (perSide - 1) / 2) * apart * d, d * (PITCH.halfLength + 1.5), onward(other(team)));
    // Whoever would be off the pitch stands on the other side of the kicker.
    else { const at = mark - watch[n][0] * d; stand(p, Math.abs(at) < PITCH.halfWidth - 1 ? at : mark + watch[n][0] * d, z + watch[n][1] * d, onward(team)); }
  }
  // So far back that the run brings the boot to the ball on the mark.
  const p = shirt(state, team, 10), [right, , back] = launchPoint('dropKick'), s = Math.sin(way), c = Math.cos(way);
  // They set off from standing, which costs them the ground of half the time it takes to be up to speed.
  kickerAt('dropKick', kickTimes('dropKick').contact, MARK); kickerAt('dropKick', kicks.settles / 2, LOST);
  const a = MARK[0] - LOST[0] + right, b = MARK[1] - LOST[1] + back;
  stand(p, mark - (c * a - s * b), z - (s * a + c * b), way);
  Object.assign(ball, { holder: p.id, last: p.id, state: 'held', bounces: 0 }); state.hold = null; state.ruck = null;
  if (team === 0) state.selected = p.id;
  const { speed } = meterOf(mark, p.goal, 0), off = Math.sqrt(-2 * Math.log(1 - chance(state, 'kick') * 0.999)) * Math.cos(2 * Math.PI * chance(state, 'kick'));
  // The first time after they have steadied themselves at which the pointer is in the middle, give or take.
  let best = Math.PI / 2 / speed; while (best < scoring.steadies) best += Math.PI / speed;
  state.kicksAt = Math.max(0.5, best + off * SKILL[state.setup.autoplay && team === 0 ? 'medium' : state.setup.difficulty].goalKickError);
  state.scored!.x = mark; state.scored!.in = 0;
  enter(state, 'conversion'); emit(state, { type: 'setPiece', kind: 'conversion', team, x: mark, z }); aim(state, p);
}
function aim(state: MatchState, p: PlayerState): void {
  const { spread, error } = meterOf(state.scored!.x, p.goal, state.phaseTime);
  state.meter = { x: error / spread, error, spread, secondsLeft: Math.max(0, lawsOf(state).shotTime - state.phaseTime) };
}

export const canConvert = (state: MatchState, team: Team): boolean => state.phase === 'conversion' && state.meter !== null && state.scored?.team === team && !state.kick;
/** Kicks at goal with the pointer where it is now. */
export function convert(state: MatchState): void {
  const { scored, meter } = state, p = shirt(state, scored!.team, 10);
  startGoalKick(state, p, meter!.error, wayTo(p.team, scored!.x));
}
/** After points one side or the other kicks off. */
function over(state: MatchState, team: Team): void { state.scored = null; state.kick = null; state.meter = null; goOnWith(state, { kind: 'kickOff', team: lawsOf(state).scorersKickOff ? team : other(team), x: 0, z: 0, in: scoring.watch }); }

/** One step of a try or a conversion. */
export function stepScoring(state: MatchState): void {
  const { scored, players, ball, phase } = state;
  if (!scored) return;
  const { team } = scored, scorer = players[scored.player];
  if (phase === 'try') {
    slow(scorer);
    if (scored.in > 0 && (scored.in -= STEP) <= STEP / 2) {
      scored.in = 0; scored.x = scorer.x; scored.z = scorer.z;
      Object.assign(ball, { holder: -1, last: scorer.id, state: 'dead', x: scorer.x + Math.sin(scorer.facing) * 0.45, y: handling.lies, z: scorer.z - Math.cos(scorer.facing) * 0.45, vx: 0, vy: 0, vz: 0 });
    }
    if (state.phaseTime >= rules.tryPause) lineUpConversion(state, team, scored.x);
    return;
  }
  if (phase !== 'conversion') return;
  const { kick, meter } = state;
  if (!kick) {
    if (!meter) return;
    aim(state, shirt(state, team, 10));
    if (state.phaseTime >= lawsOf(state).shotTime) { emit(state, { type: 'conversion', player: shirt(state, team, 10).id, good: false }); over(state, team); return; }
    if ((team === 1 || state.setup.autoplay) && state.phaseTime >= state.kicksAt) convert(state);
    return;
  }
  // It counts as it passes the posts, and they watch it down.
  if (!kick.launched || ball.z * dir(team) < PITCH.halfLength) return;
  const good = isGood(kick.goal!);
  if (good) { state.score[team] += rules.conversionPoints; state.stats.conversions[team]++; }
  emit(state, { type: 'conversion', player: kick.by, good }); over(state, team);
}
