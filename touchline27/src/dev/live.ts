import * as THREE from 'three';
import { loadFalls } from '../anim/falls';
import { loadAssets } from '../assets';
import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import type { Difficulty } from '../config/skill';
import { hooks } from '../debug';
import { createPlay } from '../game/play';
import { IDLE } from '../sim/match';
import type { MatchSetup } from '../sim/types';
import { applyTheme } from '../ui/theme';
import { bot } from './bot';

/**
 * `?scene=live`: a real match at once, without menus. With `&seed=`, `&level=`, `&minutes=`, `&nation=RSA|NZL`, `&weather=`, `&quality=`, `&kicks=0` for the opponents to kick off,
 * `&auto=1` for an average person at the controls, and `&still=1` to let the checks move it on by hand.
 */
export async function liveScene(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  applyTheme();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  const [assets] = await Promise.all([loadAssets(), document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]);
  const setup: MatchSetup = { seed: Number(query.get('seed')) || 1, minutes: (Number(query.get('minutes')) || 2) as MatchSetup['minutes'], difficulty: (query.get('level') ?? 'medium') as Difficulty, nation: query.get('nation') === 'NZL' ? 'NZL' : 'RSA', userKicks: query.get('kicks') !== '0' };
  const play = createPlay(renderer, assets, await loadFalls(assets.players), document.body, { setup, weather: (query.get('weather') ?? 'floodlit') as Weather, quality: (query.get('quality') ?? 'high') as QualityName, input: query.has('auto') ? m => ({ ...IDLE, ...bot(m) }) : undefined, pixels: Number(query.get('pixels')) || undefined });
  let last = NaN;
  const tick = (now: number): void => { requestAnimationFrame(tick); play.frame(Number.isNaN(last) ? 0 : Math.min((now - last) / 1000, 0.25)); last = now; play.draw(); };
  Object.assign(hooks, { play, /** Moves the match on by so many sixtieths of a second. */ advance(steps: number) { for (let i = 0; i < steps; i++) play.frame(1 / 60); }, draw: () => play.draw() });
  play.frame(0); play.draw(); if (!query.has('still')) requestAnimationFrame(tick);
}
