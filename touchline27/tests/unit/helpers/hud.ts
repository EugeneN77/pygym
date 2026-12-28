/** The match display without a browser: a page that only counts what is written to it. */
import { PerspectiveCamera } from 'three';
import '../sim/drive';
import { guideOf } from '../../../src/render/markers';
import { createMatch, IDLE } from '../../../src/sim/match';
import { inTime } from '../../../src/sim/selection';
import type { Match, MatchState } from '../../../src/sim/types';
import { createHud } from '../../../src/ui/hud';
import { fullMatch } from './camera';
import { match as inPlay, playUntil, SETUP } from '../sim/drive';

export function stateWith({ ball, ...rest }: { ball?: object } & Record<string, unknown>): MatchState {
  const { state } = createMatch(SETUP); Object.assign(state, rest); Object.assign(state.ball, ball); return state;
}

const WANTED: Record<string, (m: Match) => boolean> = {
  kickOff: m => m.buttons().main?.id === 'kickOff', kickInAir: m => m.buttons().read?.id === 'catch' && inTime(m.state, m.state.players[m.state.selected]),
  held: m => { const { left, right } = m.buttons(); return left?.id === 'offloadL' && (left.enabled || right!.enabled); },
  ruckOurs: m => m.buttons().main?.id === 'secure' && m.buttons().main!.enabled, ruckTheirs: m => m.buttons().main?.id === 'steal' && m.buttons().main!.enabled,
  ruckDone: m => m.state.phase === 'ruck' && !m.buttons().main?.enabled, conversion: m => m.buttons().main?.id === 'convert', theirConversion: m => m.state.phase === 'conversion' && m.state.scored?.team === 1,
};
/** The first moment like this in real matches. */
export function situation(name: string): MatchState {
  for (let seed = 1; seed < 9; seed++) for (const m of fullMatch(seed, { difficulty: 'medium' })) if (WANTED[name](m)) return m.state;
  throw new Error(`No ${name}`);
}

let writes = 0;
/** Something on a page: whatever is set, called or styled is one write. */
function fake(): any {
  const kept: Record<string | symbol, unknown> = {}, inner = (): object => new Proxy({}, { get: (_, k) => k === 'setProperty' ? () => { writes++; } : undefined, set: () => { writes++; return true; }, deleteProperty: () => { writes++; return true; } });
  const style = inner(), dataset = inner(), read: Record<string, unknown> = { style, dataset, clientWidth: 891, clientHeight: 411, offsetWidth: 80, offsetHeight: 20, getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 80, height: 20 }) };
  return new Proxy({}, { get: (_, k) => k in kept ? kept[k] : k in read ? read[k as string] : () => { writes++; return null; }, set: (_, k, v) => { writes++; kept[k] = v; return true; } });
}
type Moment = { match: Match; step(i: number): void };
/** How much is written to the page in so many pictures after the first. */
export function pageWrites(pictures: number, { match, step }: Moment): number {
  const had = { document: globalThis.document, addEventListener: globalThis.addEventListener };
  Object.assign(globalThis, { document: { createElement: fake }, addEventListener: () => {} });
  try {
    const hud = createHud(fake()), camera = new PerspectiveCamera(40, 2.17, 0.1, 500); camera.position.set(0, 7, 20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    hud.update(match, camera); writes = 0;
    for (let i = 0; i < pictures; i++) { step(i); hud.update(match, camera); }
    return writes;
  } finally { Object.assign(globalThis, had); }
}
const open = (): Match => inPlay({ carrier: [0, 0], mates: [[-9, 3], [8, 3]], foes: [[0, -14]] });
export const still = (): Moment => ({ match: open(), step() {} });
export function moving(): Moment { const match = open(); return { match, step(i) { match.state.clock = 80 - i / 60; match.state.players[match.state.selected].x = i * 0.1; } }; }

/** Everything that is called out in a match, as `title|name`. */
export function callsOf(seed: number): string[] {
  const calls: string[] = [], had = { document: globalThis.document, addEventListener: globalThis.addEventListener };
  Object.assign(globalThis, { document: { createElement: fake }, addEventListener: () => {} });
  try {
    const hud = createHud(fake()), camera = new PerspectiveCamera(); let last = '';
    for (const m of fullMatch(seed, { difficulty: 'medium' })) { hud.update(m, camera); if (hud.call !== last) { last = hud.call; if (last) calls.push(last); } }
  } finally { Object.assign(globalThis, had); }
  return calls;
}

/** Where the guide says that a kick with this aim and power comes down, and where it does. */
export function guided(x: number, power: number): { shown: { x: number; z: number }; landed: { x: number; z: number } } {
  const m = inPlay({ carrier: [0, 10], foes: [[0, -30]] }), { state } = m; state.heldFor = 5; state.turnedFor = 5;
  m.step({ ...IDLE, x, main: true }); while (state.power < Math.min(1, power)) { if (state.power <= 0) throw new Error('Not charging'); m.step({ ...IDLE, x, main: true }); }
  const g = guideOf(state)!, shown = { x: g.toX, z: g.toZ }; m.step({ ...IDLE, x }); playUntil(m, s => s.landing !== null, 3); return { shown, landed: { ...state.landing! } };
}
