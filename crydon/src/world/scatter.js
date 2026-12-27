import * as THREE from 'three';

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _e = new THREE.Vector3(), _d = new THREE.Vector3();

/** Solid masses used as software occluders: [minX, minY, minZ, maxX, maxY, maxZ]. */
export const occluders = [];
function blocked(px, py, pz) {
  _d.set(px - _e.x, py - _e.y, pz - _e.z);
  for (const b of occluders) {
    let t0 = 0, t1 = 0.98;
    for (let a = 0; a < 3; a++) {
      const o = _e.getComponent(a), d = _d.getComponent(a), inv = 1 / (Math.abs(d) < 1e-6 ? 1e-6 : d);
      let n = (b[a] - o) * inv, f = (b[a + 3] - o) * inv; if (n > f) [n, f] = [f, n];
      if (n > t0) t0 = n; if (f < t1) t1 = f; if (t0 > t1) break;
    }
    if (t0 < t1 && t0 > 0) return true;
  }
  return false;
}

/**
 * Instanced population with per-instance frustum culling, occlusion culling against the
 * cathedral's bulk, and distance-based LOD. Surviving matrices are compacted into one
 * InstancedMesh per LOD part, so a forest costs a handful of draw calls.
 */
export class Scatter {
  /** lods: [{ parts: [[geometry, material], ...], dist, shadow }] ordered near -> far */
  constructor(name, matrices, radius, lods, { occlude = true, cast = true, height = 0 } = {}) {
    this.n = matrices.length; this.occlude = occlude; this.src = new Float32Array(this.n * 16); this.sph = new Float32Array(this.n * 4);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    matrices.forEach((m, i) => { m.toArray(this.src, i * 16); m.decompose(p, q, s); const k = Math.max(s.x, s.y, s.z); this.sph.set([p.x, p.y + height * s.y, p.z, radius * k], i * 4); });
    this.group = new THREE.Group(); this.group.name = name;
    this.lods = lods.map((l) => ({ dist: l.dist, count: 0, meshes: l.parts.map(([g, m]) => {
      const im = new THREE.InstancedMesh(g, m, Math.max(1, this.n)); im.frustumCulled = false; im.castShadow = cast && l.shadow !== false; im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = `${name}`; this.group.add(im); return im; }) }));
  }
  /** Put every instance in one LOD: used while baking the static shadow and rain maps. */
  showAll(level = 0) { level = Math.min(level, this.lods.length - 1); this.lods.forEach((l, i) => { for (const m of l.meshes) { m.instanceMatrix.array.set(this.src); this.commit(m, i === level ? this.n : 0); } }); }
  commit(m, n) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; } }
  update(camera, scale = 1) {
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m); _e.setFromMatrixPosition(camera.matrixWorld);
    const L = this.lods, last = L[L.length - 1].dist * scale, P = _f.planes; for (const l of L) l.count = 0;
    outer: for (let i = 0; i < this.n; i++) {
      const x = this.sph[i * 4], y = this.sph[i * 4 + 1], z = this.sph[i * 4 + 2], r = this.sph[i * 4 + 3];
      const d = Math.hypot(x - _e.x, y - _e.y, z - _e.z) - r * 0.5; if (d > last) continue;
      // the top plane (index 3) is skipped so tall things still appear in the water's reflection
      for (let k = 0; k < 6; k++) { if (k === 3) continue; const n = P[k].normal; if (n.x * x + n.y * y + n.z * z + P[k].constant < -r) continue outer; }
      if (this.occlude && d > 14) { const rx = -(z - _e.z), rz = x - _e.x, l = Math.hypot(rx, rz) || 1, w = r * 0.8; if (blocked(x, y + r * 0.8, z) && blocked(x + rx / l * w, y, z + rz / l * w) && blocked(x - rx / l * w, y, z - rz / l * w)) continue; }
      let k = 0; while (d > L[k].dist * scale) k++;
      const lod = L[k], o = lod.count++ * 16, a = lod.meshes[0].instanceMatrix.array; for (let j = 0; j < 16; j++) a[o + j] = this.src[i * 16 + j];
    }
    for (const l of L) l.meshes.forEach((m, i) => { if (i && l.count) m.instanceMatrix.array.set(l.meshes[0].instanceMatrix.array.subarray(0, l.count * 16)); this.commit(m, l.count); });
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _k = new THREE.Vector3(), _eu = new THREE.Euler();
export const place = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => {
  _k.set(...(typeof s === 'number' ? [s, s, s] : s)); return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_eu.set(rx, ry, rz, 'YXZ')), _k);
};
