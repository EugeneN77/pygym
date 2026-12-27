import * as THREE from 'three';
import { Animator, type AgentState } from '../anim/animator';
import { loadAssets } from '../assets';
import { createRng } from '../core/rng';
import { hooks } from '../debug';
import { pickLevels } from '../render/levels';
import { PlayerRenderer, type PlayerLook } from '../render/players';
import { createStats } from '../render/stats';

/** Thirty players on flat ground, stepped by hand. Used by tests/browser/players.cjs. */
export async function playersScene(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  const count = Number(query.get('count') ?? 30), nearCap = Number(query.get('near') ?? 6);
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

  const { players: pack, clips, textures } = await loadAssets();
  const players = new PlayerRenderer(pack, textures, count), animator = new Animator(clips, pack, count, 27), rng = createRng(27);
  scene.add(players.group);
  const looks: PlayerLook[] = Array.from({ length: count }, (_, i) => ({
    build: i % 6, team: (i % 2) as 0 | 1, number: i % 15 + 1, skin: (Math.floor(i / 2) % 4) as 0 | 1 | 2 | 3, hairColor: [0x1a120c, 0x3b2616, 0x6b4a2a][i % 3], bald: i % 7 === 3,
  }));
  players.setLooks(looks);
  const agents: AgentState[] = Array.from({ length: count }, (_, i) => ({
    x: ((i % 6) - 2.5) * (2.2 + Math.floor(i / 6) * 0.8), z: 4 - Math.floor(i / 6) * 9, heading: rng.range(-0.5, 0.5) + (i % 2 ? Math.PI : 0),
    speed: 0, turnRate: 0, accel: 0, level: 1, build: looks[i].build,
  }));
  const speeds = agents.map((_, i) => [0, 1.5, 3, 4.5, 5.5][i % 5]);
  const distances = new Float32Array(count), priority = new Uint8Array(count), levels = new Uint8Array(count).fill(1), next = new Uint8Array(count);
  priority[8] = 1;

  const aim = (z: number) => { camera.position.set(0, 3.2, z); camera.lookAt(0, 0.6, z - 14); camera.updateMatrixWorld(); };
  aim(14);

  const frame = (dt: number) => {
    agents.forEach((a, i) => {
      a.turnRate = speeds[i] > 0 ? 1.6 : 0; a.speed = speeds[i] * 0.7; a.heading += a.turnRate * dt;
      a.x += Math.sin(a.heading) * a.speed * dt; a.z -= Math.cos(a.heading) * a.speed * dt;
      distances[i] = Math.hypot(a.x - camera.position.x, a.z - camera.position.z);
    });
    pickLevels(distances, priority, nearCap, levels, next); levels.set(next);
    agents.forEach((a, i) => { a.level = levels[i] as 0 | 1 | 2; });
    animator.update(dt, agents);
    players.update(animator.pose, levels, dt, camera);
  };
  const draw = () => { stats.begin(); renderer.render(scene, camera); };

  Object.assign(hooks, {
    step(n: number) { for (let i = 0; i < n; i++) frame(1 / 60); draw(); },
    show(on: boolean) { players.group.visible = on; },
    stats: stats.read,
    triangles: () => players.triangles,
    smooth() {
      const gl = renderer.getContext();
      return renderer.info.programs!.every(p => !gl.getShaderSource(p.fragmentShader)!.includes('#define FLAT_SHADED'));
    },
    boxes() {
      const p = new THREE.Vector3(), joint = new Float32Array(3);
      return agents.map((_, i) => {
        animator.jointWorld(i, 0, joint);
        const at = (dx: number, y: number) => { p.set(joint[0] + dx, y, joint[2]).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
        const [left, top] = at(-0.3, 1.7), [right, bottom] = at(0.3, 0.05);
        return { i, left, top, right, bottom };
      });
    },
    sweep() {
      let calls = 0, fades = 0;
      for (let k = 0; k < 24; k++) {
        aim(14 - k * 1.2); for (let i = 0; i < 6; i++) frame(1 / 60);
        fades += players.fading;
        draw(); calls = Math.max(calls, stats.read().calls);
      }
      return { calls, fades };
    },
    look(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number) {
      camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld();
      for (let i = 0; i < 40; i++) frame(1 / 60);
      draw();
    },
  });
}
