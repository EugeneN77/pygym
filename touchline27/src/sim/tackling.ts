/** Tackles: who gets hold of the carrier, how the two of them go down, the offload in between, and those who are beaten. */
import { tackles } from '../config/play';
import { timing } from '../config/timing';
import { chooseHit, chooseSecond, HITS, paceAfterHit, SLIDE, type HitId } from '../core/hits';
import { clamp, hypot, smooth, wrapAngle } from '../core/math';
import { between, chance, emit, enter, lawsOf, STEP, skillOf } from './flow';
import { ballGone } from './kicking';
import { wasHigh } from './review';
import { enterRuck } from './ruck';
import type { Hold, MatchState, PlayerState } from './types';

/** Heading from one player to another. */
const towards = (a: PlayerState, b: PlayerState): number => Math.atan2(b.x - a.x, a.z - b.z);
const DEG = Math.PI / 180;

/** Chance from 0 to 1 that somebody at this distance brings the carrier down. */
function chanceOf(state: MatchState, p: PlayerState, carrier: PlayerState, gap: number, reach: number, manual: boolean): number {
  const { setup, selected } = state;
  // 1 when the two of them close in on each other, 0 when the carrier goes past. Side by side at the same speed is as good as usual.
  const x = p.vx - carrier.vx, z = p.vz - carrier.vz, closing = hypot(x, z);
  const square = closing > 1 ? (x * (carrier.x - p.x) + z * (carrier.z - p.z)) / (closing * (gap || 1)) : hypot(p.vx, p.vz) > 1.5 ? 0.8 : Math.cos(wrapAngle(towards(p, carrier) - p.facing));
  const far = clamp((gap - 0.6) / (reach - 0.6), 0, 1);
  const byUser = p.id === selected && !setup.autoplay, c = tackles.base + (byUser ? manual ? tackles.timed : lawsOf(state).full ? -tackles.passiveXV : -tackles.passive : skillOf(state, p.team).tackling) + tackles.byRating * (p.tackle - 70) - tackles.bySpeed * (hypot(carrier.vx, carrier.vz) - 5) + tackles.square * (square - 0.8) - tackles.stretch * far;
  return lawsOf(state).full ? clamp(c + tackles.moreXV, tackles.least, tackles.mostXV) : clamp(c, tackles.least, tackles.most);
}

/** Where somebody is as the carrier sees it: metres to the right and backwards, and radians turned to the right. */
function seenBy(c: PlayerState, p: PlayerState): [number, number, number] {
  const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.facing), k = Math.cos(c.facing);
  return [dx * k + dz * s, -dx * s + dz * k, wrapAngle(p.facing - c.facing)];
}
/** How they get hold of the carrier, or null if there is no room left beside the one who already has. */
function hitOf(state: MatchState, p: PlayerState, c: PlayerState, first: HitId): HitId | null;
function hitOf(state: MatchState, p: PlayerState, c: PlayerState): HitId;
function hitOf(state: MatchState, p: PlayerState, c: PlayerState, first?: HitId): HitId | null {
  const far = hypot(c.x - p.x, c.z - p.z) || 1, closing = ((p.vx - c.vx) * (c.x - p.x) + (p.vz - c.vz) * (c.z - p.z)) / far;
  const bearing = wrapAngle(towards(c, p) - c.facing), height = between(state, 'tackle', 0.15, 0.95);
  return first ? chooseSecond(first, bearing, closing, height) : chooseHit(bearing, closing, height);
}

/** Goes for the carrier. `manual` is a press of the button, which reaches further and costs time when nobody is there. */
export function attemptTackle(state: MatchState, p: PlayerState, manual: boolean): 'hit' | 'miss' | 'locked' {
  if (p.mode !== 'free' || p.lock > 0 || !p.onside || p.team === state.attacking) return 'locked';
  const { ball, hold } = state, c = ball.holder < 0 ? null : state.players[ball.holder], reach = tackles.reach + (manual ? tackles.reachMore : 0);
  const gap = c ? hypot(c.x - p.x, c.z - p.z) : Infinity;
  const there = c !== null && gap <= reach && !(state.kick && state.kick.by === c.id && ballGone(state.kick));
  if (there && state.phase === 'open' && (c.mode === 'free' || c.act === 'kick')) {
    if (chance(state, 'tackle') < chanceOf(state, p, c, gap, reach, manual)) { begin(state, p, c); return 'hit'; }
    dive(state, p); if (c.act !== 'kick') beat(state, p, c); return 'miss';
  }
  if (there && hold && hold.carrier === c.id && hold.second < 0 && hold.time < timing.fallAfter - 0.05 && join(state, hold, p, c)) return 'hit';
  if (!manual) return 'locked';
  dive(state, p); return 'miss';
}

