import * as THREE from 'three';
import { newAgent, type AgentState } from '../anim/animator';
import { loadFalls } from '../anim/falls';
import { loadAssets } from '../assets';
import type { FrameCost } from '../bench/runner';
import { createStage } from '../bench/stage';
import { createGround } from '../game/ground';
import { createMatchPicture } from '../game/picture';
import { createSession } from '../game/session';
import { IDLE } from '../sim/match';
import type { MatchSetup } from '../sim/types';
import { bot } from './bot';
import type { Weather } from '../config/match';
import { LAWS } from '../config/laws';
import { QUALITY } from '../config/quality';
import { SHOTS, type CameraShot } from '../config/shots';
import { hooks } from '../debug';
import { createBall } from '../render/ball';
import { createMatchView } from '../render/matchView';
import { filmOf, type Film } from './films';
import { FOV, VIEWS } from './moves';
import { sampleLooks } from './shots';
import { Show, type Actor } from './show';

/** Scenes stepped by hand for tests/browser/clip.cjs, so that a slow computer still records smooth video. */
export async function clipScene(canvas: HTMLCanvasElement): Promise<void> {
  await Promise.all([document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]);
  const assets = await loadAssets();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false });
  let step: (dt: number) => void = () => {}, draw: () => void = () => {}, label = '';
  const paper = document.createElement('canvas').getContext('2d')!;
  Object.assign(hooks, {
    /** The phone test's own play and camera. */
    match(weather: Weather, shot: keyof typeof SHOTS) {
      const stage = createStage(renderer, assets, null, false), cost: FrameCost = { animMs: 0, drawMs: 0 };
      stage.build({ preset: 'high', players: 30, weather });
      step = dt => stage.update(dt, SHOTS[shot], 1, cost); draw = () => stage.draw();
    },
    /** A real match with an average person at the controls, from `from` seconds on. */
    async play(seed: number, from: number, weather: Weather = 'floodlit', more: Partial<MatchSetup> = {}) {
      const setup: MatchSetup = { seed, minutes: 3, difficulty: 'medium', nation: 'RSA', userKicks: true, autoplay: false, ...more };
      const picture = createMatchPicture(createGround(renderer, assets, { weather, quality: 'high', players: LAWS[more.format ?? 'sevens'].perSide * 2 }).view, assets, await loadFalls(assets.players), setup, weather);
      const session = createSession({ setup, picture, input: () => ({ ...IDLE, ...bot(session.match) }) }); hooks.session = session; hooks.picture_ = picture;
      while (session.match.state.time < from) session.frame(1 / 60);
      step = dt => session.frame(dt); draw = () => picture.draw();
    },
    /** Three players from the side, going from a jog to a run. */
    side(weather: Weather, seconds: number, angle: 'side' | 'low' = 'side') {
      const view = createMatchView(renderer, assets, { weather, quality: QUALITY.high, players: 3, seed: 27 }), looks = sampleLooks(3, 31); view.setSides('RSA', 'NZL');
      looks.forEach((l, i) => { l.team = (i === 1 ? 1 : 0); l.build = [2, 4, 1][i]; l.number = [12, 4, 9][i]; });
      view.setLooks(looks); view.setSize(innerWidth, innerHeight);
      const agents: AgentState[] = [0, 1, 2].map(i => newAgent({ x: -i * 1.7, z: i * 1.5 - 1.5, speed: 2.4, build: looks[i].build }));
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
    /** One of the films in films.ts, `dt` seconds a picture. Returns how many pictures it has. */
    async movement(name: Film, dt: number) {
      const scenes = filmOf(name, assets.moves), most = Math.max(...scenes.map(s => s.cast.actors.length)), show = new Show(assets.players, assets.clips, assets.moves, await loadFalls(assets.players)), ball = createBall();
      const view = createMatchView(renderer, assets, { weather: 'clear', quality: QUALITY.high, players: most, seed: 27 }); view.setSize(innerWidth, innerHeight); view.scene.add(ball.mesh); view.setSides('RSA', 'NZL');
      const long = scenes.map(s => Math.round((s.to - s.from) / dt)); let scene = -1, left = 0;
      const begin = (n: number): void => {
        // Nobody else is in the picture.
        const { cast, from } = scenes[scene = n], actors = Array.from({ length: most }, (_, i): Actor => cast.actors[i] ?? { state: { x: 30 + i, z: 40 } });
        view.setLooks(sampleLooks(most, 31).map((l, i) => ({ ...l, build: actors[i].state?.build ?? 3, team: actors[i].team ?? 0, number: actors[i].number ?? 9 + i, bald: false })));
        show.begin(actors); while (show.time < from - 1e-6) show.advance(1 / 60);
        left = long[n]; label = scenes[n].label;
      };
      step = d => {
        if (left === 0) begin(scene + 1); else show.advance(d);
        left--;
        const { centre = [0, 0.95, 0], radius = 1.25 } = scenes[scene].cast, way = VIEWS[scenes[scene].view], far = radius / Math.sin(FOV / 2 * Math.PI / 180) / Math.hypot(...way), [a] = show.agents;
        view.aim({ name: '', eye: [centre[0] + way[0] * far, Math.max(0.3, centre[1] + way[1] * far), centre[2] + way[2] * far], target: centre, fov: FOV, follow: true, focus: [centre[0], centre[2]] }, a.x, a.z);
        ball.mesh.visible = show.hasBall; if (show.hasBall) ball.place(show.ball, show.ball.subarray(3));
        view.choose(show.agents); view.present(d, show.animator);
      };
      draw = () => view.render();
      return long.reduce((sum, n) => sum + n, 0);
    },
    advance(frames: number, dt: number) { for (let i = 0; i < frames; i++) step(dt); },
    picture() {
      draw();
      if (!label) return canvas.toDataURL('image/jpeg', 0.93);
      const { width, height } = Object.assign(paper.canvas, { width: canvas.width, height: canvas.height });
      paper.drawImage(canvas, 0, 0); paper.font = `700 ${Math.round(height / 22)}px Barlow`; paper.fillStyle = '#fff'; paper.shadowColor = '#000a'; paper.shadowBlur = height / 120;
      paper.fillText(label, width / 40, height / 14);
      return paper.canvas.toDataURL('image/jpeg', 0.93);
    },
  });
}
