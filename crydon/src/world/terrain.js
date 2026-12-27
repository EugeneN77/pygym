import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { fbm, smooth, lerp } from '../core/rng.js';

/** Fixed site plan derived from the config; every module places things through this. */
export function sitePlan() {
  const c = CONFIG.cathedral, k = CONFIG.courtyard;
  const front = -10, end = front - c.bays * c.bayLength;
  return {
    floorY: 1.6, stepTop: 2.2, stepRun: 0.75, stepRise: 0.2, stepHalf: 13,
    naveStart: front, naveEnd: end, aisleX: c.naveHalf + c.aisleWidth, towerX: c.naveHalf + 7, towerSize: 11,
    court: { x: k.halfWidth, z0: 9, z1: 9 + k.length }, water: -k.basinDepth + CONFIG.water.floodDepth, basin: -k.basinDepth,
  };
}

export function makeHeight(seed, S) {
  const o = (seed % 1000) * 1.37, k = S.court, zc = (k.z0 + k.z1) / 2, hz = (k.z1 - k.z0) / 2;
  return (x, z) => {
    const n = fbm(x * 0.06 + o, z * 0.06, 3.1, 4), d = Math.min(k.x - Math.abs(x), hz - Math.abs(z - zc));
    // jungle floor: rolling ground that climbs away from the ruin and hides the horizon
    const r = Math.hypot(x * 1.05, z + 10), far = smooth(62, 210, r);
    let out = 0.35 + n * 1.3 + far * (10 + 16 * fbm(x * 0.012 + o, z * 0.012, 7, 3) + 6 * far);
    const inC = smooth(S.aisleX + 9, S.aisleX + 4, Math.abs(x)) * smooth(S.naveEnd - 18, S.naveEnd - 12, z) * smooth(6, 2, z);
    out = lerp(out, 0.1 + n * 0.25, inC);
    const b = smooth(-1.5, 3.5, d);
    // processional causeway: hovers around the flood line so water breaks it into islands
    const cause = smooth(5.6, 3.2, Math.abs(x + fbm(z * 0.05, 9.1 + o) * 2.2));
    const floor = lerp(S.basin + 0.10 + n * 0.34, S.water + 0.05 + fbm(x * 0.35, z * 0.3 + o, 2, 3) * 0.24, cause);
    return lerp(out, floor, b);
  };
}

export function buildTerrain(height, material) {
  // Cubic warp packs most vertices around the courtyard while still reaching 330 m out
  const N = 190, R = 330, warp = (t) => R * (0.24 * t + 0.76 * t * t * t);
  const pos = new Float32Array((N + 1) ** 2 * 3), uv = new Float32Array((N + 1) ** 2 * 2), col = new Float32Array((N + 1) ** 2 * 3).fill(1), idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = warp((i / N) * 2 - 1), z = warp((j / N) * 2 - 1) + 20;
    pos[k * 3] = x; pos[k * 3 + 1] = height(x, z); pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = z;
    if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.name = 'terrain'; return m;
}

/** Bed heights under the flood, so the water shader knows its own depth everywhere. */
export function bedTexture(height, S, res = 256) {
  const k = S.court, data = new Float32Array(res * res), pad = 4;
  const x0 = -k.x - pad, w = (k.x + pad) * 2, z0 = k.z0 - pad - 3, h = k.z1 - k.z0 + pad * 2 + 3;
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) data[j * res + i] = height(x0 + ((i + 0.5) / res) * w, z0 + ((j + 0.5) / res) * h);
  const t = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true;
  return { tex: t, rect: new THREE.Vector4(x0, z0, w, h) };
}
