/** The side with the ball: where the carrier runs, when they pass or kick, and the line that supports them. */
import { drops, minds, running, shapes } from '../../config/play';
import { PITCH } from '../../config/rules';
import type { Skill } from '../../config/skill';
import { clamp, hypot, wrapAngle } from '../../core/math';
import { roll, type Stream } from '../../core/rng';
import { timeTo } from '../chase';
import { dir, holderOf, lawsOf, shirt } from '../flow';
import { canRun } from '../movement';
import { flightTime, pass, receiverOn } from '../passing';
import type { MatchState, PlayerState, Side } from '../types';
import { dropAway, endIt, kickAway, wantsDrop } from './kicker';

const DEG = Math.PI / 180, WAYS = [0, -22, 22, -45, 45, -66, 66].map(a => a * DEG), LINE = PITCH.halfWidth - 1.2, DEAD = PITCH.halfLength + PITCH.inGoal - 1;
/** The best way ahead from somewhere: heading, metres gained until somebody is there, and in how many seconds that is. */
const best = { way: 0, gain: 0, time: 0 };

/** Looks at a few ways ahead. Whoever starts later loses that time. */
function outlook(state: MatchState, p: PlayerState, x: number, z: number, wait: number): typeof best {
  const d = dir(p.team), pace = canRun(p, running.carrying), quick = hypot(p.vx, p.vz) > 3, now = Math.atan2(p.vx, p.vz * d); best.gain = -Infinity;
  for (const way of WAYS) {
    const vx = Math.sin(way) * pace, vz = Math.cos(way) * d * pace, turn = quick ? Math.abs(wrapAngle(way - now)) : 0; let time = minds.looks as number;
    for (const q of state.players) {
      if (q.team === p.team || q.mode !== 'free' && q.mode !== 'busy' || !q.onside) continue;
      time = Math.min(time, Math.max(0, timeTo(q, x, z, vx, vz) - wait - 0.15 - turn * minds.turnTime));
    }
    const side = vx === 0 ? Infinity : (LINE - Math.sign(vx) * x) / Math.abs(vx), toLine = (PITCH.halfLength - z * d) / (Math.cos(way) * pace);
    let gain = Math.min(time, Math.max(0, side)) * pace * Math.cos(way) - (side < time ? 3 : 0);
    if (toLine < Math.min(time, side)) gain = toLine * pace * Math.cos(way) + 25;
    gain -= turn * minds.turnCost;
    if (gain > best.gain + 0.4) { best.gain = gain; best.way = way; best.time = time; }
  }
  return best;
}

/** Whether a defender stands where a pass would go. */
function blocked(state: MatchState, p: PlayerState, q: PlayerState): boolean {
  const dx = q.x - p.x, dz = q.z - p.z, far = hypot(dx, dz);
  for (const o of state.players) {
    if (o.team === p.team || o.mode !== 'free') continue;
    const u = ((o.x - p.x) * dx + (o.z - p.z) * dz) / (far * far);
    if (u > 0.1 && u < 0.95 && hypot(p.x + dx * u - o.x, p.z + dz * u - o.z) < 1.1) return true;
  }
  return false;
}

/** Metres that a pass to that side would gain against this one keeping it, or −Infinity if there is no such pass. */
function worth(state: MatchState, p: PlayerState, side: Side): number {
  const to = receiverOn(state, side);
  if (to < 0) return -Infinity;
  const q = state.players[to], wait = 0.12 + flightTime(hypot(q.x - p.x, q.z - p.z));
  if (blocked(state, p, q)) return -Infinity;
  const { gain } = outlook(state, q, q.x + q.vx * wait, q.z + q.vz * wait, wait), back = (p.z - q.z) * dir(p.team);
  return gain - Math.max(0, back) - minds.risk;
}

/** What the carrier does next. */
export function carry(state: MatchState, p: PlayerState, skill: Skill, rng: Stream): void {
  const d = dir(p.team), { way, gain, time } = outlook(state, p, p.x, p.z, 0), pace = canRun(p);
  Object.assign(p.go, { x: p.x, z: p.z, vx: Math.sin(way) * pace, vz: Math.cos(way) * d * pace, pace: 1, chase: false });
  if (state.pass || state.kick) return;
  if (endIt(state, p) || dropAway(state, p, time, skill, rng)) return;
  if (state.heldFor < skill.firstPass) { p.thinks = Math.min(p.thinks, skill.firstPass - state.heldFor + 0.001); return; }
  const left = worth(state, p, 'L'), right = worth(state, p, 'R'), other = Math.max(left, right), need = time < minds.caughtIn ? minds.gain : minds.gainAlways;
  if (other > gain + need) { pass(state, left > right ? 'L' : 'R', false); return; }
  kickAway(state, p, time, rng);
}

/** Gives it on in the tackle, if there is somebody. */
export function offload(state: MatchState, p: PlayerState, rng: Stream): void {
  if (roll(rng) >= minds.offloads) return;
  const left = worth(state, p, 'L'), right = worth(state, p, 'R');
  if (Math.max(left, right) > -Infinity && pass(state, left > right ? 'L' : 'R', true)) state.hold!.offloaded = true;
}

/** Whether somebody runs in the line: not with the ball, nor in or around a ruck. */
function inLine(state: MatchState, q: PlayerState): boolean {
  const { ruck, ball, pass: thrown } = state;
  return q.mode !== 'down' && q.mode !== 'bound' && q.mode !== 'held' && q.id !== ball.holder && q.id !== thrown?.to && !(ruck && (ruck.digger === q.id || ruck.who.includes(q.id)));
}

