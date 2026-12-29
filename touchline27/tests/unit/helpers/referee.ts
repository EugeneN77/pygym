/** Whole matches with a referee beside them. */
import { newAgent } from '../../../src/anim/animator';
import type { MoveId } from '../../../src/anim/moves';
import { hypot } from '../../../src/core/math';
import { PITCH } from '../../../src/config/rules';
import { createReferee } from '../../../src/game/referee';
import { createMatch, STEP } from '../../../src/sim/match';
import type { Format } from '../../../src/config/laws';
import type { MatchState, SimEvent } from '../../../src/sim/types';

export interface Watched {
  /** Share of open play in which they are 4 to 14 m from the ball, once they have had 3 s to get there. */
  near: number; furthest: number;
  /** Fastest between two pictures, and the least room anybody on their feet has, metres. */
  fastest: number; closest: number; closestAt: string;
  /** Furthest outside the lines. */
  outside: number;
  signals: { id: MoveId; at: number; heading: number }[]; events: { e: SimEvent; at: number; cut: number }[];
  digest: string;
}
const IDLE = { x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false };
const bare = (s: MatchState): string => JSON.stringify(s);

const seen = new Map<string, Watched>();
export function watchReferee(format: Format, seed: number, minutes = format === 'sevens' ? 4 : 10): Watched {
  const key = `${format} ${seed} ${minutes}`; if (seen.has(key)) return seen.get(key)!;
  const m = createMatch({ seed, format, minutes, difficulty: 'medium', nation: 'RSA', userKicks: false, autoplay: true }), { state } = m, referee = createReferee(), agents = state.players.map(() => newAgent());
  const out: Watched = { near: 0, furthest: 0, fastest: 0, closest: 9, closestAt: '', outside: -99, signals: [], events: [], digest: '' }; let had = 0, looks = 0, near = 0, wasX = NaN, wasZ = NaN;
  for (let n = 0; n < 60 * 60 * 60 && state.phase !== 'fullTime'; n++) {
    m.step(IDLE); const moved = m.events.some(e => e.type === 'setPiece');
    state.players.forEach((p, i) => { agents[i].x = p.x; agents[i].z = p.z; });
    referee.update(state, m.events, STEP, agents, moved);
    const { x, z, heading } = referee.agent, { ball } = state, far = hypot(x - ball.x, z - ball.z);
    if (moved) for (const w of out.events) if (w.cut === Infinity) w.cut = state.time;
    for (const e of m.events) out.events.push({ e, at: state.time, cut: moved ? state.time : Infinity });
    if (referee.signal) out.signals.push({ id: referee.signal, at: state.time, heading });
    // A long kick takes the ball further in no time than anybody can run.
    had = moved || state.kick || state.phase !== 'open' && state.phase !== 'tackle' && state.phase !== 'ruck' ? 0 : had + STEP;
    if (had > 3) { looks++; if (far >= 4 && far <= 14) near++; out.furthest = Math.max(out.furthest, far); }
    if (!moved && !Number.isNaN(wasX)) out.fastest = Math.max(out.fastest, hypot(x - wasX, z - wasZ) / STEP);
    for (const p of state.players) if (p.mode !== 'down' && p.mode !== 'held') { const d = hypot(p.x - x, p.z - z); if (d < out.closest) { out.closest = d; out.closestAt = `${state.time.toFixed(2)} s, ${state.phase}, player ${p.id} ${p.mode} at ${hypot(p.vx, p.vz).toFixed(1)} m/s`; } }
    out.outside = Math.max(out.outside, Math.abs(x) - PITCH.halfWidth, Math.abs(z) - PITCH.halfLength - PITCH.inGoal); wasX = x; wasZ = z;
  }
  out.near = near / looks; out.digest = bare(state); seen.set(key, out); return out;
}
/** The same match without anybody watching. */
export function alone(format: Format, seed: number, minutes: number): string {
  const m = createMatch({ seed, format, minutes, difficulty: 'medium', nation: 'RSA', userKicks: false, autoplay: true }); while (m.state.phase !== 'fullTime') m.step(IDLE); return bare(m.state);
}
