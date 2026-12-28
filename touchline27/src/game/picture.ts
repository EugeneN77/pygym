/** Everything that one sees of a match: the stadium, the players as the director has them, the ball, and the camera that follows it all. */
import { Vector3 } from 'three';
import { Animator } from '../anim/animator';
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import { LIGHT } from '../config/light';
import type { Weather } from '../config/match';
import { createRng } from '../core/rng';
import { createBall } from '../render/ball';
import { createMarkers, type Markers } from '../render/markers';
import { homeShot } from '../render/homeCamera';
import { createMatchCamera, type MatchCamera } from '../render/matchCamera';
import type { MatchView } from '../render/matchView';
import type { PlayerLook } from '../render/players';
import { createWear, type Wear } from '../render/wear';
import type { MatchSetup, Nation, SquadPlayer } from '../sim/types';
import { squadOf } from '../sim/squads';
import { createDirector, type Director } from './director';
import { other } from './nations';
import type { Picture } from './session';

export interface MatchPicture extends Picture {
  readonly view: MatchView; readonly camera: MatchCamera; readonly director: Director; readonly animator: Animator; readonly markers: Markers; readonly wear: Wear;
  /** Before the match the camera goes round one of the user's players instead, and nothing is marked on the turf. */
  home: boolean;
  /** Puts the last frame on screen. */
  draw(): void;
}

/** What the players of a squad look like. The first kit is South Africa's, the second New Zealand's. */
export function looksOf(seed: number, nation: Nation, squad: readonly SquadPlayer[]): PlayerLook[] {
  const rng = createRng(seed).fork(`looks ${nation}`), hair = [0x14100c, 0x1a120c, 0x3b2616, 0x6b4a2a];
  return squad.map(({ build, shirt }) => ({ build, team: nation === 'RSA' ? 0 : 1, number: shirt, skin: rng.int(0, 3) as PlayerLook['skin'], hairColor: rng.pick(hair), bald: rng.next() < 0.16 }));
}

/** One match in a stadium that stands already, and that stays when the match is over. `from` is another picture of the same match, whose mud this one takes over. */
export function createMatchPicture(view: MatchView, assets: Assets, falls: Falls, setup: MatchSetup, weather: Weather, from?: MatchPicture): MatchPicture {
  const nations = [setup.nation, other(setup.nation)], looks = nations.flatMap(n => looksOf(setup.seed, n, squadOf(n)));
  const animator = new Animator(assets.clips, assets.moves, assets.players, looks.length, setup.seed), director = createDirector(animator), camera = createMatchCamera(view.plan), ball = createBall(), markers = createMarkers(view.scene);
  animator.setFalls(falls); view.setLooks(looks); view.scene.add(ball.mesh); ball.setWet(LIGHT[weather].wet);
  // Whoever has the ball, whoever goes for them, and the player under the thumb stay sharp.
  const sharp = new Uint8Array(looks.length), before = { eye: new Vector3(), target: new Vector3(), focus: new Vector3(), fov: 30 }; let clock = 0;
  const { wear: turf } = view.pitch, wear = createWear(looks.length, { wet: LIGHT[weather].wet, turf }); if (from) { wear.amounts.set(from.wear.amounts); if (from.view !== view) turf.copy(from.view.pitch.wear); } else turf.clear();
  view.players.setWear(wear.amounts); let worn = wear.version;
  return {
    view, camera, director, animator, markers, wear, home: false,
    frame(match, was, blend, dt, events) {
      const { state } = match, { hold } = state; sharp.fill(0); sharp[state.selected] = 1; if (director.holder >= 0) sharp[director.holder] = 2;
      if (hold) { sharp[hold.carrier] = 2; sharp[hold.tackler] = 2; if (hold.second >= 0) sharp[hold.second] = 1; }
      for (let i = 0; i < sharp.length; i++) view.setPriority(i, sharp[i]);
      camera.update(state, events, dt);
      if (this.home) { clock += dt; const { x, z } = state.players[state.selected]; homeShot(before, clock, x, z); view.follow(before); } else view.follow(camera);
      director.drawn.set(view.choose(director.agents)); director.update(match, was, blend, dt, events);
      wear.update(match, animator, events, dt); if (worn !== wear.version) { worn = wear.version; view.players.setWear(wear.amounts); }
      ball.place(director.ball, director.ball.subarray(3)); view.present(dt, animator); if (this.home) markers.hide(); else markers.update(match, director.agents);
    },
    draw() { view.render(); },
    dispose() { animator.setFalls(null); markers.dispose(); ball.dispose(); },
  };
}
