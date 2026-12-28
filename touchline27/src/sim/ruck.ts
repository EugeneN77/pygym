/** Rucks: who comes, who wins the ball, and how it gets out. */
import { penalties, rucks } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { SKILL } from '../config/skill';
import { timing } from '../config/timing';
import { HOLDS, type Slot } from '../core/holds';
import { clamp, hypot, wrapAngle } from '../core/math';
import { gather } from './ball';
import { across, chance, emit, endPlay, enter, lawsOf, other, STEP } from './flow';
import { canRun, runTo } from './movement';
import { flightTime, receiverOn } from './passing';
import { award } from './penalty';
import type { Hold, MatchState, PlayerState, Ruck, Side, Team } from './types';

const PLACES: readonly Slot[] = [...HOLDS.ruck, HOLDS.steal[1]], STEAL = HOLDS.ruck.length, HALF = STEAL - 1;
/** The places of the side with the ball and of the other one, in the order in which they are taken. */
const OURS = [1, 2, 3], THEIRS = [4, 5, 6], IN = [...OURS, ...THEIRS, STEAL];
/** Where the ball lies: beside and behind the middle, straight in front of whoever fetches it. */
const BALL = { x: PLACES[HALF].x, z: 0.54 };

/** Chance that the side with the ball keeps it. */
export const keepChance = (attack: number, defence: number, tackleQuality: number, keep: number = rucks.keep): number =>
  clamp(keep + rucks.byStrength * (attack - defence) - rucks.byTackle * tackleQuality, rucks.least, rucks.most);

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
  // In Fifteens it is work for forwards.
  const { full } = lawsOf(state); let best: PlayerState | null = null, least = within;
  for (const p of state.players) {
    if (p.team !== team || !free(p) || r.who.includes(p.id) || r.digger === p.id) continue;
    // Whoever the user controls is left to them if there is somebody else.
    const far = hypot(p.x - x, p.z - z) + (p.id === state.selected && !state.setup.autoplay ? 6 : 0) + (full && p.shirt > 8 ? rucks.backsLater : 0);
    if (far < least) { best = p; least = far; }
  }
  return best;
}
/** The place that the next one of a team takes, −1 when there is none left. The first of the other side goes for the ball while nobody keeps them off it. */
function nextPlace(r: Ruck, team: Team): number {
  if (team === r.team) return OURS.find(n => r.who[n] < 0) ?? -1;
  if (r.who[STEAL] < 0 && THEIRS.every(n => r.who[n] < 0) && OURS.every(n => r.since[n] < 0)) return STEAL;
  return THEIRS.filter(n => r.who[n] >= 0).length + (r.who[STEAL] < 0 ? 0 : 1) < THEIRS.length ? THEIRS.find(n => r.who[n] < 0)! : -1;
}
/** Sends one more player of a team there. */
function call(state: MatchState, r: Ruck, team: Team, within: number = rucks.from): void {
  const n = nextPlace(r, team); if (n < 0) return;
  const { x, z } = placeOf(r, n), p = nearest(state, r, team, x, z, within);
  if (p) { r.who[n] = p.id; r.since[n] = -1; }
}

/** Who is in a place, −1 for nobody. */
const there = (r: Ruck, n: number | undefined): number => (n !== undefined && r.since[n] >= 0 ? r.who[n] : -1);
/** Tells everybody who holds on to somebody in this place, or did. */
function rebind(state: MatchState, r: Ruck, n: number): void {
  for (const m of IN) if (r.since[m] >= 0 && m !== n && (PLACES[m].on === n || PLACES[m].also === n)) emit(state, { type: 'bind', player: r.who[m], on: there(r, PLACES[m].on), also: there(r, PLACES[m].also) });
}

/** The scrum-half, or the nearest free player if they are on the ground or far away. */
function digger(state: MatchState, r: Ruck): number {
  const { x, z } = placeOf(r, HALF), p = nearest(state, r, r.team, x, z, Infinity);
  const half = state.players.find(q => q.team === r.team && q.shirt === 9 && free(q) && !r.who.includes(q.id));
  return half && (!p || hypot(half.x - x, half.z - z) < hypot(p.x - x, p.z - z) + (lawsOf(state).full ? rucks.halfLaterXV : rucks.halfLater)) ? half.id : p ? p.id : -1;
}

