/** Rucks: who comes, who wins the ball, and how it gets out. */
import { rucks } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { SKILL } from '../config/skill';
import { timing } from '../config/timing';
import { HOLDS } from '../core/holds';
import { clamp, hypot, wrapAngle } from '../core/math';
import { gather } from './ball';
import { across, chance, emit, endPlay, enter, other, STEP } from './flow';
import { canRun, runTo } from './movement';
import { flightTime, receiverOn } from './passing';
import type { Hold, MatchState, PlayerState, Ruck, Side, Team } from './types';

const PLACES = HOLDS.ruck, HALF = PLACES.length - 1;
/** The places of the side with the ball and of the other one, in the order in which they are taken. */
const OURS = [1, 2, 3], THEIRS = [4, 5, 6];
/** Where the ball lies: behind the middle. */
const BALL = 0.54;

/** Chance that the side with the ball keeps it. */
export const keepChance = (attack: number, defence: number, tackleQuality: number): number =>
  clamp(rucks.keep + rucks.byStrength * (attack - defence) - rucks.byTackle * tackleQuality, rucks.least, rucks.most);

/** World place and heading of somewhere in the ruck, told as the side with the ball sees it. */
function spot(r: Ruck, x: number, z: number, turn: number, out: { x: number; z: number; facing: number }): void {
  const s = r.team === 0 ? 1 : -1;
  out.x = r.x + x * s; out.z = r.z + z * s; out.facing = wrapAngle(turn + (r.team === 0 ? 0 : Math.PI));
}
const at = { x: 0, z: 0, facing: 0 };
const placeOf = (r: Ruck, n: number): typeof at => {
  const { x, z, turn } = PLACES[n]; spot(r, x, z, turn, at);
  // Whoever fetches the ball keeps their feet on the pitch.
  if (n === HALF) at.x = clamp(at.x, 0.35 - PITCH.halfWidth, PITCH.halfWidth - 0.35);
  return at;
};
const free = (p: PlayerState): boolean => p.mode === 'free' && p.onside;

/** The nearest free player of a team who has no place in the ruck yet, or null if nobody is near enough. */
function nearest(state: MatchState, r: Ruck, team: Team, x: number, z: number, within: number): PlayerState | null {
  let best: PlayerState | null = null, least = within;
  for (const p of state.players) {
    if (p.team !== team || !free(p) || r.who.includes(p.id) || r.digger === p.id) continue;
    // Whoever the user controls is left to them if there is somebody else.
    const far = hypot(p.x - x, p.z - z) + (p.id === state.selected && !state.setup.autoplay ? 6 : 0);
    if (far < least) { best = p; least = far; }
  }
  return best;
}
/** Sends one more player of a team to the next place. */
function call(state: MatchState, r: Ruck, team: Team, within: number = rucks.from): void {
  for (const n of team === r.team ? OURS : THEIRS) if (r.who[n] < 0) {
    const { x, z } = placeOf(r, n), p = nearest(state, r, team, x, z, within);
    if (p) { r.who[n] = p.id; r.since[n] = -1; }
    return;
  }
}

/** The scrum-half, or the nearest free player if they are on the ground or far away. */
function digger(state: MatchState, r: Ruck): number {
  const { x, z } = placeOf(r, HALF), p = nearest(state, r, r.team, x, z, Infinity);
  const half = state.players.find(q => q.team === r.team && q.shirt === 9 && free(q) && !r.who.includes(q.id));
  return half && (!p || hypot(half.x - x, half.z - z) < hypot(p.x - x, p.z - z) + rucks.halfLater) ? half.id : p ? p.id : -1;
}

/** A tackle has come to an end with the ball on the ground. */
export function enterRuck(state: MatchState, hold: Hold): void {
  const c = state.players[hold.carrier], s = c.team === 0 ? 1 : -1, lies = PLACES[0];
  const r: Ruck = {
    team: c.team, tackled: c.id, x: c.x + c.vx * c.slide / 2 - lies.x * s, z: c.z + c.vz * c.slide / 2 - lies.z * s, ballX: 0, ballZ: 0, time: 0, quality: hold.quality,
    who: PLACES.map(() => -1), since: PLACES.map(() => -1), strength: [0, 0], committed: [false, false], winner: null, digger: -1, won: 0, digs: -1,
  };
  spot(r, 0, BALL, 0, at); r.ballX = at.x; r.ballZ = at.z;
  state.ruck = r; r.who[0] = c.id; r.since[0] = 0; r.digger = digger(state, r);
  for (let n = 0; n < rucks.attackers; n++) call(state, r, r.team);
  for (let n = 0; n < rucks.defenders; n++) call(state, r, other(r.team));
  enter(state, 'ruck');
}

