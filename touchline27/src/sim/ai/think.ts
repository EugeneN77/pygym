/** Everybody whom the user does not control: when they make up their mind, and how they carry it out until the next time. */
import { minds } from '../../config/play';
import type { Skill } from '../../config/skill';
import { hypot } from '../../core/math';
import { roll, type Stream } from '../../core/rng';
import { chase } from '../chase';
import { NEVER, STEP } from '../flow';
import { canRun, runTo } from '../movement';
import { commit } from '../ruck';
import type { MatchState, PlayerState, Team } from '../types';
import { carry, offload, support } from './attack';
import { defend, goForBall } from './defence';

/** Whether the side has the ball or is sure to get it next. */
function hasBall(state: MatchState, team: Team): boolean {
  const { ruck } = state;
  return ruck ? (ruck.winner ?? ruck.team) === team : state.attacking === team;
}

/** Follows what they made up their mind to. The place moves on as it did when they last looked. */
function follow(p: PlayerState): void {
  const { go } = p;
  go.x += go.vx * STEP; go.z += go.vz * STEP;
  if (go.chase) { chase(p, go); return; }
  const far = hypot(go.x - p.x, go.z - p.z), speed = hypot(go.vx, go.vz), most = canRun(p) * go.pace;
  runTo(p, go.x, go.z, null);
  if (speed > 0.5) {
    // Alongside something that moves: its speed, and what it takes to close the gap.
    const close = Math.min(most, far * 1.6), x = go.vx + (go.x - p.x) / (far || 1) * close, z = go.vz + (go.z - p.z) / (far || 1) * close, want = hypot(x, z), k = want > most ? most / want : 1;
    p.wishX = x * k; p.wishZ = z * k;
  } else {
    const want = hypot(p.wishX, p.wishZ), k = want > most ? most / want : 1;
    p.wishX *= k; p.wishZ *= k; p.look = far < 1.5 ? Math.atan2(state0.x - p.x, p.z - state0.z) : null;
  }
}
/** What those who stand and wait look at. */
const state0 = { x: 0, z: 0 };

/** One step for a team. Whoever the user controls is left alone. */
export function think(state: MatchState, team: Team, skill: Skill, rng: Stream): void {
  const { phase, players, ball, hold, ruck, setup } = state, byUser = team === 0 && !setup.autoplay;
  if (phase !== 'open' && phase !== 'tackle' && phase !== 'ruck') return;
  state0.x = ball.x; state0.z = ball.z;
  if (!byUser) {
    if (hold && !hold.offloaded && phase === 'tackle' && players[hold.carrier].team === team && Math.abs(hold.time - minds.offloadAt) < STEP / 2 && players[hold.carrier].thinks < NEVER / 2) offload(state, players[hold.carrier], rng);
    if (ruck && Math.abs(ruck.time - minds.commitAt) < STEP / 2 && players[ruck.tackled].thinks < NEVER / 2 && roll(rng) < minds.commits) commit(state, team);
  }
  const attacks = hasBall(state, team), free = ball.holder < 0 && !ruck && (ball.state === 'kick' || ball.state === 'loose');
  for (const p of players) {
    if (p.team !== team || p.thinks > NEVER / 2 || p.mode !== 'free' || byUser && p.id === state.selected) continue;
    p.thinks -= STEP;
    if (p.thinks <= 0) {
      p.thinks = skill.reaction * (0.8 + 0.4 * roll(rng));
      if (free && goForBall(state, p)) { /* On the way to it. */ } else if (ball.holder === p.id) carry(state, p, skill, rng); else if (attacks) support(state, p); else defend(state, p, rng);
    }
    follow(p);
  }
}
