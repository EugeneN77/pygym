import { Animator, newAgent, type AgentState } from '../anim/animator';
import { MAX_FALLS, type Falls } from '../anim/falls';
import type { Assets } from '../assets';

export interface Drill {
  /** How many of them the physics has in hand. */
  readonly falling: number;
  update(dt: number): void;
}

/** Seconds from one fall to the next, of running before it, and until everybody is on their feet again and rests. */
const EVERY = 10, RUN = 0.5, OVER = 7;
/** Seconds after the fall at which they get up. */
const UP = 3.5;
const PACE = 5.5;

/** The most that the physics ever has to do, which a match may not show in a minute: six players who go down at the same moment, again and again. They are not in the picture. */
export function createDrill({ clips, moves, players }: Pick<Assets, 'clips' | 'moves' | 'players'>, falls: Falls): Drill {
  const animator = new Animator(clips, moves, players, MAX_FALLS, 27), agents: AgentState[] = []; animator.setFalls(falls);
  let clock = 0, stage: 'run' | 'down' | 'up' = 'run';
  const line = (): void => { for (let i = 0; i < MAX_FALLS; i++) { animator.reset(i); agents[i] = newAgent({ x: i * 1.6, z: (i % 2) * 1.2, heading: 0, speed: PACE, level: 0, build: i % 6 }); } };
  line();
  return {
    get falling() { let n = 0; for (let i = 0; i < MAX_FALLS; i++) if (falls.state(i)) n++; return n; },
    update(dt) {
      clock += dt; if (clock >= EVERY) { clock -= EVERY; stage = 'run'; line(); }
      if (clock > OVER) return;
      if (stage === 'run') {
        for (const a of agents) a.z -= PACE * dt;
        if (clock >= RUN) { stage = 'down'; for (let i = 0; i < MAX_FALLS; i++) { const a = agents[i]; animator.fall(i, 0, -PACE, a.x, a.z - 1.6); a.speed = 0; } }
      } else if (stage === 'down' && clock >= RUN + UP) { stage = 'up'; for (let i = 0; i < MAX_FALLS; i++) animator.getUp(i); }
      animator.update(dt, agents);
    },
  };
}
