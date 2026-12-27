import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { U } from '../render/materials.js';
import { clamp, TAU } from '../core/rng.js';

const _m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), q = new THREE.Quaternion();

/**
 * Cape = Verlet particle grid -> one bone per particle -> smooth skinned sheet.
 * Row 0 is pinned to the shoulders; every other particle integrates gravity and
 * aerodynamic drag, then distance constraints (structural, shear, bend) and collision
 * against capsules on the body are projected a few times per fixed sub-step.
 */
export class Cape {
  constructor(sk, mat, scene) {
    const C = CONFIG.cape, k = CONFIG.hero.height / 1.96; this.sk = sk; this.nc = C.columns; this.nr = C.rows; this.n = this.nc * this.nr; this.k = k; this.acc = 0; this.t = 0;
    this.p = new Float32Array(this.n * 3); this.o = new Float32Array(this.n * 3); this.f = new Float32Array(this.n * 3); this.pinPrev = new Float32Array(this.nc * 3); this.links = [];
    const chest = sk.bone('chest'); this.chest = chest; this.pins = [];
    const rest = []; for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) { const u = c / (this.nc - 1) - 0.5, v = r / (this.nr - 1), w = C.width * (0.62 + (C.flare - 0.62) * Math.pow(v, 0.85) * 0.72); rest.push(new THREE.Vector3(u * w * k, -v * C.length * k * (1 - 0.10 * Math.abs(u) * 2), 0)); }
    // collar line wraps the back of the shoulders, in chest space
    for (let c = 0; c < this.nc; c++) { const a = (c / (this.nc - 1) - 0.5) * 2.5; this.pins.push(new THREE.Vector3(Math.sin(a) * 0.215 * k, (0.150 + 0.030 * Math.cos(a)) * k, (-0.060 - Math.cos(a) * 0.150) * k)); }
    this.rest = rest; const link = (a, b, s) => this.links.push([a, b, rest[a].distanceTo(rest[b]), s]);
    for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) { const i = r * this.nc + c; if (r) link(i - this.nc, i, 1); if (c && r) link(i - 1, i, 1); if (r && c) { link(i - this.nc - 1, i, 0.45); link(i - this.nc, i - 1, 0.45); } if (r > 1) link(i - 2 * this.nc, i, C.bend); if (c > 1 && r) link(i - 2, i, C.bend); }
    // capsules: [bone A, bone B, radius, offset z]; the hero's own armour, slightly inflated
    this.caps = [['hips', 'chest', 0.185, -0.005], ['chest', 'neck', 0.175, -0.01], ['thighL', 'shinL', 0.115, 0], ['thighR', 'shinR', 0.115, 0], ['shinL', 'footL', 0.095, 0], ['shinR', 'footR', 0.095, 0], ['upperArmL', 'foreArmL', 0.088, 0], ['upperArmR', 'foreArmR', 0.088, 0], ['foreArmL', 'handL', 0.075, 0], ['foreArmR', 'handR', 0.075, 0], ['neck', 'head', 0.12, 0]].map(([a, b, r, z]) => ({ a: sk.bone(a), b: sk.bone(b), r: r * k, z: z * k, A: new THREE.Vector3(), B: new THREE.Vector3(), A0: new THREE.Vector3(), B0: new THREE.Vector3(), A1: new THREE.Vector3(), B1: new THREE.Vector3() })); this.fresh = true;

    this.bones = rest.map((p, i) => { const b = new THREE.Bone(); b.name = `cape_${Math.floor(i / this.nc)}_${i % this.nc}`; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.matrixWorld.makeTranslation(p.x, p.y, p.z); return b; });
    this.skeleton = new THREE.Skeleton(this.bones, rest.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    // visual sheet: 4x finer than the simulation, bilinear weights to the four nearest bones
    const sub = 4, W = (this.nc - 1) * sub, H = (this.nr - 1) * sub, pos = [], nrm = [], uv = [], col = [], si = [], sw = [], hem = [], mt = [], idx = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const gx = i / sub, gy = j / sub, c = Math.min(Math.floor(gx), this.nc - 2), r = Math.min(Math.floor(gy), this.nr - 2), u = gx - c, v = gy - r, a = r * this.nc + c, L = (s) => rest[a + s], w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]; const p = new THREE.Vector3(); [0, 1, this.nc, this.nc + 1].forEach((s, m) => p.addScaledVector(L(s), w[m]));
      // pleats sewn in at the collar: they open toward the hem and give the light something to catch
      const pu = i / W, pv = j / H, amp = (0.010 + 0.020 * pv) * k, ph = pu * TAU * 5.5 + 0.6 * Math.sin(pu * 9), slope = (amp * TAU * 5.5) / (C.width * (0.62 + 0.7 * pv) * k); p.z += Math.cos(ph) * amp; const nl = Math.hypot(1, slope * Math.sin(ph));
      pos.push(p.x, p.y, p.z); nrm.push(-slope * Math.sin(ph) / nl, 0, -1 / nl); uv.push(p.x * 1.4, p.y * 1.4); const t = j / H, s = (1 - 0.38 * t) * (0.82 - 0.26 * Math.cos(ph)); col.push(0.40 * s, 0.034 * s + 0.012 * t, 0.024 * s + 0.010 * t); si.push(a, a + 1, a + this.nc, a + this.nc + 1); sw.push(...w); hem.push(t); mt.push(1, 1); if (i < W && j < H) { const e = j * (W + 1) + i; idx.push(e, e + 1, e + W + 2, e, e + W + 2, e + W + 1); } }
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uv, 2], ['color', col, 3], ['skinWeight', sw, 4], ['aHem', hem, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setIndex(idx);
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bind(this.skeleton, new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = 'crydon:cape'; scene.add(this.mesh);
  }
  pin(c, out) { return out.copy(this.pins[c]).applyMatrix4(this.chest.matrixWorld); }
  /** Drop the cloth straight down from the shoulders (spawn, teleport). */
  reset() { const back = new THREE.Vector3(0, 0, -1).transformDirection(this.chest.matrixWorld); back.y = 0; for (let c = 0; c < this.nc; c++) { this.pin(c, P); this.pinPrev.set([P.x, P.y, P.z], c * 3); for (let r = 0; r < this.nr; r++) { const i = r * this.nc + c, d = this.rest[c].y - this.rest[i].y, s = 0.10 * r / this.nr + 0.05; this.p.set([P.x + back.x * s, P.y - d, P.z + back.z * s], i * 3); } } this.o.set(this.p); this.fresh = true; }

  update(dt, groundAt) {
    const C = CONFIG.cape, h = C.substep, p = this.p, o = this.o; this.pin(3, P); if (Math.hypot(P.x - this.pinPrev[9], P.y - this.pinPrev[10], P.z - this.pinPrev[11]) > 1.6) this.reset();
    this.acc = Math.min(this.acc + dt, 0.05); const steps = Math.floor(this.acc / h); this.acc -= steps * h; if (steps) {
      const from = this.pinPrev.slice(), to = new Float32Array(this.nc * 3); for (let c = 0; c < this.nc; c++) { this.pin(c, P); to.set([P.x, P.y, P.z], c * 3); }
      for (const k of this.caps) { k.A0.copy(k.A1); k.B0.copy(k.B1); k.A1.set(0, 0, k.z).applyMatrix4(k.a.matrixWorld); k.B1.set(0, 0, k.z).applyMatrix4(k.b.matrixWorld); if (this.fresh) { k.A0.copy(k.A1); k.B0.copy(k.B1); } } this.fresh = false;
      // the body shelters the cloth: wind from behind presses it to the back instead of wrapping it
      // round the chest. A soft plane through the shoulders enforces that while the hero is upright.
      const e = this.chest.matrixWorld.elements, L = Math.hypot(e[8], e[10]) || 1; this.front = { x: e[8] / L, z: e[10] / L, d: 0, w: clamp(e[5] * 2.2 - 0.6) }; this.front.d = (e[12] * e[8] + e[14] * e[10]) / L;
      this.floor = groundAt ? groundAt(P.x, P.z) : -99; for (let s = 1; s <= steps; s++) this.step(h, from, to, s / steps); this.pinPrev.set(to); }
    this.pose();
  }
  step(h, from, to, a) {
    const C = CONFIG.cape, nc = this.nc, p = this.p, o = this.o, w = U.uWind.value; this.t += h; const gust = 1 + 0.35 * Math.sin(this.t * 3.1) + 0.25 * Math.sin(this.t * 7.7);
    for (let c = 0; c < nc * 3; c++) { p[c] = o[c] = from[c] + (to[c] - from[c]) * a; }
    for (const k of this.caps) { k.A.lerpVectors(k.A0, k.A1, a); k.B.lerpVectors(k.B0, k.B1, a); }   // limbs sweep through the sub-steps too, so a fast arm cannot jump past the cloth
    const F = this.front, push = Math.max(0, (w.x * F.x + w.y * F.z) * w.z * 0.42 * gust) * 0.8 * F.w, wx = w.x * w.z * 0.42 * gust - F.x * push, wz = w.y * w.z * 0.42 * gust - F.z * push;
    for (let i = nc; i < this.n; i++) { const k = i * 3, c = i % nc, r = (i / nc) | 0, l = (c ? i - 1 : i) * 3, R = (c < nc - 1 ? i + 1 : i) * 3, u = (i - nc) * 3, d = (r < this.nr - 1 ? i + nc : i) * 3;
      X.set(p[R] - p[l], p[R + 1] - p[l + 1], p[R + 2] - p[l + 2]); Y.set(p[d] - p[u], p[d + 1] - p[u + 1], p[d + 2] - p[u + 2]); Z.crossVectors(X, Y).normalize();
      // drag acts along the cloth normal, proportional to the relative wind: running fills the
      // cape, standing still lets it hang, a gust makes a travelling ripple
      const ph = Math.sin(this.t * 5.2 + r * 0.9 + c * 1.3) * 0.9, vx = (p[k] - o[k]) / h, vy = (p[k + 1] - o[k + 1]) / h, vz = (p[k + 2] - o[k + 2]) / h, rx = wx - vx + ph * 0.25 * w.w, ry = -vy + 0.15 * w.w, rz = wz - vz + ph * 0.25 * w.w, f = clamp((rx * Z.x + ry * Z.y + rz * Z.z) * C.drag, -45, 45);
      for (let j = 0; j < 3; j++) { const v = (p[k + j] - o[k + j]) * C.damping, acc = f * (j === 0 ? Z.x : j === 1 ? Z.y : Z.z) - (j === 1 ? C.gravity : 0); o[k + j] = p[k + j]; p[k + j] += clamp(v, -0.12, 0.12) + acc * h * h; } }
    for (let it = 0; it < C.iterations; it++) {
      for (const [i, j, L, s] of this.links) { const a3 = i * 3, b3 = j * 3, dx = p[b3] - p[a3], dy = p[b3 + 1] - p[a3 + 1], dz = p[b3 + 2] - p[a3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (s < 0.3 && d > L) continue; const wa = i < nc ? 0 : 1, wb = 1, e = ((d - L) / d) * C.stiffness * s / (wa + wb); if (wa) { p[a3] += dx * e; p[a3 + 1] += dy * e; p[a3 + 2] += dz * e; } p[b3] -= dx * e; p[b3 + 1] -= dy * e; p[b3 + 2] -= dz * e; }
      if (it % 2) this.collide();
    }
    this.collide();
  }
  collide() {
    const p = this.p, o = this.o, F = this.front; for (let i = this.nc; i < this.n; i++) { const k = i * 3, over = p[k] * F.x + p[k + 2] * F.z - F.d - 0.03 * this.k; if (over > 0) { const s = over * F.w * 0.6; p[k] -= F.x * s; p[k + 2] -= F.z * s; o[k] -= F.x * s * 0.8; o[k + 2] -= F.z * s * 0.8; }
      for (const c of this.caps) { const A = c.A, B = c.B, bx = B.x - A.x, by = B.y - A.y, bz = B.z - A.z, t = clamp(((p[k] - A.x) * bx + (p[k + 1] - A.y) * by + (p[k + 2] - A.z) * bz) / (bx * bx + by * by + bz * bz || 1)); let dx = p[k] - A.x - bx * t, dy = p[k + 1] - A.y - by * t, dz = p[k + 2] - A.z - bz * t, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < c.r && d > 1e-6) { const s = (c.r - d) / d; p[k] += dx * s; p[k + 1] += dy * s; p[k + 2] += dz * s; for (let j = 0; j < 3; j++) o[k + j] += (p[k + j] - o[k + j]) * 0.25; } }
      const g = this.floor + 0.02; if (p[k + 1] < g) { p[k + 1] = g; o[k] += (p[k] - o[k]) * 0.6; o[k + 2] += (p[k + 2] - o[k + 2]) * 0.6; } }
  }
  /** Orient each bone from its neighbours so skinning bends the sheet instead of shearing it. */
  pose() {
    const p = this.p, nc = this.nc; for (let i = 0; i < this.n; i++) { const c = i % nc, r = (i / nc) | 0, l = (c ? i - 1 : i) * 3, R = (c < nc - 1 ? i + 1 : i) * 3, u = (r ? i - nc : i) * 3, d = (r < this.nr - 1 ? i + nc : i) * 3; X.set(p[R] - p[l], p[R + 1] - p[l + 1], p[R + 2] - p[l + 2]).normalize(); Y.set(p[u] - p[d], p[u + 1] - p[d + 1], p[u + 2] - p[d + 2]).normalize(); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z).normalize(); this.bones[i].matrixWorld.makeBasis(X, Y, Z).setPosition(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
  }
}
