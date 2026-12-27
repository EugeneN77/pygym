import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, lerp, noise3 } from '../core/rng.js';

const T = new THREE.Vector3(), D = new THREE.Vector3(), O = new THREE.Vector3();

/** Third-person boom with collision, plus five composed vantage points and a title drift. */
export class CameraRig {
  constructor(camera, world, S) { this.cam = camera; this.world = world; this.yaw = Math.PI; this.pitch = 0.10; this.dist = CONFIG.controls.cameraDistance; this.look = new THREE.Vector3(); this.shake = 0; this.view = 0; this.S = S; this.t = 0; this.idle = 0;
    const low = new THREE.Vector3(-6, S.water, S.court.z1 - 25); world.col.resolve(low, 1.1); // keep the waterline shot clear of whatever this seed put there
    const F = S.floorY, w = S.water, e = S.naveEnd; this.views = [null,
      { p: [low.x, w + 0.45, low.z], l: [2.5, 13.5, 0], f: 68, n: 'Courtyard, water level' },
      { p: [1.5, F + 1.6, -3.4], l: [-0.6, F + 12, e + 8], f: 68, n: 'Cathedral entrance' },
      { p: [16.8, 14.6, S.court.z0 + 45], l: [-3.5, 13.5, S.court.z0 - 6], f: 56, n: 'Among the statues' },
      { hero: true, f: 50, n: 'Behind Crydon' },
      { p: [-5, 21, S.court.z1 + 46], l: [2, 27, -6], f: 52, n: 'Establishing shot' }]; }
  rotate(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.62, 1.1); this.idle = 0; }
  snap(h) { this.look.copy(h.pos).y += CONFIG.controls.cameraHeight; this.dist = CONFIG.controls.cameraDistance; }
  update(dt, hero, title) {
    const C = CONFIG.controls, c = this.cam; this.t += dt; this.idle += dt; this.shake = damp(this.shake, 0, 7, dt); let fov = C.fov, v = this.views[this.view];
    if (title) { const a = this.t * 0.035; c.position.set(Math.sin(a) * 5 - 3.5, this.S.water + 1.5 + Math.sin(a * 1.7) * 0.3, this.S.court.z1 - 7 - Math.cos(a) * 3); c.lookAt(0.5, 17.5, 0); fov = 58; }
    else if (v && !v.hero) { const s = 0.12; c.position.set(v.p[0] + Math.sin(this.t * 0.21) * s, v.p[1] + Math.sin(this.t * 0.17) * s * 0.5, v.p[2]); c.lookAt(...v.l); fov = v.f; }
    else {
      const yaw = v ? hero.yaw + 0.22 : this.yaw, pitch = v ? 0.03 : this.pitch, h = v ? 1.5 : C.cameraHeight, sh = v ? 0.75 : C.cameraShoulder, D0 = v ? 3.4 : C.cameraDistance; if (v) fov = v.f;
      T.copy(hero.pos); T.y += h; this.look.lerp(T, 1 - Math.exp(-14 * dt)); const cp = Math.cos(pitch); D.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp); O.set(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(sh).add(this.look);
      const side = this.world.col.sweep(this.look, O, 0.25); O.lerpVectors(this.look, O, side); T.copy(O).addScaledVector(D, D0); const k = this.world.col.sweep(O, T, 0.24) * D0; this.dist = k < this.dist ? damp(this.dist, k, 26, dt) : damp(this.dist, k, 4, dt); c.position.copy(O).addScaledVector(D, this.dist); c.position.y = Math.max(c.position.y, this.world.water + 0.18);
      T.copy(O).addScaledVector(D, -6); c.lookAt(T); fov += clamp((hero.speed ?? 0) - 3, 0, 3) * 2;
    }
    if (this.shake > 0.001) { c.rotateX(noise3(this.t * 24, 1, 1) * this.shake * 0.03); c.rotateY(noise3(this.t * 24, 5, 1) * this.shake * 0.03); }
    if (Math.abs(c.fov - fov) > 0.05) { c.fov = lerp(c.fov, fov, title || v ? 1 : 1 - Math.exp(-6 * dt)); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
