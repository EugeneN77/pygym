import type * as THREE from 'three';
import type { Falls } from '../anim/falls';
import type { Assets } from '../assets';
import { match } from '../config/match';
import { QUALITY } from '../config/quality';
import { SHOTS, type CameraShot } from '../config/shots';
import { bodiesIn } from '../game/looks';
import { createMatchView, type MatchView } from '../render/matchView';
import { fitPixels } from '../render/resolution';
import { createAgents, type Agents } from './agents';
import type { BenchCase, FrameCost } from './runner';
import { createMatchShow, type MatchShow } from './show';

export type Scene = Pick<BenchCase, 'preset' | 'players' | 'weather' | 'match'>;

/** Holds the match that is on show, and rebuilds it when another preset, weather or number of players is wanted. A real match needs `falls`: its own, and one to spare. */
export function createStage(renderer: THREE.WebGLRenderer, assets: Assets, falls: readonly [Falls, Falls] | null, fast: boolean) {
  let view: MatchView | null = null, agents: Agents | null = null, show: MatchShow | null = null, shown = '', announced = '', width = 0, height = 0, cssW = 0, cssH = 0;
  let x = 0, z = 0;
  const key = (s: Scene) => `${s.preset} ${s.players} ${s.weather}${s.match ? ' match' : ''}`;
  const fit = (preset: Scene['preset']) => {
    cssW = innerWidth; cssH = innerHeight;
    const size = fitPixels(cssW, cssH, devicePixelRatio, fast ? 40_000 : QUALITY[preset].maxPixels);
    width = size.width; height = size.height; view!.setSize(width, height, cssW * devicePixelRatio / width);
  };
  /** Players who run up and down. */
  const crowded = (view: MatchView, s: Scene): void => {
    agents = createAgents(s.players as 14 | 30, match.seed);
    view.setLooks(agents.looks); view.setPriority(agents.carrier, 1); view.setMood(0.3);
    const c = agents.states[agents.carrier]; x = c.x; z = c.z;
  };
  return {
    ready: (s: Scene) => key(s) === shown,
    /** True the first time a scene is asked for, so that the caller can show a message first. */
    announce(s: Scene) { const first = announced !== key(s); announced = key(s); return first; },
    build(s: Scene) {
      show?.dispose(); show = null; agents = null; view?.dispose();
      view = createMatchView(renderer, assets, { weather: s.weather, quality: QUALITY[s.preset], players: s.match ? bodiesIn(s.players === 30 ? 'fifteens' : 'sevens') : s.players, seed: match.seed }); view.setSides('RSA', 'NZL');
      if (s.match && falls) show = createMatchShow(view, assets, falls[0], falls[1], s.weather, s.players === 30 ? 'fifteens' : 'sevens'); else crowded(view, s);
      shown = key(s); fit(s.preset);
    },
    get show() { return show; },
    /** Moves everybody on and says what it took. */
    update(dt: number, shot: CameraShot, scale: number, cost: FrameCost) {
      if (innerWidth !== cssW || innerHeight !== cssH) fit(shown.split(' ')[0] as Scene['preset']);
      if (show) { view!.setScale(scale); show.update(dt, cost); return; }
      const began = performance.now(); agents!.update(dt);
      // The camera trails the ball carrier like one on a cable.
      const c = agents!.states[agents!.carrier], ease = 1 - Math.exp(-dt * 2.2);
      x += (c.x - x) * ease; z += (c.z - z) * ease;
      const close = shot === SHOTS.closeUp;
      view!.setScale(scale); view!.aim(shot, close ? c.x : x, close ? c.z : z); view!.update(dt, agents!.states);
      cost.animMs = performance.now() - began; cost.simMs = cost.physicsMs = 0;
    },
    draw() { view!.render(); },
    get size() { return { width, height }; },
  };
}
