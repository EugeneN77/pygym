import * as THREE from 'three';
import { stadium as stadiumConfig } from '../config/stadium';
import { QUALITY, type QualityName } from '../config/quality';
import { hooks } from '../debug';
import { createStats } from '../render/stats';
import { kitsFor } from '../render/kits';
import { loadSpectators } from '../render/textures';
import { createCrowd } from '../world/crowd';
import { createPitch } from '../world/pitch';
import type { ReactionKind } from '../world/reactions';
import { buildStadium } from '../world/stadium';
import { planStadium } from '../world/stadiumPlan';

/** Pitch, stadium and crowd under plain light, for looking at the building work alone. */
export async function worldScene(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  const seed = Number(query.get('seed') ?? 27), quality = QUALITY[(query.get('quality') ?? 'high') as QualityName];
  await document.fonts.load('700 100px Barlow'); await document.fonts.load('500 40px Barlow');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), stats = createStats(renderer);
  renderer.setSize(innerWidth, innerHeight, false); renderer.setClearColor(0x9db8d4);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 600);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x55704a, 2));
  const sun = new THREE.DirectionalLight(0xfff1dd, 3); sun.position.set(-40, 60, 30); scene.add(sun);
  const plan = planStadium(seed, stadiumConfig), stadium = buildStadium(plan), crowd = createCrowd(plan, quality.crowd, seed, await loadSpectators()), pitch = createPitch(seed, quality); crowd.setSides(kitsFor('RSA', 'NZL'));
  scene.add(stadium.group, crowd.group, pitch.mesh);
  hooks.view = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, wet = 0, mood = 0.2, at = 1.3) => {
    camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
    pitch.setWet(wet); crowd.setMood(mood); crowd.update(at); pitch.update(1.3);
    stats.begin(); renderer.render(scene, camera);
    return stats.read();
  };
  /** Something happens at second 0. */
  hooks.react = (kind: ReactionKind, x: number, z: number, team: 0 | 1) => { crowd.update(0); crowd.react(kind, x, z, team); };
}