/** The user presses Tackle. If the carrier is about to come into reach, their player waits for the right moment. */
export function lunge(state: MatchState, p: PlayerState): void {
  if (p.mode !== 'free' || p.lock > 0 || !p.onside || p.team === state.attacking) return;
  state.lunge = { player: p.id, left: tackles.early };
}
/** One step of that. Pressed too early or for nothing, they throw themselves at nobody. */
export function stepLunge(state: MatchState): void {
  const { lunge: now, ball, players } = state; if (!now) return;
  const p = players[now.player], c = ball.holder < 0 ? null : players[ball.holder], reach = tackles.reach + tackles.reachMore;
  // The ball is won, or somebody else plays for the user now.
  if (p.team === state.attacking || p.mode !== 'free' || p.id !== state.selected) { state.lunge = null; return; }
  if (c && hypot(c.x - p.x, c.z - p.z) > reach && nearest(p, c, now.left) <= reach && now.left > 0) { now.left -= STEP; return; }
  state.lunge = null; attemptTackle(state, p, true);
}
/** How close two of them get to each other within so many seconds if both run on. */
function nearest(p: PlayerState, c: PlayerState, seconds: number): number {
  const x = c.x - p.x, z = c.z - p.z, vx = c.vx - p.vx, vz = c.vz - p.vz, t = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, seconds);
  return hypot(x + vx * t, z + vz * t);
}

/** Somebody throws themselves at a carrier and comes up with nothing. */
function dive(state: MatchState, p: PlayerState): void {
  p.mode = 'busy'; p.act = 'tackle'; p.busy = timing.tackle; p.lock = timing.tackleLock;
  emit(state, { type: 'miss', player: p.id });
}

function begin(state: MatchState, p: PlayerState, c: PlayerState): void {
  const speed = hypot(c.vx, c.vz), hit = hitOf(state, p, c), moves = speed > 0.3;
  // The ball may have moved on from a tackle in which people are still falling. They finish that on their own.
  if (state.hold && state.hold.time < timing.fallAfter) fall(state, state.hold);
  state.hold = {
    carrier: c.id, tackler: p.id, second: -1, hit, secondHit: null, time: 0, joined: 0, speed, wayX: moves ? c.vx / speed : Math.sin(c.facing), wayZ: moves ? c.vz / speed : -Math.cos(c.facing),
    from: seenBy(c, p), secondFrom: [0, 0, 0],
    // Arms that have begun to pass go on with it, and that was the one pass they had.
    offloaded: state.pass !== null, quality: clamp(0.4 + 0.01 * (p.tackle - 70) + (HITS[hit].side === 'front' ? 0.15 : 0), 0, 1),
  };
  seize(c); seize(p); state.power = 0; state.kick = null; state.aiming = null; state.meter = null; state.stats.tackles[p.team]++;
  emit(state, { type: 'hit', carrier: c.id, tackler: p.id, hit, speed, high: HITS[hit].height === 'chest' && wasHigh(state, state.hold, speed) }); enter(state, 'tackle');
}
function join(state: MatchState, hold: Hold, p: PlayerState, c: PlayerState): boolean {
  const hit = hitOf(state, p, c, hold.hit); if (!hit) return false;
  hold.second = p.id; hold.secondHit = hit; hold.joined = hold.time; hold.secondFrom = seenBy(c, p); hold.quality = Math.min(1, hold.quality + 0.3); seize(p);
  emit(state, { type: 'hit', carrier: c.id, tackler: p.id, hit, speed: hypot(c.vx, c.vz), high: false });
  return true;
}
function seize(p: PlayerState): void { p.mode = 'held'; p.act = null; p.busy = p.plant = p.dodge = 0; }

/** The carrier gets past. How they do it depends on where the tackler came from. */
function beat(state: MatchState, p: PlayerState, c: PlayerState): void {
  const bearing = wrapAngle(towards(c, p) - Math.atan2(c.vx, -c.vz)), wide = Math.abs(bearing) / DEG, slow = hypot(c.vx, c.vz) < 3, right = bearing > 0;
  const how = wide < 25 && !slow ? 'sidestep' : wide < 60 && !slow ? 'cut' : wide < 120 ? 'fend' : 'spin';
  // A hand goes out to the tackler. Everything else goes away from them.
  emit(state, { type: 'evade', player: c.id, how, side: (how === 'fend') === right ? 'R' : 'L' });
  const aside = how === 'fend' ? 0 : tackles[how], keeps = how === 'fend' ? tackles.keepsFend : how === 'spin' ? tackles.keepsSpin : tackles.keepsStep, way = Math.atan2(c.vx, -c.vz), out = right ? -1 : 1;
  c.dodge = tackles.dodgeTime; c.dodgeX = Math.cos(way) * out * aside / c.dodge; c.dodgeZ = Math.sin(way) * out * aside / c.dodge; c.keeps = keeps ** (1 / (60 * c.dodge));
}

