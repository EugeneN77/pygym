/** Running with weight: nobody is at top speed at once, stops dead or turns on the spot. */
import { running } from '../config/play';
import { PITCH } from '../config/rules';
import { clamp, hypot, smooth, wrapAngle } from '../core/math';
import { emit, STEP } from './flow';
import type { MatchState, PlayerState } from './types';

const CUT = running.cutAngle * Math.PI / 180;

/** m/s for a Pace rating. */
export const topSpeed = (pace: number, factor = 1): number => running.fastest * (running.slow + running.byPace * pace) * factor;

/**
 * Changes a player's velocity and facing for one step towards the velocity they wish for, m/s. `face` is a heading they want to
 * look along when they are slow, or null for the way they go.
 */
export function steer(p: PlayerState, wishX: number, wishZ: number, face: number | null, dt: number): void {
  const wish = hypot(wishX, wishZ), speed = hypot(p.vx, p.vz);
  if (speed < 0.5) {
    // From standing, anybody can set off any way.
    const dx = wishX - p.vx, dz = wishZ - p.vz, off = hypot(dx, dz), most = (wish > speed ? running.speedUp : running.brake) * dt, k = off > most ? most / off : 1;
    p.vx += dx * k; p.vz += dz * k;
  } else {
    const way = Math.atan2(p.vx, -p.vz), turn = wish > 0.05 ? wrapAngle(Math.atan2(wishX, -wishZ) - way) : 0, wide = Math.abs(turn);
    if (p.plant <= 0 && wide > CUT && speed > running.cutSpeed) p.plant = running.cutTime;
    const planted = p.plant > 0, turned = Math.min(wide, running.grip * (planted ? running.cutGrip : 1) / speed * dt) * Math.sign(turn);
    // A foot that pushes sideways cannot push ahead, and whoever wants to go back has to brake first.
    const ahead = 1 - smooth((wide - 0.6) / 1.2), want = wish * ahead, top = topSpeed(p.pace, p.swift);
    let now = speed;
    if (planted) now = Math.max(0, now - speed * (running.cutCost + running.cutCostMore * clamp((wide - CUT) / (Math.PI - CUT), 0, 1)) / running.cutTime * dt);
    else if (want > now) now = Math.min(want, now + running.speedUp * Math.max(0, 1 - (now / top) ** 2) * (1 - Math.min(1, wide / 1.2)) * dt);
    if (want < now) now = Math.max(want, now - running.brake * dt);
    p.vx = Math.sin(way + turned) * now; p.vz = -Math.cos(way + turned) * now;
  }
  if (p.plant > 0) p.plant = Math.max(0, p.plant - dt);
  const pace = hypot(p.vx, p.vz), aim = face !== null && pace < running.shuffle ? face : pace > 0.3 ? Math.atan2(p.vx, -p.vz) : p.facing;
  p.facing = wrapAngle(p.facing + clamp(wrapAngle(aim - p.facing), -running.turning * dt, running.turning * dt));
}

/** How fast somebody can go now, m/s, given how spent they are. */
export const canRun = (p: PlayerState, factor = 1): number => topSpeed(p.pace, p.swift * factor) * (1 - running.tiredCost * p.tired);

/** Runs to a place, slowing down in time, and turns to a heading there. Returns how far away it is. */
export function runTo(p: PlayerState, x: number, z: number, facing: number | null): number {
  const dx = x - p.x, dz = z - p.z, far = hypot(dx, dz), pace = Math.min(canRun(p), 0.25 + Math.sqrt(2 * 0.8 * running.brake * far));
  p.wishX = dx / (far || 1) * pace; p.wishZ = dz / (far || 1) * pace; p.look = facing;
  return far;
}

/** Puts somebody in a place, on their feet and with nothing to do. */
export function stand(p: PlayerState, x: number, z: number, facing: number): void {
  Object.assign(p, { x, z, facing, vx: 0, vz: 0, wishX: 0, wishZ: 0, look: null, mode: 'free', onside: true, act: null, busy: 0, lock: 0, plant: 0, slide: 0, rise: 0, dodge: 0 });
}
/** Somebody on the ground slides to a halt, lies there and gets up again. Whoever still has the ball in a ruck stays down. */
function lie(state: MatchState, p: PlayerState): void {
  if (p.slide > 0) {
    // Slower by the same amount in every step.
    const left = Math.max(0, p.slide - STEP), k = left / p.slide;
    p.x += p.vx * (1 + k) / 2 * STEP; p.z += p.vz * (1 + k) / 2 * STEP; p.vx *= k; p.vz *= k; p.slide = left;
  }
  if (state.ball.holder === p.id && p.busy <= p.rise + STEP) return;
  const before = p.busy; p.busy = Math.max(0, p.busy - STEP);
  if (before > p.rise && p.busy <= p.rise) { p.busy = p.rise; emit(state, { type: 'getUp', player: p.id, in: p.rise }); }
  if (p.busy <= STEP / 2) { p.busy = p.rise = 0; p.mode = 'free'; }
}

