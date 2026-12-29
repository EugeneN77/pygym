/** Sets up tackles that may have been high, tries in doubt and balls held on to, and plays the reviews that follow. */
import { HOLDS } from '../../../src/core/holds';
import type { Format } from '../../../src/config/laws';
import { lengthOf } from '../../../src/config/tmo';
import { other, shirt } from '../../../src/sim/flow';
import { createMatch, IDLE, STEP } from '../../../src/sim/match';
import { stepLines } from '../../../src/sim/restarts';
import { stageOf } from '../../../src/sim/review';
import type { Input, Match, MatchSetup, MatchState, Phase, SimEvent, Team } from '../../../src/sim/types';
import { openPlayWith, playUntil, SETUP } from './drive';
import { holdOf, XV } from './driveXV';

export const setupOf = (format: Format): MatchSetup => (format === 'fifteens' ? XV : SETUP);
interface Tackle { high?: boolean; team?: Team; format?: Format; x?: number; z?: number; late?: boolean; more?: Partial<MatchSetup> }
/** Somebody has just been brought down around the chest, or the neck, and the referee has seen something. Everybody else is out of the way. */
export function suspect({ high = true, team = 0, format = 'sevens', x = 3, z = 0, late = false, more = {} }: Tackle = {}): Match {
  const m = openPlayWith({ attacking: team }, { ...setupOf(format), ...more }), { state } = m, d = team ? 1 : -1, c = shirt(state, team, 12), t = shirt(state, other(team), 12);
  state.players.forEach((p, i) => Object.assign(p, { x: (i % (state.players.length / 2)) * 1.5 - 12, z: p.team === team ? -30 * d : 30 * d, vx: 0, vz: 0, mode: 'free' }));
  Object.assign(c, { x, z, vz: 4 * d }); Object.assign(t, { x, z: z + 0.6 * d }); Object.assign(state.ball, { holder: c.id, last: c.id, state: 'held', x, z, y: 1 });
  c.mode = t.mode = 'held'; state.hold = { ...holdOf(c, t, 0), hit: 'hitFrontChest' }; state.phase = 'tackle'; state.phaseTime = 0; state.time = 100;
  if (late) Object.assign(state, { clock: 0, lastPlay: true, half: 2 });
  state.foul = { tackler: t.id, carrier: c.id, high, at: state.time, x, z, in: 0.9 }; return m;
}
/** The same for a carrier who is wrapped up over the line. Whether it is a try is the rules' own choice, so the seed is looked for. */
export function inDoubt({ upheld, format = 'sevens', late = false }: { upheld: boolean; format?: Format; late?: boolean }): Match {
  for (let seed = 1; seed < 3000; seed++) {
    const m = openPlayWith({ attacking: 0 }, { ...setupOf(format), seed }), { state } = m, c = shirt(state, 0, 12), t = shirt(state, 1, 12); state.time = 100;
    for (const p of state.players) if (p !== c && p !== t) p.z = p.team ? -20 : 0;
    Object.assign(c, { x: 8, z: -50.4, vz: -2, mode: 'held' }); Object.assign(t, { x: 8, z: -51.1, mode: 'held' }); Object.assign(state.ball, { holder: c.id, last: c.id, state: 'held', x: 8, z: -50.4 }); state.hold = holdOf(c, t, 0.1); state.phase = 'tackle';
    if (late) Object.assign(state, { clock: 0, lastPlay: true, half: 2 });
    stepLines(state); if (state.review && state.review.upheld === upheld) return m;
  }
  throw new Error('Nobody ever asks');
}
/** The same for somebody who is on the ground and does not let go. */
export function clinging({ upheld, late = false }: { upheld: boolean; late?: boolean }): Match {
  for (let seed = 1; seed < 3000; seed++) {
    const m = openPlayWith({ attacking: 0 }, { ...XV, seed }), { state } = m, c = shirt(state, 0, 12), o = shirt(state, 1, 7); state.time = 100;
    for (const p of state.players) Object.assign(p, { x: p.id - 15, z: p.team ? -40 : 40 });
    Object.assign(c, { x: 0, z: 0, mode: 'down', busy: 5, rise: 1 }); Object.assign(state.ball, { holder: c.id, last: c.id, state: 'held' });
    const n = HOLDS.ruck.length + 1; state.phase = 'ruck'; o.mode = 'bound';
    state.ruck = { team: 0, tackled: c.id, x: 0, z: 0, ballX: 0, ballZ: 0.5, time: 2.6, quality: 1, who: Array.from({ length: n }, (_, i) => (i === 0 ? c.id : i === n - 1 ? o.id : -1)), since: Array.from({ length: n }, (_, i) => (i === 0 ? 0 : i === n - 1 ? 0.5 : -1)), strength: [0, 9], committed: [false, false], winner: null, digger: -1, won: 0, digs: -1 };
    if (late) Object.assign(state, { clock: 0, lastPlay: true, half: 2 });
    m.step(IDLE); if (state.review ? state.review.upheld === upheld : late && !upheld && state.penalty) return m;
  }
  throw new Error('Nobody ever asks');
}

