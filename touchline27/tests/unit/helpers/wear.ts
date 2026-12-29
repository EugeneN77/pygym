/** Lets players fall and play whole matches, and looks at what that leaves on them and on the turf. */
import { Animator } from '../../../src/anim/animator';
import { BONE, BONES } from '../../../src/anim/skeleton';
import type { Weather } from '../../../src/config/match';
import { bot } from '../../../src/dev/bot';
import { SETUP } from '../../../src/dev/judge';
import { createDirector } from '../../../src/game/director';
import { createSession } from '../../../src/game/session';
import { createWear, WEAR, type Bodies, type Wear } from '../../../src/render/wear';
import { IDLE } from '../../../src/sim/match';
import type { MatchSetup, SimEvent } from '../../../src/sim/types';
import { createTurfWear, type TurfWear } from '../../../src/world/turfWear';
import { match as openPlay } from '../sim/drive';
import { kit } from './director';
import { Live } from './live';

export interface Dirt { front: number; back: number; knees: number; sweat: number }
export const dirtOf = ({ amounts }: Wear, player: number): Dirt => ({ front: amounts[player * 4 + WEAR.front], back: amounts[player * 4 + WEAR.back], knees: amounts[player * 4 + WEAR.knees], sweat: amounts[player * 4 + WEAR.sweat] });

/** Somebody whose chest looks down this far, 1 being flat on the front and −1 flat on the back. */
const lying = (lean: number, height = 0.2): Bodies => { const pose = new Float32Array(14 * BONES.length * 12); for (let i = 0; i < 14; i++) pose[(i * BONES.length + BONE.spine4) * 12 + 6] = lean; return { pose, jointWorld(_, bone, out) { out[1] = bone === BONE.spine4 ? height : 0.5; } }; };
const wearIn = (weather: Weather): Wear => createWear(14, { wet: weather === 'rain' ? 1 : 0, turf: createTurfWear() });
/** One player who dives over the line, so many times. */
export function wearAfterDive(weather: Weather = 'clear', times = 1): Dirt {
  const m = openPlay({ carrier: [0, 0], foes: [[20, 20]] }), wear = wearIn(weather);
  for (let n = 0; n < times; n++) { const w = new Live(Array.from({ length: 14 }, (_, i) => ({ x: i * 2 }))); w.go(0.3); wear.update(m, w.animator, [], 1 / 60); w.animator.play(0, 'diveScore'); for (let f = 0; f < 90; f++) { w.step(); wear.update(m, w.animator, [], 1 / 60); } }
  return dirtOf(wear, 0);
}
/** Somebody who is down for two seconds, rolling from one side to another. */
export function wearAfterLying(...leans: number[]): Dirt {
  const m = openPlay({ carrier: [0, 0], foes: [[20, 20]] }), wear = wearIn('clear'); for (const lean of leans) for (let f = 0; f < 60; f++) wear.update(m, lying(lean), [], 1 / 60);
  return dirtOf(wear, 0);
}
/** Everything on every player, once a second for a whole match, and the turf after it. */
export function wearOver(setup: Partial<MatchSetup>): { rows: Float32Array[]; wear: Wear; turf: TurfWear } {
  const all = { ...SETUP, minutes: 1 as const, ...setup }, turf = createTurfWear(), wear = createWear(14, { wet: 0, turf }), animator = new Animator(kit.clips, kit.moves, kit.players, 14, all.seed), director = createDirector(animator), rows: Float32Array[] = []; animator.setFalls(kit.falls);
  const session = createSession({ setup: all, input: () => ({ ...IDLE, ...bot(session.match) }), picture: { dispose() { /* nothing to let go */ }, frame(match, was, blend, dt, events) { director.update(match, was, blend, dt, events); wear.update(match, animator, events, dt); } } });
  for (let last = -1; session.match.state.phase !== 'fullTime';) { session.frame(1 / 60); const now = Math.floor(session.match.state.time); if (now !== last) { last = now; rows.push(wear.amounts.slice()); } }
  animator.setFalls(null); return { rows, wear, turf };
}
export const isRising = (rows: Float32Array[]): boolean => rows.every((r, n) => r.every((v, i) => v <= 1 && v >= (n ? rows[n - 1][i] : 0)));

/** How worn the turf is where a ruck was, right after it and after another minute of play elsewhere. */
export function afterRuck(): { now: number; later: number; elsewhere: number } {
  const turf = createTurfWear(), wear = createWear(14, { wet: 0, turf }), m = openPlay({ carrier: [5, 5], foes: [[5, 4]] }), w = new Live(Array.from({ length: 14 }, () => ({ x: 20, z: 20 }))); w.go(0.1);
  const join: SimEvent[] = [2, 3, 8, 9].map((player, slot) => ({ type: 'join', player, hold: 'ruck', role: 'a', slot, on: -1, also: -1 })); for (const e of join) if (e.type === 'join') Object.assign(m.state.players[e.player], { x: 5 + e.slot * 0.3, z: 5 });
  wear.update(m, w.animator, join, 1 / 60); const now = turf.at(5, 5); for (let n = 0; n < 60 * 60; n++) wear.update(m, w.animator, [], 1 / 60);
  return { now, later: turf.at(5, 5), elsewhere: turf.at(-10, -20) };
}
