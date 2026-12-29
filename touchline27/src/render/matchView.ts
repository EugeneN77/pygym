import * as THREE from 'three';
import { Animator, type AgentState } from '../anim/animator';
import type { Assets } from '../assets';
import { LIGHT, type Weather } from '../config/light';
import type { QualityPreset } from '../config/quality';
import type { CameraShot } from '../config/shots';
import type { Kit, Nation } from '../config/nations';
import { stadium as stadiumConfig } from '../config/stadium';
import { hypot } from '../core/math';
import type { Posed } from '../game/footage';
import { createCrowd } from '../world/crowd';
import { createPitch } from '../world/pitch';
import { buildStadium } from '../world/stadium';
import { planStadium } from '../world/stadiumPlan';
import { contrast, kitsFor } from './kits';
import { GroundShadows } from './groundShadows';
import { pickLevels } from './levels';
import { createLighting } from './lighting';
import type { MatchCamera } from './matchCamera';
import { PlayerRenderer, type PlayerLook } from './players';
import { createPost } from './post';
import { createWeather } from './weather';

export interface MatchOptions { weather: Weather; quality: QualityPreset; players: number; seed: number }
export type MatchView = ReturnType<typeof createMatchView>;

/** Whichever of its colours a side is known by on a dark screen. */
const onDark = ({ shirt, accent }: Kit): string => contrast(shirt, '#0e2a4a') >= 1.6 ? shirt : accent;

/** Everything on screen for one match: stadium, pitch, crowd, players, light, weather and effects. */
export function createMatchView(renderer: THREE.WebGLRenderer, assets: Assets, { weather, quality, players: count, seed }: MatchOptions) {
  const look = LIGHT[weather], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.15, 1400);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;

  const plan = planStadium(seed, stadiumConfig), stadium = buildStadium(plan), crowd = createCrowd(plan, quality.crowd, seed, assets.spectators), pitch = createPitch(seed, quality);
  scene.add(stadium.group, crowd.group, pitch.mesh);
  stadium.setLights(look.boards, look.lamps, look.stands); crowd.setLight(look.stands);
  const lighting = createLighting(scene, renderer, plan, weather, quality);
  const effects = createWeather(scene, weather, stadium.lamps, quality);
  pitch.setWet(effects.wet);

  const animator = new Animator(assets.clips, assets.moves, assets.players, count, seed), players = new PlayerRenderer(assets.players, assets.textures, count, quality.allShadows);
  players.setWet(effects.wet);
  const marks = new GroundShadows(count, plan, weather);
  scene.add(players.group, marks.mesh);
  const post = createPost(renderer, scene, camera, quality, look);

  const distance = new Float32Array(count), priority = new Uint8Array(count), levels = new Uint8Array(count).fill(1), next = new Uint8Array(count);
  const focus = new THREE.Vector3(), target = new THREE.Vector3();
  let time = 0, used = count, theirs = levels, sides = '';
  const pick = (agents: readonly { x: number; z: number }[]): Uint8Array => {
    for (let i = used; i < count; i++) distance[i] = Infinity;
    for (let i = 0; i < used; i++) distance[i] = hypot(agents[i].x - camera.position.x, camera.position.y - 1, agents[i].z - camera.position.z);
    pickLevels(distance, priority, quality.nearPlayers, levels, next); levels.set(next); return theirs;
  };
  const present = (dt: number, from: Posed, coarse?: Uint8Array): void => {
    time += dt; if (coarse) for (let i = 0; i < used; i++) levels[i] = Math.max(levels[i], coarse[i]);
    players.update(from.pose, levels, dt, camera); marks.update(from);
    crowd.update(time); pitch.update(time); effects.update(dt, camera); lighting.update(focus);
  };

  return {
    scene, camera, animator, players, pitch, plan, crowd,
    /** Who plays. There may be fewer of them than there is room for. */
    setLooks(looks: readonly PlayerLook[]) { used = Math.min(count, looks.length); theirs = levels.subarray(0, used); players.setLooks(looks); },
    /** Which countries play: their kits, their supporters and the big screen. */
    setSides(us: Nation, them: Nation) {
      if (sides === us + them) return; sides = us + them; const kits = kitsFor(us, them);
      players.setKits(kits); crowd.setSides(kits); stadium.setSides([us, them].map((code, i) => ({ code, colour: onDark(kits[i]) })));
    },
    /** Players who must stay sharp, such as the ball carrier. */
    setPriority(player: number, value: number) { priority[player] = value; },
    /** `stretch` says how many times wider the screen is than the picture. */
    setSize(width: number, height: number, stretch = 1) { camera.aspect = width / height; camera.updateProjectionMatrix(); post.setSize(width, height, stretch); },
    setScale(scale: number) { post.setScale(scale); },
    setMood(mood: number) { crowd.setMood(mood); },
    /** Frames the play. `x` and `z` are the ball carrier's place. */
    aim(shot: CameraShot, x: number, z: number) {
      const ox = shot.follow ? x : 0, oz = shot.follow ? z : 0;
      camera.position.set(shot.eye[0] + ox, shot.eye[1], shot.eye[2] + oz);
      target.set(shot.target[0] + ox, shot.target[1], shot.target[2] + oz);
      if (camera.fov !== shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
      camera.lookAt(target); camera.updateMatrixWorld();
      focus.set(shot.focus[0] + ox, 0, shot.focus[1] + oz);
    },
    /** Looks through the camera of the match. Move that on first. */
    follow({ eye, target: at, fov, focus: sharp }: Pick<MatchCamera, 'eye' | 'target' | 'fov' | 'focus'>) {
      camera.position.copy(eye); target.copy(at);
      if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.lookAt(target); camera.updateMatrixWorld(); focus.copy(sharp);
    },
    /** Moves players, crowd and rain on by `dt` seconds. Aim the camera first. */
    update(dt: number, agents: readonly AgentState[]) { pick(agents); for (let i = 0; i < count; i++) agents[i].level = levels[i] as 0 | 1 | 2; animator.update(dt, agents); present(dt, animator); },
    /** The same in two parts, for whoever moves the players in between: the level at which each of them is drawn, none of whom may be worked out more coarsely, and then the picture. */
    choose(agents: readonly { x: number; z: number }[]): Uint8Array { return pick(agents); },
    /** `coarse` says how coarsely each of them was worked out, if that was at another time. Nobody is drawn more finely. */
    present(dt: number, from: Posed, coarse?: Uint8Array) { present(dt, from, coarse); },
    render() { post.render(); },
    dispose() { for (const part of [post, marks, players, effects, lighting, pitch, crowd, stadium]) part.dispose(); },
  };
}