/** Somebody who runs off the pitch comes to a halt before the boards. */
function stay(p: PlayerState): void {
  const side = Math.sign(p.x), end = Math.sign(p.z), mostX = Math.sqrt(2 * running.stops * Math.max(0, PITCH.halfWidth + running.boards - p.x * side)), mostZ = Math.sqrt(2 * running.stops * Math.max(0, PITCH.halfLength + PITCH.inGoal + running.boards - p.z * end));
  if (p.vx * side > mostX) p.vx = mostX * side; if (p.wishX * side > mostX) p.wishX = mostX * side;
  if (p.vz * end > mostZ) p.vz = mostZ * end; if (p.wishZ * end > mostZ) p.wishZ = mostZ * end;
}

/** Moves everybody who is on their own feet by one step, and lets time pass for all. */
export function move(state: MatchState): void {
  for (const p of state.players) {
    if (p.lock > 0) p.lock = Math.max(0, p.lock - STEP);
    if (p.mode === 'busy' && (p.busy -= STEP) <= 0) { p.busy = 0; p.act = null; p.mode = 'free'; }
    const pace = hypot(p.vx, p.vz) / topSpeed(p.pace);
    p.tired = clamp(p.tired + (pace > 0.45 ? pace * pace * pace / running.tires : -(1 - pace) / running.rests) * STEP, 0, 1);
    if (p.mode === 'down') { lie(state, p); continue; }
    // A kicker runs as the kick has it.
    if (p.mode !== 'free' && p.mode !== 'busy' || p.act === 'kick') continue;
    // Somebody who throws themselves at a carrier cannot run on.
    if (p.act === 'tackle') p.wishX = p.wishZ = 0;
    if (p.id === state.ball.holder) { const want = hypot(p.wishX, p.wishZ), most = canRun(p, running.carrying), k = want > most ? most / want : 1; p.wishX *= k; p.wishZ *= k; }
    const before = p.plant; stay(p);
    const turn = Math.atan2(p.wishX, -p.wishZ) - Math.atan2(p.vx, -p.vz);
    steer(p, p.wishX, p.wishZ, p.look, STEP);
    if (p.plant > before) emit(state, { type: 'evade', player: p.id, how: 'cut', side: Math.sin(turn) > 0 ? 'R' : 'L' });
    p.x += p.vx * STEP; p.z += p.vz * STEP;
    if (p.dodge > 0) {
      const share = Math.min(1, p.dodge / STEP); p.dodge = Math.max(0, p.dodge - STEP);
      p.x += p.dodgeX * share * STEP; p.z += p.dodgeZ * share * STEP; p.vx *= p.keeps; p.vz *= p.keeps;
    }
  }
}

const EDGE = { x: PITCH.halfWidth + running.boards + 0.2, z: PITCH.halfLength + PITCH.inGoal + running.boards + 0.2 };
/** Somebody who is getting up can move over while they do, though not fast, m/s. */
const rises = (p: PlayerState): boolean => p.mode === 'down' && p.busy > 0 && p.busy <= p.rise, MOVES_OVER = 1.2;
const steps = (p: PlayerState): boolean => p.mode === 'free' || p.mode === 'busy' || rises(p);
/** Nobody runs through anybody, nor through the boards: bodies push each other aside, and whoever lies on the ground stays where they are. */
export function separate(players: PlayerState[], dt: number): void {
  for (let i = 0; i < players.length; i++) {
    const a = players[i], movesA = steps(a);
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j], movesB = steps(b);
      // Somebody who has just been beaten is no longer in the way.
      if (!movesA && !movesB || a.act === 'through' || b.act === 'through' || a.act === 'over' && b.mode === 'down' || b.act === 'over' && a.mode === 'down' || a.dodge > 0 && b.act === 'tackle' || b.dodge > 0 && a.act === 'tackle') continue;
      const dx = b.x - a.x, dz = b.z - a.z, lies = a.mode === 'down' && !rises(a) || b.mode === 'down' && !rises(b), most = (rises(a) || rises(b) ? MOVES_OVER : 2.5) * dt, room = lies ? running.roomDown : running.room, d2 = dx * dx + dz * dz;
      if (d2 >= room * room) continue;
      const far = Math.sqrt(d2), nx = far > 1e-6 ? dx / far : 1, nz = far > 1e-6 ? dz / far : 0, closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      const push = Math.min(room - far, most) / (movesA && movesB ? 2 : 1), stop = closing < 0 ? closing / (movesA && movesB ? 2 : 1) : 0;
      if (movesA) { a.x -= nx * push; a.z -= nz * push; if (!rises(a)) { a.vx += nx * stop; a.vz += nz * stop; } }
      if (movesB) { b.x += nx * push; b.z += nz * push; if (!rises(b)) { b.vx -= nx * stop; b.vz -= nz * stop; } }
    }
  }
  for (const p of players) {
    // Nor is anybody shoved to more than they can run.
    const speed = hypot(p.vx, p.vz), most = running.fastest * 1.05; if (speed > most) { p.vx *= most / speed; p.vz *= most / speed; }
    p.x = clamp(p.x, -EDGE.x, EDGE.x); p.z = clamp(p.z, -EDGE.z, EDGE.z);
  }
}
