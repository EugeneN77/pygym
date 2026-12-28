/** A match that somebody plays: the rules, the picture, the display and the controls, put together for one screen. */
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import type { Input, Match, MatchSetup } from '../sim/types';
import { createHud, type Hud } from '../ui/hud';
import { createInput, type Controls } from '../ui/input';
import type { Ground } from './ground';
import { createMatchPicture, type MatchPicture } from './picture';
import { createSession, type Picture, type Session } from './session';

export interface Play {
  readonly session: Session; readonly controls: Controls; readonly hud: Hud;
  readonly picture: MatchPicture; readonly ground: Ground;
  /** False as long as everybody waits for the match to begin. */
  readonly begun: boolean;
  begin(): void;
  /** Moves on by so many seconds of real time. */
  frame(dt: number): void;
  draw(): void;
  /** Goes on in another stadium, after the graphics were reset. */
  move(to: Ground): void;
  /** The stadium stays. */
  dispose(): void;
}

/** `input` puts somebody else at the controls, for the checks. */
export function createPlay(ground: Ground, assets: Assets, falls: Falls, root: HTMLElement, setup: MatchSetup, input?: (match: Match) => Input): Play {
  // The controls lie on top of the display.
  const hud = createHud(root), controls = createInput(root); let begun = false;
  const see = (g: Ground): Picture & { real: MatchPicture } => {
    const real = createMatchPicture(g.view, assets, falls, setup, g.weather); real.home = !begun;
    return {
      real, dispose() { real.dispose(); },
      frame(match, before, blend, dt, events) { real.frame(match, before, blend, dt, events); hud.update(match, real.view.camera, events, real.director.agents); controls.show(match.buttons()); },
    };
  };
  let shown = see(ground);
  const session = createSession({ setup, picture: shown, input: () => input ? input(session.match) : controls.read() });
  return {
    session, controls, hud, get picture() { return shown.real; }, get ground() { return ground; }, get begun() { return begun; },
    begin() { begun = true; shown.real.home = false; controls.reset(); },
    frame(dt) { ground.fit(); if (begun) session.frame(dt); else session.wait(dt); },
    draw() { shown.real.draw(); },
    // One moment for everybody to take their place in it.
    move(to) { ground = to; shown = see(to); session.replacePicture(shown); session.wait(1 / 60); },
    dispose() { shown.dispose(); hud.dispose(); controls.dispose(); },
  };
}
