/** The stadium on screen, in one weather and one quality. It takes a while to build, so it stays from one match to the next. */
import type * as THREE from 'three';
import type { Assets } from '../assets';
import { match, type Weather } from '../config/match';
import { QUALITY, type QualityName } from '../config/quality';
import { createMatchView, type MatchView } from '../render/matchView';
import { fitPixels } from '../render/resolution';

export interface GroundOptions { weather: Weather; quality: QualityName; /** Most players that it can show at once. */ players: number; /** Most pixels to draw, if fewer than the quality allows. */ pixels?: number }
export interface Ground {
  readonly view: MatchView; readonly weather: Weather; readonly quality: QualityName;
  /** Size of the picture in pixels. */
  readonly size: { width: number; height: number };
  /** Follows the size of the screen. */
  fit(): void;
  dispose(): void;
}

export function createGround(renderer: THREE.WebGLRenderer, assets: Assets, { weather, quality, players, pixels = Infinity }: GroundOptions): Ground {
  const view = createMatchView(renderer, assets, { weather, quality: QUALITY[quality], players, seed: match.seed }), size = { width: 0, height: 0 }; let wide = 0, high = 0;
  const fit = (): void => {
    if (innerWidth === wide && innerHeight === high) return;
    wide = innerWidth; high = innerHeight; Object.assign(size, fitPixels(wide, high, devicePixelRatio, Math.min(pixels, QUALITY[quality].maxPixels))); view.setSize(size.width, size.height, wide * devicePixelRatio / size.width);
  };
  fit();
  return { view, weather, quality, size, fit, dispose() { view.dispose(); } };
}
