/** Soft cloudy noise, worked out once. */
import * as THREE from 'three';
import type { Rng } from '../core/rng';

/** Three independent layers of soft cloudy noise that tile. */
export function cloudTexture(rng: Rng, size = 256): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4).fill(255);
  for (let c = 0; c < 3; c++) {
    const sum = new Float32Array(size * size);
    for (const [cells, weight] of [[4, 0.5], [9, 0.28], [21, 0.15], [47, 0.07]]) {
      const grid = Float32Array.from({ length: cells * cells }, () => rng.next());
      const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)], ease = (t: number) => t * t * (3 - 2 * t);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells, gy = (y / size) * cells, ix = Math.floor(gx), iy = Math.floor(gy), fx = ease(gx - ix), fy = ease(gy - iy);
        const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx, low = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
        sum[y * size + x] += weight * (top * (1 - fy) + low * fy);
      }
    }
    // Stretch to the full range so that thresholds mean the same for every seed.
    const sorted = sum.slice().sort(), lo = sorted[Math.floor(sorted.length * 0.01)], hi = sorted[Math.floor(sorted.length * 0.99)];
    for (let i = 0; i < sum.length; i++) out[i * 4 + c] = Math.max(0, Math.min(255, ((sum[i] - lo) / (hi - lo)) * 255));
  }
  return repeating(out, size);
}

/** A texture that goes on in every direction. */
export function repeating(data: Uint8Array, size: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
