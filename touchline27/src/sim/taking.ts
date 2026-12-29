/** Taking a free ball: under a high kick, and off the turf. Hands start on their way before the ball is there. */
import { handling } from '../config/play';
import { timing } from '../config/timing';
import { hypot } from '../core/math';
import { gather, stepBall } from './ball';
import { emit, inOwnGoal, STEP } from './flow';
import { catchReach } from './kicking';
import { drops } from './knockOn';
import { stoppage } from './restarts';
import type { BallState, MatchState, PlayerState, Take } from './types';

/** Room between two players who both go up for a ball. */
const CROWDED = 2.2;
/** Nobody bends down for a ball this high. */
const LOW = 0.7;

/** The onside player who is nearest to where the ball will be, of those who get there in time. */
function nearest(state: MatchState, x: number, z: number, seconds: number, reachOf: (state: MatchState, p: PlayerState) => number): PlayerState | null {
  let best: PlayerState | null = null, least = Infinity;
  for (const p of state.players) {
    if (p.mode !== 'free' || !p.onside) continue;
    const far = hypot(p.x + p.vx * seconds - x, p.z + p.vz * seconds - z);
    if (far <= reachOf(state, p) && far < least) { best = p; least = far; }
  }
  return best;
}
const reach = (): number => handling.reach;
function crowded(state: MatchState, p: PlayerState): boolean {
  for (const q of state.players) if (q.team !== p.team && q.mode === 'free' && hypot(p.x - q.x, p.z - q.z) < CROWDED) return true;
  return false;
}

function begin(state: MatchState, p: PlayerState, how: Take['how'], x: number, z: number, seconds: number): void {
  state.take = { player: p.id, how, in: seconds, x, z };
  p.mode = 'busy'; p.act = how === 'pickUp' || how === 'dive' ? 'gather' : 'catch'; p.busy = seconds + 0.1;
  emit(state, how === 'pickUp' || how === 'dive' ? { type: 'gather', player: p.id, how, in: seconds } : { type: 'catch', player: p.id, how, in: seconds });
}

const ghost: BallState = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, holder: -1, state: 'loose', last: -1, bounces: 0, odd: { at: 0 } };
/** That ball in so many seconds if nobody touches it. It is the same object every time. */
export function ahead(ball: BallState, seconds: number): BallState {
  const { odd } = ghost; Object.assign(ghost, ball); ghost.odd = odd; odd.at = ball.odd.at;
  for (let t = STEP / 2; t < seconds; t += STEP) stepBall(ghost, STEP);
  return ghost;
}
/** Whether anybody could be there soon, so that it is worth looking ahead. */
function near(state: MatchState): boolean {
  const { ball } = state;
  for (const p of state.players) if (p.mode === 'free' && p.onside && Math.abs(p.x - ball.x) < 8 && Math.abs(p.z - ball.z) < 8) return true;
  return false;
}

/** One step for a ball that nobody has. */
export function stepTake(state: MatchState): void {
  const { ball, take, kick } = state;
  // The ball falls until the whistle, and a kick to touch is out of reach unless it comes down in the field.
  if (state.dropped || kick?.out && ball.bounces === 0) return;
  if (ball.holder >= 0 || ball.state !== 'kick' && ball.state !== 'loose' || state.phase !== 'open') { if (take && ball.holder < 0) drop(state, take); state.take = null; return; }
  if (take) { reachOut(state, take); return; }
  if (ball.state === 'kick' && ball.bounces === 0) {
    // From chest height down to the shins, whoever stands where it comes by has it.
    const seconds = timing.catch, y = ball.y + ball.vy * seconds - handling.gravity / 2 * seconds * seconds;
    if (ball.vy > 0 || y > handling.catches || y < handling.catchesLow) return;
    const x = ball.x + ball.vx * seconds, z = ball.z + ball.vz * seconds, p = nearest(state, x, z, seconds, catchReach);
    if (p) begin(state, p, hypot(p.x + p.vx * seconds - x, p.z + p.vz * seconds - z) > handling.reach || y < LOW ? 'low' : crowded(state, p) ? 'jump' : 'chest', x, z, seconds);
    return;
  }
  if (!near(state)) return;
  const { x, y, z } = ahead(ball, timing.pickUp);
  if (y > handling.high) return;
  const p = nearest(state, x, z, timing.pickUp, reach);
  // Whoever dives on the ball stays down, so that has to be the end of play.
  if (p) begin(state, p, y > LOW ? 'chest' : theirs(state, p) && inOwnGoal(p.team, z) ? 'dive' : 'pickUp', x, z, timing.pickUp);
}

/** Whether the other side kicked it. */
const theirs = ({ kick, players }: MatchState, p: PlayerState): boolean => kick !== null && players[kick.by].team !== p.team;
/** The feet bring the hands to where the ball will be. */
function reachOut(state: MatchState, take: Take): void {
  const p = state.players[take.player], { ball } = state;
  if (p.mode !== 'busy') { state.take = null; return; }
  const dx = take.x - (p.x + p.vx * take.in), dz = take.z - (p.z + p.vz * take.in), off = hypot(dx, dz), most = handling.shifts * STEP, k = take.in > STEP ? Math.min(1, STEP / take.in, off > 0 ? most / off : 1) : 0;
  p.x += dx * k; p.z += dz * k; take.in -= STEP;
  if (take.in > STEP / 2) return;
  drop(state, take);
  if (hypot(ball.x - p.x, ball.z - p.z) > handling.reach + 0.35) return;
  const dead = theirs(state, p) && (take.how === 'dive' || take.how !== 'pickUp' && inOwnGoal(p.team, p.z));
  if (take.how !== 'pickUp' && take.how !== 'dive' && drops(state, p)) return;
  gather(state, p);
  // The defence makes an attacking kick dead at once.
  if (dead) stoppage(state, 'groundedInGoal');
}
function drop(state: MatchState, { player }: Take): void { const p = state.players[player]; state.take = null; if (p.mode === 'busy' && (p.act === 'gather' || p.act === 'catch')) { p.mode = 'free'; p.act = null; p.busy = 0; } }