export interface Course { stages: { stage: string; seconds: number }[]; events: SimEvent[]; clock: number; asked: number; told: number; ended: number }
/** Plays until play has gone on after a review, and tells how it went. */
export function follow(m: Match, input: (t: number, state: MatchState) => Partial<Input> = () => ({})): Course {
  const { state } = m, all: Course = { stages: [], events: [...state.events], clock: 0, asked: state.review ? state.time : -1, told: -1, ended: -1 }; let was = state.review ? state.clock : -1;
  for (let t = 0; t < 40; t += STEP) {
    if (state.review && was < 0) was = state.clock;
    if (state.review) { all.asked = all.asked < 0 ? state.time : all.asked; const stage = stageOf(state.review), last = all.stages.at(-1); if (last?.stage === stage) last.seconds += STEP; else all.stages.push({ stage, seconds: STEP }); }
    else if (all.asked >= 0) { all.ended = state.time; all.clock = was - state.clock; return all; }
    m.step({ ...IDLE, ...input(all.asked < 0 ? -1 : state.time - all.asked, state) }); all.events.push(...state.events); if (all.told < 0 && state.events.some(e => e.type === 'verdict')) all.told = state.time;
  }
  throw new Error(`No review came to an end, ${state.phase}`);
}
export const lasts = lengthOf;
/** What play goes on with. */
export function thenComes(m: Match): { kind: string; team: number; x: number; z: number; phase: Phase } {
  const { state } = m; let seen = { kind: 'nothing', team: -1, x: 0, z: 0 };
  playUntil(m, s => { for (const e of s.events) if (e.type === 'setPiece') seen = { kind: e.kind, team: e.team, x: e.x, z: e.z }; return seen.kind !== 'nothing' || s.phase === 'fullTime' || s.phase === 'halfTime'; }, 6); return { ...seen, phase: state.phase };
}
export const of = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T): Extract<SimEvent, { type: T }>[] => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

export interface Reviewed { minutes: number; reviews: { what: string; upheld: boolean; asked: number; told: number }[]; highs: number; clean: number; unasked: number }
/** The reviews of a whole match between two sides of the computer. */
export function reviewsOf(format: Format, seed: number, minutes: number): Reviewed {
  const m = createMatch({ ...setupOf(format), seed, minutes, autoplay: true, userKicks: seed % 2 === 0 }), { state } = m, out: Reviewed = { minutes, reviews: [], highs: 0, clean: 0, unasked: 0 }; let asked = 0;
  while (state.phase !== 'fullTime') {
    m.step(IDLE);
    for (const e of state.events) {
      if (e.type === 'hit' && e.high) out.highs++;
      if (e.type === 'review') asked = state.time;
      if (e.type === 'verdict') out.reviews.push({ what: e.what, upheld: e.upheld, asked, told: state.time });
    }
  }
  return out;
}
