/** The side without the ball: a line that moves up, somebody behind it, and those who go for the carrier or a free ball. */
import { minds, passes, shapes, tackles } from '../../config/play';
import { PITCH } from '../../config/rules';
import { clamp, hypot } from '../../core/math';
import { roll, type Stream } from '../../core/rng';
import { markBall, timeTo } from '../chase';
import { dir, holderOf, lawsOf, other, shirt } from '../flow';
import { tryIntercept } from '../passing';
import { attemptTackle } from '../tackling';
import type { MatchState, PlayerState, Team } from '../types';

const LINE = PITCH.halfWidth - 2;
const ready = (state: MatchState, q: PlayerState): boolean => (q.mode === 'free' || q.mode === 'busy') && q.onside && !(state.ruck && state.ruck.who.includes(q.id));

/** How many team-mates can be at the ball sooner, and how soon this one can. Somebody who stays back does not count. */
const race = { sooner: 0, time: 0 };
function raceOf(state: MatchState, p: PlayerState, back: number): typeof race {
  const { x, z, vx, vz } = markBall(state); race.sooner = 0; race.time = timeTo(p, x, z, vx, vz);
  for (const q of state.players) if (q !== p && q.id !== back && q.team === p.team && ready(state, q)) { const t = timeTo(q, x, z, vx, vz); if (t < race.time || t === race.time && q.id < p.id) race.sooner++; }
  return race;
}
function goAfter(state: MatchState, p: PlayerState): void { const { x, z, vx, vz } = markBall(state); Object.assign(p.go, { x, z, vx, vz, pace: 1, chase: true }); if (hypot(x - p.x, z - p.z) < minds.near) p.thinks *= minds.alert; }

/** Goes for a ball in the air or on the turf, if that is this one's job. */
export function goForBall(state: MatchState, p: PlayerState): boolean {
  const { kick } = state;
  if (!p.onside) {
    // Back behind the kicker, out of everybody's way.
    const d = dir(p.team); Object.assign(p.go, { x: p.x, z: (kick ? kick.fromZ : p.z) - d * 2, vx: 0, vz: 0, pace: 0.6, chase: false }); return true;
  }
  // The user may be on their way to it or not, so nobody relies on them.
  const theirs = kick !== null && state.players[kick.by].team !== p.team, { sooner } = raceOf(state, p, p.team === 0 && !state.setup.autoplay ? state.selected : -1);
  if (sooner >= (theirs && state.landing ? 1 : 2)) return false;
  goAfter(state, p); return true;
}

/** The last defender: shirt 15, or whoever is nearest to their own line. */
function sweeper(state: MatchState, team: PlayerState['team']): number {
  const full = shirt(state, team, 15), d = dir(team);
  if (ready(state, full)) return full.id;
  let deepest = -1, least = Infinity;
  for (const q of state.players) if (q.team === team && ready(state, q) && q.z * d < least) { deepest = q.id; least = q.z * d; }
  return deepest;
}

const back: number[] = [];
/** Who stays back for a kick, the last one first: the sweeper, and in Fifteens the wing further from the ball, unless their own line is near. */
export function backThree(state: MatchState, team: Team): readonly number[] {
  back.length = 0; back.push(sweeper(state, team)); if (!lawsOf(state).full) return back;
  const { x, z } = markBall(state), away = x > 0 ? -1 : 1, d = dir(team), left = shirt(state, team, 11), right = shirt(state, team, 14);
  // Whoever is on that side, or on their way back already.
  const wing = (left.x - right.x) * away + (right.z - left.z) * d > 0 ? left : right;
  if (PITCH.halfLength + z * d > shapes.wingDrops && wing.id !== back[0] && ready(state, wing)) back.push(wing.id);
  return back;
}

