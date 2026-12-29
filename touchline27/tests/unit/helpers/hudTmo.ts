/** What the display and the TMO's strip show over a review, without a browser. */
import { PerspectiveCamera } from 'three';
import { playbackOf } from '../../../src/config/tmo';
import { IDLE, STEP } from '../../../src/sim/match';
import { showing } from '../../../src/sim/review';
import type { Input, Match, SimEvent } from '../../../src/sim/types';
import { createHud } from '../../../src/ui/hud';
import { createTmo, type Part } from '../../../src/ui/tmo';
import { onFakePage } from './hud';

export interface Said { part: Part; framed: boolean; seconds: number }
/** From just before the whistle until play has gone on for a second. `filmed` says whether there are pictures. */
export const tmoShows = (m: Match, filmed = true, press: Partial<Input> = {}, from = Infinity): Said[] => onFakePage(root => {
  const tmo = createTmo(root), all: Said[] = []; let after = 0, seen = false, shown = 0;
  tmo.update(m, null, []); all.push({ part: tmo.part, framed: tmo.framed, seconds: 0 });
  for (let t = 0; t < 40 && after < 1; t += STEP) {
    const on = showing(m.state); shown = on ? shown + STEP : 0; m.step(shown > from ? { ...IDLE, ...press } : IDLE); const { review, scored } = m.state, now = showing(m.state); tmo.update(m, filmed && now ? playbackOf(now.what, now.time) : null, m.events); if (review || scored) seen = true; else if (seen && !tmo.part) after += STEP;
    const last = all.at(-1)!; if (tmo.part === last.part && tmo.framed === last.framed) last.seconds += STEP; else all.push({ part: tmo.part, framed: tmo.framed, seconds: 0 });
  }
  return all;
});
/** Everything that is called out above the pitch in so many seconds, on a phone that draws once for so many steps of the rules. */
export const callIn = (m: Match, seconds: number, steps = 1): string[] => onFakePage(root => { const hud = createHud(root), camera = new PerspectiveCamera(), calls: string[] = []; for (let t = 0; t < seconds; t += STEP * steps) { const events: SimEvent[] = []; for (let i = 0; i < steps; i++) { m.step(IDLE); events.push(...m.events); } hud.update(m, camera, events); if (hud.call && hud.call !== calls.at(-1)) calls.push(hud.call); } return calls; });