/** Puts a tackler where the move has them, coming from where they were. */
function place(c: PlayerState, p: PlayerState, hit: HitId, from: readonly [number, number, number], time: number): void {
  const h = HITS[hit], w = smooth(time / timing.align), x = from[0] + (h.x - from[0]) * w, z = from[1] + (h.z - from[1]) * w, s = Math.sin(c.facing), k = Math.cos(c.facing);
  // From far off they are pulled in no faster than somebody can lunge, and are there a step or two later.
  const dx = c.x + x * k - z * s - p.x, dz = c.z + x * s + z * k - p.z, far = hypot(dx, dz), share = far > tackles.lunge * STEP ? tackles.lunge * STEP / far : 1;
  p.x += dx * share; p.z += dz * share; p.vx = c.vx; p.vz = c.vz;
  p.facing = wrapAngle(c.facing + from[2] + wrapAngle(h.turn - from[2]) * w);
}

/** Seconds that somebody needs to get up after going down like that. */
function riseOf(hit: HitId, tackler: boolean): number {
  const { side } = HITS[hit];
  return side === 'left' || side === 'right' ? timing.getUpSide : side === 'front' && !tackler ? timing.getUpBack : timing.getUpFront;
}
function ground(state: MatchState, p: PlayerState, hit: HitId, tackler: boolean): void {
  p.mode = 'down'; p.act = null; p.slide = SLIDE; p.rise = riseOf(hit, tackler); p.busy = SLIDE + tackles.lies + p.rise;
  emit(state, { type: 'grounded', player: p.id, x: p.x + p.vx * SLIDE / 2, z: p.z + p.vz * SLIDE / 2 });
}

/** Everybody in a tackle goes down. */
function fall(state: MatchState, { carrier, tackler, second, hit, secondHit }: Hold): void {
  ground(state, state.players[carrier], hit, false); ground(state, state.players[tackler], hit, true); if (second >= 0) ground(state, state.players[second], secondHit!, true);
}

/** One step of a tackle, or a look at whether anybody who defends has got close enough for one. */
export function stepTackle(state: MatchState, dt: number): void {
  const { players, ball, hold } = state, second = hold ? hold.second : -1;
  if (state.phase === 'open' && ball.holder >= 0 || state.hold && state.hold.second < 0) for (const p of players) if (p.team !== state.attacking && p.mode === 'free' && faces(p, players[ball.holder])) attemptTackle(state, p, false);
  // Whoever has only just got hold of somebody has already run in this step.
  if (!hold || state.hold !== hold) return;
  const c = players[hold.carrier], p = players[hold.tackler], q = hold.second < 0 ? null : players[hold.second];
  if (hold.time < timing.fallAfter) {
    hold.time += dt;
    const pace = paceAfterHit(hold.speed, hold.time), step = paceAfterHit(hold.speed, hold.time - dt / 2) * dt;
    c.x += hold.wayX * step; c.z += hold.wayZ * step; c.vx = hold.wayX * pace; c.vz = hold.wayZ * pace;
    place(c, p, hold.hit, hold.from, hold.time); if (q && second >= 0) place(c, q, hold.secondHit!, hold.secondFrom, hold.time - hold.joined);
    if (hold.time >= timing.fallAfter - dt / 2) { hold.time = timing.fallAfter; fall(state, hold); }
  } else hold.time += dt;
  if (state.phase === 'tackle') {
    if (ball.holder !== c.id) enter(state, 'open');
    else if (hold.time >= skillOf(state, 1).offloadWindow && !state.pass) enterRuck(state, hold);
  }
  if (state.phase !== 'tackle' && hold.time >= timing.fallAfter) state.hold = null;
}
/** Nobody tackles somebody behind their back without meaning to. */
const faces = (p: PlayerState, c: PlayerState | undefined): boolean => c !== undefined && Math.abs(c.x - p.x) < tackles.reach && Math.abs(c.z - p.z) < tackles.reach && Math.abs(wrapAngle(towards(p, c) - p.facing)) < 110 * DEG;