/** Steps into a pass that comes by. */
function stepIn(state: MatchState, p: PlayerState, rng: Stream): boolean {
  const { pass, ball } = state;
  if (!pass || pass.wait > 0 || p.lock > 0) return false;
  const u = clamp(((p.x - ball.x) * (pass.toX - ball.x) + (p.z - ball.z) * (pass.toZ - ball.z)) / ((pass.toX - ball.x) ** 2 + (pass.toZ - ball.z) ** 2 || 1), 0, passes.openTo);
  if (u <= 0.05 || hypot(ball.x + (pass.toX - ball.x) * u - p.x, ball.z + (pass.toZ - ball.z) * u - p.z) > 1.8 || roll(rng) >= minds.stepsIn) return false;
  tryIntercept(state, p); return true;
}

/** Throws themselves at a carrier who is just out of reach and is not coming closer by themselves. */
function dive(state: MatchState, p: PlayerState, c: PlayerState): boolean {
  const dx = c.x - p.x, dz = c.z - p.z, gap = hypot(dx, dz);
  if (state.phase !== 'open' || gap > tackles.reach + tackles.reachMore - 0.05 || p.lock > 0 || ((p.vx - c.vx) * dx + (p.vz - c.vz) * dz) / (gap || 1) > 2) return false;
  attemptTackle(state, p, true); return true;
}

/** What somebody does while the others have the ball. */
export function defend(state: MatchState, p: PlayerState, rng: Stream): void {
  const { players, ruck } = state, d = dir(other(p.team)), c = holderOf(state);
  if (stepIn(state, p, rng) || c && dive(state, p, c)) return;
  const { x, z, vz } = markBall(state), full = lawsOf(state).full, [last, wing = -1] = backThree(state, p.team), past = (z - p.z) * d > 0.5;
  if (!ruck) {
    const { sooner, time } = raceOf(state, p, last); let between = 0;
    for (const q of players) if (q.team === p.team && q.id !== last && ready(state, q) && (q.z - z) * d > 0.5 && Math.abs(q.x - x) < 12) between++;
    const first = sooner === 0, second = sooner === 1 && time < minds.second;
    // The sweeper waits for as long as there is a line in front.
    if (p.id !== last ? first || second || past && c !== null : between === 0 && time < minds.sweeperGoes || first && time < 0.7) { goAfter(state, p); return; }
  }
  if (p.id === last) { Object.assign(p.go, { x: clamp(x * 0.85, -LINE, LINE), z: clamp(z + d * (full ? shapes.sweeps : minds.sweeps), -PITCH.halfLength + 1, PITCH.halfLength - 1), vx: 0, vz: ruck ? 0 : vz, pace: 1, chase: false }); return; }
  if (p.id === wing) { Object.assign(p.go, { x: clamp(-Math.sign(x || 1) * shapes.wingAside, -LINE, LINE), z: clamp(z + d * shapes.wingBack, -PITCH.halfLength + 1, PITCH.halfLength - 1), vx: 0, vz: ruck ? 0 : vz, pace: 1, chase: false }); return; }
  let left = 0, all = 0, depth = 0;
  for (const q of players) if (q.team === p.team && q.id !== last && q.id !== wing && ready(state, q)) { all++; depth += q.z * d; if (q.x < p.x || q.x === p.x && q.id < p.id) left++; }
  const apart = Math.min(minds.lineApart, 2 * LINE / Math.max(1, all - 1)), half = apart * (all - 1) / 2, middle = clamp(x, half - LINE, LINE - half), goal = PITCH.halfLength - 0.5;
  const line = clamp((z + d * (full ? ruck ? shapes.lineGapRuck : shapes.lineGap : ruck ? minds.lineGapRuck : minds.lineGap)) * d, -goal, goal) * d, late = (p.z - line) * d < -1;
  // Those behind the others hurry, those ahead of them wait. In a short match they give the user more time.
  Object.assign(p.go, { x: middle + (left - (all - 1) / 2) * apart, z: line, vx: 0, vz: ruck ? 0 : clamp(vz, -2, 2) * 0.5, pace: (ruck || late ? 0.95 : clamp((full ? shapes.lineUp : minds.lineUp) + minds.together * (p.z * d - depth / Math.max(1, all)), 0.35, 1)) * (full && state.setup.minutes <= shapes.shortMatch ? shapes.shortPace : 1), chase: false });
}
