/** Everything that one sees of a match: the stadium, the players as the director has them, the ball, and the camera that follows it all. */
import { Vector3 } from 'three';
import { Animator } from '../anim/animator';
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import { LIGHT } from '../config/light';
import type { Weather } from '../config/match';
import { createBall, createTee } from '../render/ball';
import { createMarkers, type Markers } from '../render/markers';
import { homeShot } from '../render/homeCamera';
import { createMatchCamera, type MatchCamera } from '../render/matchCamera';
import type { MatchView } from '../render/matchView';
import { createWear, type Wear } from '../render/wear';
import type { MatchSetup, SimEvent } from '../sim/types';
import { createDirector, type Director } from './director';
import { opponentOf } from '../sim/squads';
import { createWardrobe, refereeLook, type Wardrobe } from './looks';
import { createReplay, type Replay } from './replay';
import type { Picture } from './session';
import { createStands } from './stands';

export interface MatchPicture extends Picture {
  readonly view: MatchView; readonly camera: MatchCamera; readonly director: Director; readonly animator: Animator; readonly markers: Markers; readonly wear: Wear; readonly replay: Replay; readonly wardrobe: Wardrobe;
  /** Whether a replay is on screen, instead of the match as it stands. */
  readonly replaying: boolean;
  /** Before the match the camera goes round one of the user's players instead, and nothing is marked on the turf. */
  home: boolean;
  /** They make room for something on their right. */
  beside: boolean;
  /** Puts the last frame on screen. */
  draw(): void;
}

/** After this everybody is somewhere else. */
const cuts = (e: SimEvent): boolean => e.type === 'setPiece';

/** One match in a stadium that stands already, and that stays when the match is over. `from` is another picture of the same match, whose mud and film this one takes over. */
export function createMatchPicture(view: MatchView, assets: Assets, falls: Falls, setup: MatchSetup, weather: Weather, from?: MatchPicture): MatchPicture {
  const wardrobe = from?.wardrobe ?? createWardrobe(setup), players = wardrobe.looks, referee = refereeLook(setup), looks = [...players, referee];
  const animator = new Animator(assets.clips, assets.moves, assets.players, looks.length, setup.seed), director = createDirector(animator, players.length), camera = createMatchCamera(view.plan), ball = createBall(), tee = createTee(), markers = createMarkers(view.scene), replay = createReplay(view.plan, looks.length, from?.replay.footage); let replaying = false;
  if (from) camera.view = from.camera.view; 
  animator.setFalls(falls); view.setLooks(looks); view.setSides(setup.nation, opponentOf(setup)); const stands = createStands(view.crowd); view.scene.add(ball.mesh, tee.mesh); ball.setWet(LIGHT[weather].wet);
  // Whoever has the ball, whoever goes for them, and the player under the thumb stay sharp.
  const sharp = new Uint8Array(looks.length), before = { eye: new Vector3(), target: new Vector3(), focus: new Vector3(), fov: 30 }; let clock = 0;
  const { wear: turf } = view.pitch, wear = createWear(players.length, { wet: LIGHT[weather].wet, turf }); if (from) { wear.amounts.set(from.wear.amounts); if (from.view !== view) turf.copy(from.view.pitch.wear); } else turf.clear();
  view.players.setWear(wear.amounts); let worn = wear.version;
  return {
    view, camera, director, animator, markers, wear, replay, wardrobe, home: false, beside: false, get replaying() { return replaying; },
    frame(match, was, blend, dt, events) {
      let changed = false; for (const e of events) if (e.type === 'substitute') { wardrobe.change(e.player, e.on); changed = true; } if (changed) view.setLooks([...players, referee]);
      const { state } = match, { hold, review, scored } = state; sharp.fill(0); sharp[state.selected] = 1; if (director.holder >= 0) sharp[director.holder] = 2;
      if (hold) { sharp[hold.carrier] = 2; sharp[hold.tackler] = 2; if (hold.second >= 0) sharp[hold.second] = 1; }
      if (review) { sharp[review.player] = 2; sharp[review.other] = 2; } else if (scored) { sharp[scored.player] = 2; sharp[scored.by] = 1; }
      for (let i = 0; i < sharp.length; i++) view.setPriority(i, sharp[i]); replaying = !this.home && replay.show(state, blend);
      camera.official = director.official; camera.update(state, events, dt); stands.update(state, events, dt);
      if (this.home) { clock += dt; const { x, z } = state.players[state.selected]; homeShot(before, clock, x, z, this.beside); view.follow(before); } else view.follow(replaying ? replay.camera : camera);
      director.drawn.set(view.choose(replaying ? replay.places : director.agents)); director.update(match, was, blend, dt, events);
      if (dt > 0 && !this.home) replay.keep(state, director.time, animator, director.levels, director.ball, events.some(cuts));
      wear.update(match, animator, events, dt); if (worn !== wear.version) { worn = wear.version; view.players.setWear(wear.amounts); }
      const { footage } = replay, at = replaying ? footage.ball : director.ball; ball.place(at, at.subarray(3)); tee.update(state, events); if (replaying) view.present(dt, footage.still, footage.levels); else view.present(dt, animator);
      markers.wide = camera.mode === 'drone'; if (this.home || review || replaying || camera.mode === 'referee') markers.hide(); else markers.update(match, director.agents);
    },
    draw() { view.render(); },
    dispose() { animator.setFalls(null); markers.dispose(); ball.dispose(); tee.dispose(); },
  };
}
