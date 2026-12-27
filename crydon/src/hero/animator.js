import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Rig } from './rig.js';
import { clamp, damp } from '../core/rng.js';

const A = new THREE.Quaternion(), B = new THREE.Quaternion(), T = new THREE.Vector3(), W = new THREE.Vector3(), K = new THREE.Vector3(), E = new THREE.Vector3();

/**
 * Layered cross-fader. Each new state is stacked on whatever is currently showing and
 * eased from 0 to 1, so interrupting a blend can never pop: the pose under the new layer
 * keeps evolving instead of snapping. Fully covered layers are discarded.
 */
export class Animator {
  constructor(sk, clips) { this.sk = sk; this.clips = clips; this.layers = []; this.q = new Float32Array(sk.n * 4); this.hip = new THREE.Vector3(); this.rig = new Rig(sk); this.drop = 0; this.dy = [0, 0]; this.fired = new Set(); this.play('idle', { blend: 0 }); }
  get top() { return this.layers[this.layers.length - 1]; }
  get state() { return this.top.clip.name; }
  play(name, { blend, phase = 0, rate = 1 } = {}) {
    const clip = this.clips[name]; this.layers.push({ clip, t: phase * clip.dur, x: 0, blend: blend ?? CONFIG.animation.blend[name] ?? CONFIG.animation.blend.default, rate });
    if (this.layers.length > 5) this.layers.splice(1, 1); this.fired.clear(); return clip;
  }
  /** Advance; returns root-motion metres for this step and the list of events crossed. */
  advance(dt) {
    dt *= CONFIG.animation.speed; let move = 0; const events = [];
    this.layers.forEach((l, i) => { const c = l.clip, t0 = l.t, top = i === this.layers.length - 1; l.t += dt * l.rate; if (c.loop) l.t %= c.dur; else l.t = Math.min(l.t, c.dur); l.x = l.blend > 0 ? Math.min(1, l.x + dt / l.blend) : 1; l.w = l.x * l.x * (3 - 2 * l.x);
      if (top) { if (c.advance) move = this.root(c, l.t) - this.root(c, t0); for (const [n, t] of Object.entries(c.events)) if (l.t >= t && !this.fired.has(n)) { this.fired.add(n); events.push(n); } } });
    let k = this.layers.length - 1; while (k > 0 && this.layers[k].x < 1) k--; if (k > 0) this.layers.splice(0, k); return { move, events, done: !this.top.clip.loop && this.top.t >= this.top.clip.dur };
  }
  root(c, t) { const f = (t / c.dur) * (c.frames - 1), i = Math.min(Math.floor(f), c.frames - 2); return c.root[i] + (c.root[i + 1] - c.root[i]) * (f - i); }
  passed(n) { return this.fired.has(n); }

  sample() {
    const n = this.sk.n, o = this.q; this.layers.forEach((l, li) => { const c = l.clip, f = clamp((l.t / c.dur) * (c.frames - 1), 0, c.frames - 1.0001), i = Math.floor(f), u = f - i, a = i * n * 4, b = a + n * 4, w = li ? l.w ?? 0 : 1; if (w <= 0) return;
      for (let k = 0; k < n; k++) { const x = a + k * 4, y = b + k * 4; A.set(c.q[x] + (c.q[y] - c.q[x]) * u, c.q[x + 1] + (c.q[y + 1] - c.q[x + 1]) * u, c.q[x + 2] + (c.q[y + 2] - c.q[x + 2]) * u, c.q[x + 3] + (c.q[y + 3] - c.q[x + 3]) * u).normalize(); if (w < 1) { B.fromArray(o, k * 4).slerp(A, w); B.toArray(o, k * 4); } else A.toArray(o, k * 4); }
      T.set(c.p[i * 3] + (c.p[i * 3 + 3] - c.p[i * 3]) * u, c.p[i * 3 + 1] + (c.p[i * 3 + 4] - c.p[i * 3 + 1]) * u, c.p[i * 3 + 2] + (c.p[i * 3 + 5] - c.p[i * 3 + 2]) * u); w < 1 ? this.hip.lerp(T, w) : this.hip.copy(T); });
  }
  /** Adapt planted feet to steps and rubble: lower the pelvis, then re-solve both legs. */
  plant(root, groundAt, dt, amount) {
    const R = this.rig, S = this.sk, I = (n) => S.index[n]; const load = (i) => R.setL(i, B.fromArray(this.q, i * 4)); R.hip.copy(this.hip); load(0); const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y), want = [0, 0];
    ['L', 'R'].forEach((q, k) => { for (const b of ['thigh', 'shin', 'foot']) load(I(b + q)); const p = R.wp[I('foot' + q)], x = root.position.x + p.x * c + p.z * s, z = root.position.z - p.x * s + p.z * c; want[k] = clamp(groundAt(x, z) - root.position.y, -0.42, 0.42) * amount; });
    this.dy[0] = damp(this.dy[0], want[0], 16, dt); this.dy[1] = damp(this.dy[1], want[1], 16, dt); this.drop = damp(this.drop, Math.min(0, want[0], want[1]), 12, dt); if (Math.abs(this.drop) + Math.abs(this.dy[0]) + Math.abs(this.dy[1]) < 0.002) return;
    this.hip.y += this.drop; R.hip.copy(this.hip); load(0);
    ['L', 'R'].forEach((q, k) => { const th = I('thigh' + q), sh = I('shin' + q), ft = I('foot' + q); load(th); load(sh); load(ft); const fq = R.wq[ft].clone(); T.copy(R.wp[ft]); T.y += this.dy[k] - this.drop; W.copy(R.wp[ft]).add(R.wp[th]).multiplyScalar(0.5); K.copy(R.wp[sh]).sub(W); K.z += 0.02; const r = R.limb(th, sh, ft, T, K, E.set(0, -1, 0).clone(), new THREE.Vector3(1, 0, 0)); R.setW(th, r.up); R.setW(sh, r.lo); R.setW(ft, fq); for (const b of [th, sh, ft]) R.lq[b].toArray(this.q, b * 4); });
  }
  apply() { const b = this.sk.bones; for (let i = 0; i < b.length; i++) b[i].quaternion.fromArray(this.q, i * 4); b[0].position.copy(this.hip); }
}