/** A tackle has come to an end with the ball on the ground. */
export function enterRuck(state: MatchState, hold: Hold): void {
  const c = state.players[hold.carrier], s = c.team === 0 ? 1 : -1, lies = PLACES[0];
  const r: Ruck = {
    team: c.team, tackled: c.id, x: c.x + c.vx * c.slide / 2 - lies.x * s, z: c.z + c.vz * c.slide / 2 - lies.z * s, ballX: 0, ballZ: 0, time: 0, quality: hold.quality,
    who: PLACES.map(() => -1), since: PLACES.map(() => -1), strength: [0, 0], committed: [false, false], winner: null, digger: -1, won: 0, digs: -1,
  };
  spot(r, BALL.x, BALL.z, 0, at); r.ballX = at.x; r.ballZ = at.z;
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
  // Too late for the ball: somebody already keeps them off it.
  if (r.who[STEAL] >= 0 && r.since[STEAL] < 0 && OURS.some(n => r.since[n] >= 0)) { const n = THEIRS.find(n => r.who[n] < 0); if (n !== undefined) r.who[n] = r.who[STEAL]; r.who[STEAL] = -1; }
  for (const n of IN) {
    if (r.who[n] < 0) continue;
    const p = state.players[r.who[n]], { x, z, facing } = placeOf(r, n);
    if (r.since[n] < 0) {
      if (!free(p)) { r.who[n] = -1; continue; }
      const far = runTo(p, x, z, facing);
      if (far > rucks.takes) { waits = Math.max(waits, far / canRun(p)); continue; }
      p.mode = 'bound'; p.act = null; p.vx = p.vz = 0; r.since[n] = r.time;
      r.strength[p.team] += Math.max(0, rucks.arrival - r.time) * (p.team === 1 && !state.setup.autoplay ? SKILL[state.setup.difficulty].ruckSupport : 1);
      emit(state, { type: 'join', player: p.id, hold: n === STEAL ? 'steal' : 'ruck', role: PLACES[n].role, slot: n === STEAL ? 1 : n, on: there(r, PLACES[n].on), also: there(r, PLACES[n].also) });
      rebind(state, r, n);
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

/** Some of those in the ruck let go. */
function release(state: MatchState, r: Ruck, places: readonly number[]): void {
  for (const n of places) { if (r.since[n] >= 0) state.players[r.who[n]].mode = 'free'; r.who[n] = r.since[n] = -1; }
}
/** Everybody lets go, and the ruck is over. */
function letGo(state: MatchState, r: Ruck): void {
  release(state, r, IN);
  for (const p of state.players) { p.look = null; if (p.act === 'over' || p.act === 'through') p.act = null; }
  state.ruck = null;
}
function breakUp(state: MatchState, r: Ruck): void { letGo(state, r); state.turnedFor = 0; enter(state, 'open'); }

/** Whoever won the ball for the other side goes straight for it, from wherever they are. Says how far it still is. */
function goStraight(r: Ruck, p: PlayerState): number {
  const dx = p.x - r.ballX, dz = p.z - r.ballZ, far = hypot(dx, dz) || 1, near = Math.min(far, rucks.bends);
  p.act = r.won > rucks.jam ? 'through' : far < 1.6 ? 'over' : null;
  return runTo(p, r.ballX + dx / far * near, r.ballZ + dz / far * near, Math.atan2(-dx, dz));
}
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
    const near = (r.winner === null || kept ? goRound(r, p) : goStraight(r, p)) < 0.35;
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
  if (p.act === 'gather' && r.digs >= timing.pickUp - STEP / 2) { won(state, r); gather(state, p); p.mode = 'free'; p.act = null; p.busy = 0; breakUp(state, r); enough(state, r); return; }
  if (p.act === 'dig' && ball.holder === r.tackled && r.digs >= timing.digGather - STEP / 2) ball.holder = ball.last = p.id;
  if (ball.holder < 0) { won(state, r); breakUp(state, r); }
}
/** Long after time nobody needs to see how a side that leads keeps the ball. */
function enough(state: MatchState, r: Ruck): void {
  const { score, late } = state; if (late > rules.longEnough && r.winner !== r.team && score[r.winner!] > score[r.team]) endPlay(state);
}
/** One more phase for those who kept the ball. */
function won(state: MatchState, r: Ruck): void { if (r.winner === r.team) state.phaseCount++; }
/** Who takes the ball away from the other side: whoever has their hands on it already, or the nearest who is free or in the ruck. */
function thief(state: MatchState, r: Ruck): number {
  const team = other(r.team); let best = nearest(state, r, team, r.ballX, r.ballZ, Infinity), from = -1;
  for (const n of [STEAL, ...THEIRS]) {
    if (r.since[n] < 0) continue; const q = state.players[r.who[n]];
    if (n === STEAL || !best || hypot(q.x - r.ballX, q.z - r.ballZ) < hypot(best.x - r.ballX, best.z - r.ballZ)) { best = q; from = n; } if (n === STEAL) break;
  }
  if (from >= 0) release(state, r, [from]);
  return best?.id ?? -1;
}

/** One step of a ruck. It sets where people want to go, so it comes before they move. */
export function stepRuck(state: MatchState): void {
  const r = state.ruck;
  if (!r) return;
  if (state.phase !== 'ruck') { letGo(state, r); return; }
  r.time += STEP;
  const waits = gatherRound(state, r), { ruckFrom, ruckLimit } = lawsOf(state);
  if (r.winner === null && r.time >= ruckFrom && (waits === 0 || waits > rucks.waits || r.time > ruckLimit - 0.1)) {
    const keeps = keepChance(r.strength[r.team], r.strength[other(r.team)], r.quality, lawsOf(state).full ? rucks.keepXV : rucks.keep);
    r.winner = chance(state, 'ruck') < keeps ? r.team : other(r.team);
    // Somebody had their hands on it before any help came: the one on the ground should have let go.
    if (r.winner !== r.team && lawsOf(state).full && r.since[STEAL] >= 0 && OURS.every(n => r.since[n] < 0 || r.since[n] > r.since[STEAL]) && chance(state, 'ruck') < penalties.holdingOn) { award(state, r.winner, r.x, r.z, r.tackled, 'holdingOn'); return; }
    // Those who have lost let go: they are driven off the ball, or have had to let the others have it.
    if (r.winner !== r.team) { r.digger = -1; release(state, r, OURS); } else release(state, r, [STEAL]);
  }
  if (r.winner !== null) r.won += STEP;
  fetch(state, r);
}
