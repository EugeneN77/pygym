/** A match that somebody plays: the rules, the picture, the display and the controls, put together for one screen. */
import type * as THREE from 'three';
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import type { Weather } from '../config/match';
import { QUALITY, type QualityName } from '../config/quality';
import { fitPixels } from '../render/resolution';
import type { Input, Match, MatchSetup } from '../sim/types';
import { createHud, type Hud } from '../ui/hud';
import { createInput, type Controls } from '../ui/input';
import { createMatchPicture, type MatchPicture } from './picture';
import { createSession, type Picture, type Session } from './session';

export interface PlayOptions { setup: MatchSetup; weather: Weather; quality: QualityName; /** Somebody else at the controls, for the checks. */ input?: (match: Match) => Input; /** Most pixels to draw, if fewer than the quality allows. */ pixels?: number }
export interface Play {
  readonly session: Session; readonly controls: Controls; readonly hud: Hud;
  readonly picture: MatchPicture;
  /** Moves on by so many seconds of real time. */
  frame(dt: number): void;
  draw(): void;
  setScale(scale: number): void;
  /** Size of the picture in pixels. */
  readonly size: { width: number; height: number };
  dispose(): void;
}

export function createPlay(renderer: THREE.WebGLRenderer, assets: Assets, falls: Falls, root: HTMLElement, { setup, weather, quality, input, pixels }: PlayOptions): Play {
  // The controls lie on top of the display.
  const hud = createHud(root), controls = createInput(root), size = { width: 0, height: 0 }; let cssW = 0, cssH = 0;
  const build = (): MatchPicture => createMatchPicture(renderer, assets, falls, { setup, weather, quality: QUALITY[quality] });
  const picture = build();
  const fit = (): void => { cssW = innerWidth; cssH = innerHeight; Object.assign(size, fitPixels(cssW, cssH, devicePixelRatio, Math.min(pixels ?? Infinity, QUALITY[quality].maxPixels))); picture.view.setSize(size.width, size.height); };
  const all: Picture = {
    frame(match, before, blend, dt, events) { picture.frame(match, before, blend, dt, events); hud.update(match, picture.view.camera, events, picture.director.agents); controls.show(match.buttons()); },
    dispose() { picture.dispose(); },
  };
  const session = createSession({ setup, picture: all, input: () => input ? input(session.match) : controls.read() });
  fit();
  return {
    session, controls, hud, picture, size,
    frame(dt) { if (innerWidth !== cssW || innerHeight !== cssH) fit(); session.frame(dt); },
    draw() { picture.draw(); },
    setScale(scale) { picture.view.setScale(scale); },
    dispose() { all.dispose(); hud.dispose(); controls.dispose(); },
  };
}
