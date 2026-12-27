import * as THREE from 'three';
import { createStats } from '../render/stats';

/** Flat ground, one sun and a camera, for looking at players on their own. */
export function stage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x9fb4c8);
  const stats = createStats(renderer);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x55704a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1dd, 3);
  sun.position.set(-14, 22, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 });
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4c7a3a, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  return { renderer, stats, scene, camera, draw() { stats.begin(); renderer.render(scene, camera); } };
}
