import * as THREE from 'three';
import { expect, test } from 'vitest';
import { BONES } from '../../src/anim/skeleton';
import { PlayerRenderer } from '../../src/render/players';
import type { PlayerTextures } from '../../src/render/textures';
import { players } from './helpers/run';
import { looksOfMatch } from './helpers/variety';

const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1), pose = new Float32Array(30 * BONES.length * 12);

/** Thirty players at the middle of the pitch, all of them near and then all of them further off, while the camera goes from one place to the other within one picture. What is drawn right after it, and how many are part-way. */
function after(to: [number, number, number]) {
  const shown = new PlayerRenderer(players, new Proxy({}, { get: () => nothing }) as PlayerTextures, 30), camera = new THREE.PerspectiveCamera(40, 2, 0.1, 500);
  const picture = (x: number, y: number, z: number, level: number, dt = 1 / 60): void => { camera.position.set(x, y, z); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); shown.update(pose, new Uint8Array(30).fill(level), dt, camera); };
  shown.setLooks(looksOfMatch(1, 'fifteens')); picture(0, 5, 20, 2); picture(...to, 1); const { fading, triangles } = shown; for (let i = 0; i < 30; i++) picture(...to, 1); const settled = shown.triangles; shown.dispose();
  return { fading, triangles, settled };
}

test('after a cut nobody is drawn twice', () => {
  for (const to of [[-10, 13, 49], [0, 5, -20], [6, 5, 19]] as [number, number, number][]) { const { fading, triangles, settled } = after(to); expect(fading).toBe(0); expect(triangles).toBe(settled); }
});
test('while the camera follows play, a change of detail is blended', () => {
  // Half a metre in a sixtieth of a second is a camera after a long kick.
  const { fading, triangles, settled } = after([0.3, 5, 20.4]); expect(fading).toBe(30); expect(triangles).toBeGreaterThan(settled);
});
