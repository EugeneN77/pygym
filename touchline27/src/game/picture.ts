/** Everything that one sees of a match: the stadium, the players as the director has them, the ball, and the camera that follows it all. */
import type * as THREE from 'three';
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import type { Weather } from '../config/match';
import type { QualityPreset } from '../config/quality';
import { createRng } from '../core/rng';
import { createBall } from '../render/ball';
import { createMarkers, type Markers } from '../render/markers';
import { createMatchCamera, type MatchCamera } from '../render/matchCamera';
import { createMatchView, type MatchView } from '../render/matchView';
import type { PlayerLook } from '../render/players';
import type { MatchSetup, Nation, SquadPlayer } from '../sim/types';
import { squadOf } from '../sim/squads';
import { createDirector, type Director } from './director';
import { other } from './nations';
import type { Picture } from './session';

export interface MatchPicture extends Picture {
  readonly view: MatchView; readonly camera: MatchCamera; readonly director: Director; readonly markers: Markers;
  /** Puts the last frame on screen. */
  draw(): void;
}
export interface PictureOptions { setup: MatchSetup; weather: Weather; quality: QualityPreset }

/** What the players of a squad look like. The first kit is South Africa's, the second New Zealand's. */
export function looksOf(seed: number, nation: Nation, squad: readonly SquadPlayer[]): PlayerLook[] {
  const rng = createRng(seed).fork(`looks ${nation}`), hair = [0x14100c, 0x1a120c, 0x3b2616, 0x6b4a2a];
  return squad.map(({ build, shirt }) => ({ build, team: nation === 'RSA' ? 0 : 1, number: shirt, skin: rng.int(0, 3) as PlayerLook['skin'], hairColor: rng.pick(hair), bald: rng.next() < 0.16 }));
}

export function createMatchPicture(renderer: THREE.WebGLRenderer, assets: Assets, falls: Falls, { setup, weather, quality }: PictureOptions): MatchPicture {
  const nations = [setup.nation, other(setup.nation)], looks = nations.flatMap(n => looksOf(setup.seed, n, squadOf(n)));
  const view = createMatchView(renderer, assets, { weather, quality, players: looks.length, seed: setup.seed }), { animator } = view, director = createDirector(animator), camera = createMatchCamera(view.plan), ball = createBall(), markers = createMarkers(view.scene);
  animator.setFalls(falls); view.setLooks(looks); view.scene.add(ball.mesh); ball.setWet(weather === 'rain' ? 1 : 0);
  // Whoever has the ball, whoever goes for them, and the player under the thumb stay sharp.
  const sharp = new Uint8Array(looks.length);
  return {
    view, camera, director, markers,
    frame(match, before, blend, dt, events) {
      const { state } = match, { hold } = state; sharp.fill(0); sharp[state.selected] = 1; if (director.holder >= 0) sharp[director.holder] = 2;
      if (hold) { sharp[hold.carrier] = 2; sharp[hold.tackler] = 2; if (hold.second >= 0) sharp[hold.second] = 1; }
      for (let i = 0; i < sharp.length; i++) view.setPriority(i, sharp[i]);
      camera.update(state, events, dt); view.follow(camera); director.drawn.set(view.choose(director.agents));
      director.update(match, before, blend, dt, events);
      ball.place(director.ball, director.ball.subarray(3)); view.present(dt, animator); markers.update(match, director.agents);
    },
    draw() { view.render(); },
    dispose() { animator.setFalls(null); markers.dispose(); ball.dispose(); view.dispose(); },
  };
}