export const canCommit = (r: Ruck, team: Team): boolean => r.winner === null && !r.committed[team] && r.time <= rules.ruckCommit;
/** Secure for the side with the ball, Steal for the other. Counts once. */
export function commit(state: MatchState, team: Team): boolean {
  const r = state.ruck;
  if (state.phase !== 'ruck' || !r || !canCommit(r, team)) return false;
  r.committed[team] = true; r.strength[team] += rucks.tap; call(state, r, team);
  return true;
}

/** One step for everybody who is in the ruck or on the way there. Says how long the last of those takes who still matter. */
function gatherRound(state: MatchState, r: Ruck): number {
  let waits = 0;
  for (let n = 1; n < HALF; n++) {
    if (r.who[n] < 0) continue;
    const p = state.players[r.who[n]], { x, z, facing } = placeOf(r, n);
    if (r.since[n] < 0) {
      if (!free(p)) { r.who[n] = -1; continue; }
      const far = runTo(p, x, z, facing);
      if (far > rucks.takes) { waits = Math.max(waits, far / canRun(p)); continue; }
      p.mode = 'bound'; p.act = null; p.vx = p.vz = 0; r.since[n] = r.time;
      r.strength[p.team] += Math.max(0, rucks.arrival - r.time) * (p.team === 1 && !state.setup.autoplay ? SKILL[state.setup.difficulty].ruckSupport : 1);
      emit(state, { type: 'join', player: p.id, role: PLACES[n].role, slot: n });
    }
    // Into place over the time that two bodies take to line up.
    const left = timing.align - (r.time - r.since[n]), k = left > STEP ? STEP / left : 1;
    p.x += (x - p.x) * k; p.z += (z - p.z) * k; p.facing = wrapAngle(p.facing + wrapAngle(facing - p.facing) * k);
  }
  return waits;
}

/** The side that the user pushes the stick to, or the one with more room. */
function sideFor(state: MatchState, p: PlayerState): Side | null {
  const left = receiverOn(state, 'L', p), right = receiverOn(state, 'R', p);
  if (left < 0 || right < 0) return left >= 0 ? 'L' : right >= 0 ? 'R' : null;
  if (p.team === 0 && !state.setup.autoplay && Math.abs(state.stickX) > 0.4) return state.stickX < 0 ? 'L' : 'R';
  return p.x * across(p.team, 'L') < 0 ? 'L' : 'R';
}

/** Everybody lets go, and the ruck is over. */
function letGo(state: MatchState, r: Ruck): void {
  for (let n = 1; n < HALF; n++) if (r.who[n] >= 0 && r.since[n] >= 0) state.players[r.who[n]].mode = 'free';
  for (const p of state.players) { p.look = null; if (p.act === 'over' || p.act === 'through') p.act = null; }
  state.ruck = null;
}
function breakUp(state: MatchState, r: Ruck): void { letGo(state, r); state.turnedFor = 0; enter(state, 'open'); }

/** Runs to the ball, and round the others for whoever comes from the front. Says how far it still is. */
function goRound(r: Ruck, p: PlayerState): number {
  const s = r.team === 0 ? 1 : -1, x = (p.x - r.x) * s, z = (p.z - r.z) * s;
  // Somebody who got up in the middle of it steps over whoever lies there.
  const inside = Math.abs(x) < 0.95 && z > -1.25 && z < 0.9;
  // And nobody waits for ever for a crowd to let them through.
  const jammed = r.won > rucks.jam;
  p.act = jammed ? 'through' : inside ? 'over' : null;
  if (inside || jammed || z > 0.15) { const { x: toX, z: toZ, facing } = placeOf(r, HALF); return runTo(p, toX, toZ, facing); }
  const side = x < 0 ? -1 : 1, out = Math.abs(x) > rucks.round - 0.4;
  // Sideways first, then past them.
  spot(r, side * (rucks.round + 0.3), out ? 0.8 : Math.min(z, -1.2), 0, at); runTo(p, at.x, at.z, null);
  return Infinity;
}

