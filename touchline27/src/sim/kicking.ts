/** Kicks from the hand: how far they go, the run of the kicker, and who may go after them. */
import { drops, handling, kicks, scoring } from '../config/play';
import { PITCH } from '../config/rules';
import { timing } from '../config/timing';
import { kickerAt, kickTimes, launchPoint, type KickKind } from '../core/kickPath';
import { clamp, hypot, smooth, wrapAngle } from '../core/math';
import { heightFor, launch } from './ball';
import { between, dir, emit, enter, holderOf, onward, other, STEP } from './flow';
import type { Kick, MatchState, PlayerState, Team } from './types';

const DEG = Math.PI / 180, before = new Float64Array(2), after = new Float64Array(2);

/** How far a kick in open play goes, metres, for a Punt rating and a power from 0 to 1. */
export const kickRange = (punt: number, power: number): number => kicks.shortest + kicks.byPunt * (punt - 55) + power * (kicks.byPower + kicks.byBoth * punt);
/** How long a kick that goes so far is in the air, seconds. */
export const hangTime = (range: number): number => kicks.hangs + (kicks.hangsMost - kicks.hangs) * clamp((range - kicks.shortest) / (kicks.longest - kicks.shortest), 0, 1);
/** Heading of a kick that is aimed from −1, left on the screen, to 1. */
const wayOf = (team: Team, aimX: number, most: number): number => wrapAngle(onward(team) - clamp(aimX, -1, 1) * most * DEG * dir(team));

/** What a kick by the user would be if it began now: its heading and range. Null when there is none to aim. For the guide on the turf. */
export function aimOf(state: MatchState): { kind: KickKind; way: number; range: number } | null {
  const { restart, power, ball, players } = state;
  if (state.phase === 'restart' && restart?.team === 0 && restart.kind !== 'penaltyTouch' && ball.holder >= 0 && !state.kick) {
    const short = state.stickY < -kicks.pullBack; return { kind: 'dropKick', way: wayOf(0, state.stickX, kicks.asideRestart), range: short ? (kicks.shortFrom + kicks.shortTo) / 2 : (kicks.deepFrom + kicks.deepTo) / 2 };
  }
  if (power <= 0 || !canKick(state, 0)) return null;
  return { kind: power < kicks.chip ? 'chip' : 'punt', way: wayOf(0, state.stickX, kicks.aside), range: kickRange(players[ball.holder].punt, power) };
}

/** Whether whoever has the ball may kick it now. */
export const canKick = (state: MatchState, team: Team): boolean => state.phase === 'open' && state.attacking === team && holderOf(state)?.mode === 'free' && !state.pass && !state.kick;
/** Whoever has just bent down for the ball, or caught it, needs a moment before they can kick it. */
export const ready = (state: MatchState): boolean => state.heldFor >= timing.upright;

/** The one with the ball begins to kick it, or the kicker of a restart does. For a restart, power 0 is short and 1 is deep. */
export function startKick(state: MatchState, kind: KickKind, aimX: number, power: number): void {
  const p = holderOf(state), restart = state.phase === 'restart' ? state.restart!.kind : null;
  if (!p || state.kick) return;
  const range = !restart ? kickRange(p.punt, power) : power < 0.5 ? between(state, 'kick', kicks.shortFrom, kicks.shortTo) : between(state, 'kick', kicks.deepFrom, kicks.deepTo);
  state.kick = { by: p.id, kind, restart, time: 0, launched: false, way: wayOf(p.team, aimX, restart ? kicks.asideRestart : kicks.aside), range, vx: p.vx, vz: p.vz, fromX: p.x, fromZ: p.z, home: false, half: false, goal: null, out: false };
  const { contact } = kickTimes(kind);
  p.mode = 'busy'; p.act = 'kick'; p.busy = contact + timing.followThrough; p.plant = p.dodge = 0; state.power = 0;
  emit(state, { type: 'windUp', player: p.id, kick: kind, launchIn: contact });
}

/** Somebody begins a kick that way, whatever the stick says. */
function begin(state: MatchState, p: PlayerState, kind: KickKind, way: number, range: number, restart: Kick['restart'], goal: number | null): void {
  const { contact } = kickTimes(kind);
  state.kick = { by: p.id, kind, restart, time: 0, launched: false, way, range, vx: p.vx, vz: p.vz, fromX: p.x, fromZ: p.z, home: false, half: false, goal, out: goal === null };
  p.mode = 'busy'; p.act = 'kick'; p.busy = contact + timing.followThrough; p.plant = p.dodge = 0; state.power = 0;
  emit(state, { type: 'windUp', player: p.id, kick: kind, launchIn: contact });
}
/** A kick at goal that is to pass so far beside the middle of the posts, metres to the right of the screen. The boot meets the ball where the kicker's `mark` is. */
export const startGoalKick = (state: MatchState, p: PlayerState, kind: KickKind, error: number, way: number): void => begin(state, p, kind, way, 0, null, error);
/** A punt into touch, that way and so far. */
export const kickOut = (state: MatchState, p: PlayerState, way: number, range: number, restart: Kick['restart']): void => begin(state, p, 'punt', way, range, restart, null);

