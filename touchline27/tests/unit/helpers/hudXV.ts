/** Moments of Fifteens for the checks of the display. */
import { PerspectiveCamera } from 'three';
import { startAim } from '../../../src/sim/dropGoal';
import { shirt } from '../../../src/sim/flow';
import { IDLE } from '../../../src/sim/match';
import { choose, type Choice } from '../../../src/sim/penalty';
import type { Match, SimEvent } from '../../../src/sim/types';
import { createHud, type Pointer, pointerFor } from '../../../src/ui/hud';
import { playUntil } from '../sim/drive';
import { carrier, conversionFrom, openIn, penaltyAt, pieceAt } from '../sim/driveXV';
import { onFakePage } from './hud';

const chosen = (what: Choice, x = 10, z = -20): Match => { const m = penaltyAt(x, z); playUntil(m, s => s.phaseTime > 0.7, 2); if (!choose(m.state, what)) throw new Error(`No ${what}`); return playUntil(m, s => !s.next && s.events.length === 0, 3); };
const later = (m: Match, seconds: number): Match => playUntil(m, s => s.phaseTime >= seconds, seconds + 1);
const running = (z = -25): Match => { const m = carrier(openIn('fifteens'), 0, 10, 0, z); m.state.heldFor = 5; m.state.turnedFor = 5; return m; };
export const MOMENTS = {
  scrumEarly: () => pieceAt('scrum', 0, 0), scrum: () => later(pieceAt('scrum', 0, 0), 0.6), lineout: () => later(pieceAt('lineout', -34, 0), 0.6), theirLineout: () => later(pieceAt('lineout', -34, 0, 1), 0.6),
  tapped: () => { const m = later(pieceAt('scrum', 0, 0), 1.2); m.step({ ...IDLE, main: true }); return m; },
  penalty: () => later(penaltyAt(0, -20), 1), farPenalty: () => later(penaltyAt(0, 30), 1), theirPenalty: () => penaltyAt(0, 20, 1), penaltyTap: () => chosen('tap'), penaltyTouch: () => chosen('touch'), shot: () => later(chosen('posts'), 0.5), conversion: () => later(conversionFrom(12), 0.5),
  aiming: () => { const m = running(); startAim(m.state); return playUntil(m, s => s.aiming!.left < 3.04, 1); },
  kickOut: () => { const m = running(20); Object.assign(m.state, { lastPlay: true, clock: 0 }); m.step({ ...IDLE, y: -1 }); return m; },
} satisfies Record<string, () => Match>;
export type Moment = keyof typeof MOMENTS;
export const at = (moment: Moment): Match => MOMENTS[moment]();
export const pointerAt = (moment: Moment): Pointer | null => pointerFor(at(moment).state);
/** What is called out when this happens. */
export const callFor = (e: SimEvent): string => onFakePage(root => { const hud = createHud(root); hud.update(openIn('fifteens'), new PerspectiveCamera(), [e]); return hud.call; });
/** Everything that the pointer of a scrum shows from its start until it is decided. */
export function sweep(moment: Moment): Pointer[] { const m = at(moment), all: Pointer[] = []; for (let p = pointerFor(m.state); p; p = pointerFor(m.state)) { all.push({ ...p }); m.step(IDLE); } return all; }
export const who = (n: number, team: 0 | 1 = 0): number => shirt(openIn('fifteens').state, team, n).id;