/** The ball is won. Whoever fetches it bends down for it, and passes or runs. */
function fetch(state: MatchState, r: Ruck): void {
  const { players, ball } = state, kept = r.winner === r.team;
  // The digger may have been knocked over meanwhile.
  if (r.digger < 0 || r.digs < 0 && !free(players[r.digger])) r.digger = r.winner === null || kept ? digger(state, r) : thief(state, r);
  if (r.digger < 0) return;
  const p = players[r.digger];
  if (r.digs < 0) {
    const near = goRound(r, p) < 0.35;
    if (r.winner === null || !near) return;
    r.digs = 0; p.mode = 'busy'; p.vx = p.vz = p.wishX = p.wishZ = 0;
    const side = kept ? sideFor(state, p) : null, to = side ? receiverOn(state, side, p) : -1;
    if (!side || to < 0) { p.act = 'gather'; p.busy = timing.pickUp + STEP; emit(state, { type: 'gather', player: p.id, how: kept ? 'pickUp' : 'steal', in: timing.pickUp }); return; }
    const q = players[to], far = hypot(q.x - p.x, q.z - p.z);
    p.act = 'dig'; p.busy = 1; emit(state, { type: 'dig', player: p.id, to, releaseIn: timing.dig });
    state.pass = { by: p.id, to, side, offload: false, wait: timing.dig, time: 0, flight: flightTime(far), fromX: ball.x, fromY: ball.y, fromZ: ball.z, toX: q.x, toZ: q.z };
    return;
  }
  r.digs += STEP; p.wishX = p.wishZ = 0;
  if (p.act === 'gather' && r.digs >= timing.pickUp - STEP / 2) { won(state, r); gather(state, p); p.mode = 'free'; p.act = null; p.busy = 0; breakUp(state, r); lastChance(state, r); return; }
  if (p.act === 'dig' && ball.holder === r.tackled && r.digs >= timing.digGather - STEP / 2) ball.holder = ball.last = p.id;
  if (ball.holder < 0) { won(state, r); breakUp(state, r); }
}
/** One more phase for those who kept the ball. */
function won(state: MatchState, r: Ruck): void { if (r.winner === r.team) state.phaseCount++; }
/** After time each side gets one more chance. Otherwise the ball could go to and fro for minutes. */
function lastChance(state: MatchState, r: Ruck): void { if (state.lastPlay && r.winner !== r.team && ++state.lateSteals >= rules.lastChances) endPlay(state); }
/** Who takes the ball away from the other side: the nearest who is free, or one of those in the ruck. */
function thief(state: MatchState, r: Ruck): number {
  const { x, z } = placeOf(r, HALF), team = other(r.team), p = nearest(state, r, team, x, z, 4);
  if (p) return p.id;
  for (const n of THEIRS) if (r.who[n] >= 0) { const q = state.players[r.who[n]]; q.mode = 'free'; r.who[n] = r.since[n] = -1; return q.id; }
  return nearest(state, r, team, x, z, Infinity)?.id ?? -1;
}

/** One step of a ruck. It sets where people want to go, so it comes before they move. */
export function stepRuck(state: MatchState): void {
  const r = state.ruck;
  if (!r) return;
  if (state.phase !== 'ruck') { letGo(state, r); return; }
  r.time += STEP;
  const waits = gatherRound(state, r);
  if (r.winner === null && r.time >= rules.ruckFrom && (waits === 0 || waits > rucks.waits || r.time > rules.ruckLimit - 0.1)) {
    const keeps = keepChance(r.strength[r.team], r.strength[other(r.team)], r.quality);
    r.winner = chance(state, 'ruck') < keeps ? r.team : other(r.team);
    if (r.winner !== r.team) r.digger = -1;
  }
  if (r.winner !== null) r.won += STEP;
  fetch(state, r);
}
