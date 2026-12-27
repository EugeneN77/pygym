import * as THREE from 'three';
import type { AgentState } from '../anim/animator';
import { loadAssets } from '../assets';
import { createStage } from '../bench/stage';
import type { Weather } from '../config/match';
import { QUALITY } from '../config/quality';
import { SHOTS, type CameraShot } from '../config/shots';
import { hooks } from '../debug';
import { createMatchView } from '../render/matchView';
import { sampleLooks } from './shots';

/** Scenes stepped by hand for tests/browser/clip.cjs, so that a slow computer still records smooth video. */
export async function clipScene(canvas: HTMLCanvasElement): Promise<void> {
  await Promise.all([document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]);
  const assets = await loadAssets();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false });
  let step: (dt: number) => void = () => {}, draw: () => void = () => {};
  Object.assign(hooks, {
    /** The phone test's own play and camera. */
    match(weather: Weather, shot: keyof typeof SHOTS) {
      const stage = createStage(renderer, assets, false);
      stage.build({ preset: 'high', players: 30, weather });
      step = dt => stage.update(dt, SHOTS[shot], 1); draw = () => stage.draw();
    },
    /** Three players from the side, going from a jog to a run. */
    side(weather: Weather, seconds: number, angle: 'side' | 'low' = 'side') {
      const view = createMatchView(renderer, assets, { weather, quality: QUALITY.high, players: 3, seed: 27 }), looks = sampleLooks(3, 31);
      looks.forEach((l, i) => { l.team = (i === 1 ? 1 : 0); l.build = [2, 4, 1][i]; l.number = [12, 4, 9][i]; });
      view.setLooks(looks); view.setSize(innerWidth, innerHeight);
      const agents: AgentState[] = [0, 1, 2].map(i => ({ x: -i * 1.7, z: i * 1.5 - 1.5, heading: 0, speed: 2.4, turnRate: 0, accel: 0, level: 0, build: looks[i].build }));
      let t = 0;
      step = dt => {
        t += dt;
        const speed = 2.4 + 3.1 * Math.min(1, Math.max(0, (t - seconds * 0.25) / (seconds * 0.5)));
        for (const a of agents) { a.accel = (speed - a.speed) / dt; a.speed = speed; a.z -= speed * dt; }
        const shot: CameraShot = { name: '', eye: angle === 'side' ? [6.4, 1.25, -0.2] : [2.6, 0.35, -1.9], target: angle === 'side' ? [0, 0.93, -0.2] : [0, 0.55, 0], fov: angle === 'side' ? 28 : 34, follow: true, focus: [0, 0] };
        view.aim(shot, 0, agents[0].z); view.update(dt, agents);
      };
      draw = () => view.render();
    },
    advance(frames: number, dt: number) { for (let i = 0; i < frames; i++) step(dt); },
    picture() { draw(); return canvas.toDataURL('image/jpeg', 0.93); },
  });
}