/** With time up: over the nearer touchline, wherever they are. */
export function putOut(state: MatchState, p: PlayerState): void {
  const d = dir(p.team), side = Math.sign(p.x || 1), dx = side * PITCH.halfWidth - p.x, at = p.z * d, line = PITCH.halfLength;
  // Not into an in-goal, neither the own one nor the other.
  const on = clamp(Math.sqrt(Math.max(0, drops.outOver ** 2 - dx * dx)), Math.max(0, 4 - line - at), Math.max(1, line - 4 - at)); kickOut(state, p, Math.atan2(dx, -on * d), hypot(dx, on) + drops.outBeyond, null);
}

/** The ball has left the hands of the kicker, so that a tackle comes too late. */
export const ballGone = (kick: Kick): boolean => kick.launched || kick.time > (kickTimes(kick.kind).drop ?? 0);

/** Moves the kicker along the run of the kick, for one step. */
function run(p: PlayerState, kick: Kick): void {
  kickerAt(kick.kind, kick.time, before); kickerAt(kick.kind, kick.time + STEP, after);
  const right = (after[0] - before[0]) / STEP, back = (after[1] - before[1]) / STEP, s = Math.sin(kick.way), c = Math.cos(kick.way), w = smooth(kick.time / kicks.settles);
  p.vx = kick.vx * (1 - w) + (c * right - s * back) * w; p.vz = kick.vz * (1 - w) + (s * right + c * back) * w;
  p.x += p.vx * STEP; p.z += p.vz * STEP;
  // Square to the kick by the time the ball leaves the hands.
  const off = wrapAngle(kick.way - p.facing), left = (kickTimes(kick.kind).drop ?? 0.1) - kick.time;
  p.facing = wrapAngle(p.facing + (left > STEP ? off * STEP / left : off));
}

/** Boot meets ball. */
function strike(state: MatchState, p: PlayerState, kick: Kick): void {
  const { ball, players } = state, [x, y, z] = launchPoint(kick.kind), s = Math.sin(kick.way), c = Math.cos(kick.way), fromX = p.x + c * x - s * z, fromZ = p.z + s * x + c * z;
  emit(state, { type: 'launch', player: p.id, kick: kick.kind }); kick.launched = true; kick.fromX = fromX; kick.fromZ = fromZ;
  if (kick.goal !== null) {
    // Over the bar at the place that the meter gave.
    const far = dir(p.team) * PITCH.halfLength - fromZ, seconds = Math.max(drops.quickest, hypot(kick.goal - fromX, far) / scoring.speed);
    Object.assign(ball, { x: fromX, y, z: fromZ, vx: (kick.goal - fromX) / seconds, vz: far / seconds, vy: (scoring.height - y) / seconds + handling.gravity / 2 * seconds, holder: -1, bounces: 0, state: 'kick', last: p.id });
    return;
  }
  const toX = fromX + s * kick.range, toZ = fromZ - c * kick.range;
  launch(ball, [fromX, y, fromZ], toX, toZ, heightFor(hangTime(kick.range), y));
  ball.state = 'kick'; ball.last = p.id; state.landing = { x: toX, z: toZ, in: hangTime(kick.range) }; state.called = 9;
  kick.home = !state.brought; kick.half = !kick.restart && !state.broughtHalf && fromZ * dir(p.team) < 0;
  if (kick.restart) { state.restart = null; if (kick.restart !== 'penaltyTouch') state.attacking = other(p.team); state.phaseCount = 1; enter(state, 'open'); }
  else { state.stats.kicks[p.team]++; for (const q of players) if (q.team === p.team && (q.z - p.z) * dir(p.team) > 0.3) q.onside = false; }
}

/** Those ahead of the kicker, until the kicker has passed them or an opponent has run with the ball. */
function onside(state: MatchState): void {
  const { players, kick, ball } = state;
  if (state.onsideIn > 0) {
    const p = holderOf(state);
    if (p) state.onsideIn -= hypot(p.vx, p.vz) * STEP;
    if (p === null && ball.state !== 'pass' || state.onsideIn <= 0 || state.phase !== 'open') { state.onsideIn = 0; for (const q of players) q.onside = true; }
  } else if (kick?.launched && !kick.restart) {
    const by = players[kick.by];
    for (const q of players) if (!q.onside && q.team === by.team && (by.z - q.z) * dir(by.team) >= 0) q.onside = true;
  }
}

/** One step of a kick: charging it is left to the buttons. */
export function stepKick(state: MatchState): void {
  const { kick, landing } = state;
  if (landing && (landing.in -= STEP) <= 0) state.landing = null;
  state.called += STEP;
  onside(state);
  if (!kick) return;
  const p = state.players[kick.by];
  if (p.act !== 'kick') { if (!kick.launched) state.kick = null; return; }
  run(p, kick); kick.time += STEP;
  if (!kick.launched && kick.time >= kickTimes(kick.kind).contact - STEP / 2) strike(state, p, kick);
}

/** The user holds the button for more power and lets go to kick. */
export function charge(state: MatchState, held: boolean): void {
  if (state.power <= 0) return;
  if (!canKick(state, 0)) { state.power = 0; return; }
  if (held) { state.power = Math.min(1, state.power + kicks.charge * STEP); return; }
  if (!ready(state)) return;
  startKick(state, state.power < kicks.chip ? 'chip' : 'punt', state.stickX, state.power);
}
/** The user calls for a catch. */
export function callCatch(state: MatchState): void { if (state.called >= kicks.callsAgain) state.called = 0; }
/** How far from a kick somebody still gets their hands on it. */
export const catchReach = (state: MatchState, p: PlayerState): number => handling.reach + (p.id === state.selected && !state.setup.autoplay && state.called <= kicks.calls ? handling.timed : 0);
