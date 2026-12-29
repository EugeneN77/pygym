/** A match that somebody plays: the rules, the picture, the display and the controls, put together for one screen. */
import type { Camera } from 'three';
import type { Falls } from '../anim/falls';
import type { View } from '../config/camera';
import type { Assets } from '../assets';
import type { Input, Match, MatchSetup, SimEvent } from '../sim/types';
import { createHud, type Hud } from '../ui/hud';
import { createInput, type Controls } from '../ui/input';
import { createTmo } from '../ui/tmo';
import type { Ground } from './ground';
import { createMatchPicture, type MatchPicture } from './picture';
import { createSession, type Picture, type Session } from './session';

export interface Play {
  readonly session: Session; readonly controls: Controls; readonly hud: Hud;
  readonly picture: MatchPicture; readonly ground: Ground;
  /** False as long as everybody waits for the match to begin. */
  readonly begun: boolean;
  begin(): void;
  /** From where it is watched. */
  watchFrom(view: View): void;
  /** Moves on by so many seconds of real time. */
  frame(dt: number): void;
  draw(): void;
  /** Goes on in another stadium, after the graphics were reset. */
  move(to: Ground): void;
  /** The stadium stays. */
  dispose(): void;
}

export interface PlayOptions {
  /** Somebody else at the controls, for the checks. */
  input?: (match: Match) => Input;
  /** Whoever wants to know what happens as soon as it is seen: sound and touch. */
  hear?: (match: Match, events: readonly SimEvent[], camera: Camera) => void;
}

export function createPlay(ground: Ground, assets: Assets, falls: Falls, root: HTMLElement, setup: MatchSetup, { input, hear }: PlayOptions = {}): Play {
  // The controls lie on top of the display.
  const hud = createHud(root), tmo = createTmo(root), controls = createInput(root); let begun = false, asks = false;
  const see = (g: Ground, from?: MatchPicture): Picture & { real: MatchPicture } => {
    const real = createMatchPicture(g.view, assets, falls, setup, g.weather, from); real.home = !begun; real.beside = from?.beside ?? false;
    return {
      real, dispose() { real.dispose(); },
      frame(match, before, blend, dt, events) { real.frame(match, before, blend, dt, events); hud.update(match, real.view.camera, events, real.director.agents); tmo.update(match, real.replaying ? real.replay.now : null, events);
        // While the TMO is at work there is nothing to steer.
        if (asks !== (tmo.part !== '')) { asks = !asks; root.toggleAttribute('data-tmo', asks); }
        controls.show(match.buttons()); hear?.(match, events, real.view.camera); },
    };
  };
  let shown = see(ground);
  const session = createSession({ setup, picture: shown, input: () => input ? input(session.match) : controls.read() });
  return {
    session, controls, hud, get picture() { return shown.real; }, get ground() { return ground; }, get begun() { return begun; },
    begin() { begun = true; shown.real.home = false; controls.reset(); },
    watchFrom(view) { shown.real.camera.view = view; },
    frame(dt) { ground.fit(); if (begun) session.frame(dt); else session.wait(dt); },
    draw() { shown.real.draw(); },
    // One moment for everybody to take their place in it.
    move(to) { ground = to; shown = see(to, shown.real); session.replacePicture(shown); session.wait(1 / 60); },
    dispose() { shown.dispose(); hud.dispose(); tmo.dispose(); root.removeAttribute('data-tmo'); controls.dispose(); },
  };
}
