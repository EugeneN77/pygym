import type { AgentState } from '../anim/animator';
import { clamp } from '../core/math';
import { createRng } from '../core/rng';
import type { PlayerLook } from '../render/players';
import { PITCH } from '../world/pitchPlan';

/** Metres per second and per second squared. */
const TOP_SPEED = 5.5, SPEED_UP = 3.2, SLOW_DOWN = 5;
/** Radians per second, standing and flat out. */
const TURN_STANDING = 5, TURN_RUNNING = 2.6;
/** Longest step, seconds, and the closest that two players stand, metres. */
const STEP = 1 / 60, CLOSEST = 0.95;
/** Seconds of one phase: the attack runs on, both lines meet and stop, everyone gets back into place. */
const PHASE = { run: 4.4, contact: 1.8, realign: 4.8 };

interface Role { team: 0 | 1; /** Across, and back from the front of their own line. */ x: number; back: number; pace: number }

export interface Agents {
  states: AgentState[];
  looks: PlayerLook[];
  /** The player with the ball. */
  readonly carrier: number;
  update(dt: number): void;
}

/** Players for the phone test. They play phase after phase: support lines in attack, a rushing line in defence. */
export function createAgents(count: 14 | 30, seed: number): Agents {
  const rng = createRng(seed).fork('agents'), roles = lineUp(count, rng.fork('roles'));
  const looks: PlayerLook[] = [], hair = [0x14100c, 0x1a120c, 0x3b2616, 0x6b4a2a], squad = rng.fork('squad'), numbers = [0, 0];
  for (const r of roles) {
    const number = ++numbers[r.team];
    // Props and locks are bigger than backs.
    const build = number <= 5 ? [4, 5, 4, 5, 3][number - 1] : number <= 8 ? 3 : (number + r.team) % 3;
    looks.push({ build, team: r.team, number, skin: squad.int(0, 3) as 0 | 1 | 2 | 3, hairColor: squad.pick(hair), bald: squad.next() < 0.16 });
  }

  const path = rng.fork('path'), centre = { x: 0, z: 4 }, goal = { x: 0, z: 0 };
  const line = (r: Role, stage: 'set' | 'met') => {
    const z = r.team === 0 ? centre.z + r.back + (stage === 'set' ? 9 : -9) : centre.z - r.back - (stage === 'set' ? 17 : 11.6);
    goal.x = clamp(centre.x + r.x, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5); goal.z = z;
    return goal;
  };
  const states: AgentState[] = roles.map((r, i) => {
    const g = line(r, 'set');
    return { x: g.x, z: g.z, heading: r.team === 0 ? 0 : Math.PI, speed: 0, turnRate: 0, accel: 0, level: 1, build: looks[i].build };
  });

  let clock = 0, stage: keyof typeof PHASE = 'run';
  const step = (dt: number) => {
    clock += dt;
    if (clock > PHASE[stage]) {
      clock = 0; stage = stage === 'run' ? 'contact' : stage === 'contact' ? 'realign' : 'run';
      if (stage === 'realign') { centre.x = path.range(-9, 9); centre.z = clamp(centre.z + path.range(-9, 7), -24, 14); }
    }
    states.forEach((a, i) => {
      const r = roles[i], g = line(r, stage === 'realign' ? 'set' : 'met'), dx = g.x - a.x, dz = g.z - a.z, far = Math.hypot(dx, dz);
      // Support runners weave a little. Everybody slows as they arrive.
      const pace = stage === 'realign' ? 3.4 : r.team === 0 ? TOP_SPEED : 3.6;
      let wish = far < 0.35 ? 0 : Math.min(pace * r.pace, Math.sqrt(2 * SLOW_DOWN * 0.55 * far));
      const want = wish > 0 ? Math.atan2(dx, -dz) : r.team === 0 ? 0 : Math.PI;
      const off = wrap(want - a.heading), most = TURN_STANDING + (TURN_RUNNING - TURN_STANDING) * (a.speed / TOP_SPEED);
      a.turnRate = clamp(off * 5, -most, most);
      wish *= Math.max(0, Math.cos(off));
      // Nobody runs into the player in front.
      for (let j = 0; j < states.length; j++) {
        if (j === i) continue;
        const ox = states[j].x - a.x, oz = states[j].z - a.z, gap = Math.hypot(ox, oz);
        if (gap > 3 || (ox * Math.sin(a.heading) - oz * Math.cos(a.heading)) < gap * 0.55) continue;
        wish = Math.min(wish, Math.max(0, (gap - CLOSEST - 0.25) * 2.2));
      }
      const change = clamp(wish - a.speed, -SLOW_DOWN * dt, SPEED_UP * dt);
      a.accel = change / dt; a.speed = clamp(a.speed + change, 0, TOP_SPEED);
      a.heading = wrap(a.heading + a.turnRate * dt);
      a.x += Math.sin(a.heading) * a.speed * dt; a.z -= Math.cos(a.heading) * a.speed * dt;
    });
    // Whoever is still too close gives way, slowly enough for feet to keep up.
    for (let i = 0; i < states.length; i++) for (let j = 0; j < i; j++) {
      const a = states[i], b = states[j], dx = a.x - b.x, dz = a.z - b.z, gap = Math.hypot(dx, dz);
      if (gap >= CLOSEST || gap === 0) continue;
      const push = Math.min(0.15 * dt, (CLOSEST - gap) / 2) / gap;
      a.x += dx * push; a.z += dz * push; b.x -= dx * push; b.z -= dz * push;
    }
  };
  return {
    states, looks, carrier: 0,
    update(dt) {
      // Short steps on a slow phone, one step per frame on a fast one, so that motion is smooth at any rate.
      for (let left = Math.min(dt, 0.25); left > 1e-6; left -= STEP) step(Math.min(left, STEP));
    },
  };
}

/** Eight in the front line of each team and the rest in a second wave, or five and two for the small game. */
function lineUp(count: number, rng: ReturnType<typeof createRng>): Role[] {
  const each = count / 2, front = Math.ceil(each * 0.55), roles: Role[] = [];
  for (const team of [0, 1] as const) for (let i = 0; i < each; i++) {
    const first = i < front, n = first ? front : each - front, k = first ? i : i - front;
    // The ball carrier is in the middle of the front line, with others fanned out to both sides.
    const slot = first ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) : k - (n - 1) / 2, far = Math.abs(slot), carrier = first && k === 0;
    // The attack keeps close enough to its carrier to be in the picture, because this is what the phone has to draw.
    const [x, back] = team === 0 ? (first ? [slot * 2.5, far * 0.6] : [slot * 3, 3.2 + far * 0.3])
      : first ? [slot * 4.1 + 1.5, far * 0.35] : [slot * 8 + 1.9, 9 + far * 1.2];
    roles.push({ team, x: x + (carrier ? 0 : rng.range(-0.4, 0.4)), back, pace: carrier ? 0.97 : rng.range(team === 0 ? 0.95 : 0.86, 1) });
  }
  return roles;
}

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