const forward = (p: PlayerState): boolean => p.shirt <= 8;
/**
 * In Fifteens, how far to the right of the ball somebody runs, negative to the left. Where there is more room the line goes: the
 * fly-half, a pod of forwards close together, then the backs. On the other side it is a pod first, unless two backs are there.
 */
function placeAside(state: MatchState, p: PlayerState, x: number): number {
  let forwards = 0, backs = 0, forwardsLeft = 0, backsLeft = 0; const open = x > 0 ? -1 : 1, fly = shirt(state, p.team, 10), flies = inLine(state, fly);
  if (p === fly && flies) return open * shapes.first;
  for (const q of state.players) if (q.team === p.team && q !== fly && q.shirt !== 9 && inLine(state, q)) { const before = Number(q.x < p.x || q.x === p.x && q.id < p.id); if (forward(q)) { forwards++; forwardsLeft += before; } else { backs++; backsLeft += before; } }
  // Backs go where there is room, forwards half and half.
  const share = (LINE + x) / (2 * LINE), someLeft = clamp(Math.round(backs * share), Math.min(1, backs), Math.max(0, backs - 1)), halfLeft = Math.round(forwards * (0.35 + 0.3 * share));
  const mine = forward(p), n = mine ? forwardsLeft : backsLeft, split = mine ? halfLeft : someLeft, side = n < split ? -1 : 1;
  const taken = Number(flies && side === open), inside = (side < 0 ? split - n - 1 : n - split) + (mine ? 0 : taken), pod = side < 0 ? halfLeft : forwards - halfLeft, wide = (side < 0 ? someLeft : backs - someLeft) + taken, first = wide > 1 ? 1 : 0;
  const podFrom = first ? shapes.first + shapes.podApart * 1.6 : shapes.first, podTo = podFrom + shapes.podApart * Math.max(0, pod - 1);
  const place = (k: number): number => first && k === 0 ? shapes.first : (pod ? podTo : podFrom - shapes.backsApart) + shapes.backsApart * (k + 1 - first);
  // Everybody comes closer together if the touchline is near.
  const room = LINE - 1 - side * x, most = wide > 0 ? place(wide - 1) : podTo, k = Math.min(1, room / most);
  return side * k * (mine ? podFrom + shapes.podApart * inside : place(inside));
}

/** Runs in a line that is flat near the ball and deeper further out, on both sides of it as far as there is room. */
export function support(state: MatchState, p: PlayerState): void {
  const { ball, players, pass: thrown, ruck, landing } = state, d = dir(p.team), c = thrown ? players[thrown.to] : holderOf(state);
  const drop = wantsDrop(state, p.team);
  // Whoever is to kick for goal stands still for it.
  if (p.id === thrown?.to && drop && p.shirt === 10) { Object.assign(p.go, { x: p.x, z: p.z, vx: 0, vz: 0, pace: 1, chase: false }); return; }
  if (p.id === thrown?.to) { Object.assign(p.go, { x: p.x, z: p.z, vx: p.vx, vz: Math.abs(p.vz) > 2 ? p.vz : d * 5, pace: 1, chase: false }); return; }
  const x = ruck ? ruck.x : c ? c.x : landing ? landing.x : ball.x, z = ruck ? ruck.z : c ? c.z : landing ? landing.z : ball.z;
  const still = ruck || !c, slope = still ? minds.deeperRuck : minds.deeper, near = still ? minds.behindRuck : minds.behind;
  if (lawsOf(state).full) {
    // The scrum-half is always near the ball.
    const nine = p.shirt === 9, ten = p.shirt === 10, plain = nine ? 0 : placeAside(state, p, x), pocket = drop && still, aside = !pocket || nine ? plain : Math.sign(plain) * (ten ? drops.pocketAside : Math.abs(plain) + drops.wider), back = pocket && ten ? drops.pocketBack : nine ? shapes.nine : near + shapes.deeper * Math.abs(aside), toZ = clamp(z - d * back, -DEAD, DEAD);
    Object.assign(p.go, { x: clamp(x + aside, -LINE, LINE), z: toZ, vx: 0, vz: c && !ruck && Math.abs(toZ) < DEAD ? c.vz * 0.95 : 0, pace: ruck ? 0.75 : 1, chase: false }); return;
  }
  // How many run further left and further right than this one.
  let left = 0, all = 0;
  for (const q of players) if (q.team === p.team && inLine(state, q)) { all++; if (q.x < p.x || q.x === p.x && q.id < p.id) left++; }
  // Places to the left of the ball: half of them, or as many as fit in.
  const room = (side: number) => Math.max(0, Math.floor((LINE - 1 + side * x) / minds.apart)), fits = room(1), fitsRight = room(-1);
  let lefts = clamp(Math.round(all / 2), all - fitsRight, fits); lefts = clamp(lefts, 0, all);
  const n = left < lefts ? left - lefts : left - lefts + 1, aside = n * minds.apart, wide = Math.abs(aside);
  const back = near + slope * wide, toZ = clamp(z - d * back, -DEAD, DEAD), vz = c && !ruck && Math.abs(toZ) < DEAD ? c.vz * 0.95 : 0;
  Object.assign(p.go, { x: clamp(x + aside, -LINE, LINE), z: toZ, vx: 0, vz, pace: ruck ? 0.75 : 1, chase: false });
}
