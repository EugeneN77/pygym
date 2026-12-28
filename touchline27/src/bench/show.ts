import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import type { Format } from '../config/laws';
import { match as defaults, type Weather } from '../config/match';
import { createMatchPicture } from '../game/picture';
import { createSession, type Session } from '../game/session';
import type { MatchView } from '../render/matchView';
import { IDLE } from '../sim/match';
import type { MatchSetup } from '../sim/types';
import { createDrill } from './drill';
import type { FrameCost } from './runner';

export interface MatchShow {
  readonly session: Session;
  /** Moves the match on, and says what each part of that took. */
  update(dt: number, cost: FrameCost): void;
  dispose(): void;
}

/** A whole match between two computer teams, with six more bodies falling every ten seconds. `falls` is for the match and `spare` for those six. */
export function createMatchShow(view: MatchView, assets: Assets, falls: Falls, spare: Falls, weather: Weather, format: Format): MatchShow {
  const setup: MatchSetup = { format, seed: defaults.seed, minutes: 14, difficulty: 'medium', nation: 'RSA', userKicks: true, autoplay: true };
  const picture = createMatchPicture(view, assets, falls, setup, weather), drill = createDrill(assets, spare); let shown = 0, physics = 0;
  /** From now on this body of physics is timed. */
  const time = (of: Falls): void => { const update = of.update.bind(of); of.update = dt => { const began = performance.now(); update(dt); physics += performance.now() - began; }; };
  time(falls); time(spare);
  const session = createSession({ setup, input: () => IDLE, picture: { frame(...now) { shown = performance.now(); picture.frame(...now); }, dispose() { picture.dispose(); } } });
  return {
    session,
    update(dt, cost) {
      physics = 0; const began = performance.now(); session.frame(dt); drill.update(Math.min(dt, 0.1));
      cost.simMs = shown - began; cost.physicsMs = physics; cost.animMs = performance.now() - shown - physics;
    },
    // Back to the method of the class.
    dispose() { picture.dispose(); for (const of of [falls, spare]) delete (of as Partial<Falls>).update; },
  };
}
