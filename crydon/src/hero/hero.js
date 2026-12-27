import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Skeleton66 } from './skeleton.js';
import { buildHeroMeshes } from './mesh.js';
import { bakeClips } from './poses.js';
import { Animator } from './animator.js';
import { Cape } from './cape.js';
import { clamp, damp, TAU } from '../core/rng.js';

const LOCO = new Set(['idle', 'walk', 'run']);
export const STATES = ['idle', 'walk', 'run', 'roll', 'attack1', 'attack2', 'attack3', 'block', 'hit', 'death', 'victory', 'kindle'];

/** Player character: state machine, root motion, collision, and the feedback it causes. */
export class Hero {
  constructor(rng, mats, scene, world) {
    this.root = new THREE.Group(); this.root.name = 'crydon'; this.sk = new Skeleton66(); this.root.add(this.sk.root); this.meshes = buildHeroMeshes(this.sk, mats, rng); this.root.add(...this.meshes); scene.add(this.root);
    this.clips = bakeClips(this.sk); this.anim = new Animator(this.sk, this.clips); this.vel = new THREE.Vector2(); this.yaw = Math.PI; this.world = world; this.radius = 0.36; this.buffer = null; this.bufferT = 0; this.comboT = 0; this.combo = 0; this.foot = { L: 1, R: 1 }; this.sway = { x: 0, z: 0, vx: 0, vz: 0 }; this.listeners = []; this.demo = null; this.tipPrev = new THREE.Vector3();
    this.root.updateMatrixWorld(true); this.cape = new Cape(this.sk, mats.cape, scene); for (const m of [...this.meshes, this.cape.mesh]) m.layers.enable(1);
    this.tip = new THREE.Object3D(); this.tip.position.z = (CONFIG.hero.swordLength - 0.32) * (CONFIG.hero.height / 1.96); this.sk.bone('weapon').add(this.tip);
  }
  on(fn) { this.listeners.push(fn); }
  emit(e, d) { for (const f of this.listeners) f(e, d); }
  get state() { return this.anim.state; }
  get pos() { return this.root.position; }
  spawn(x, z, yaw = Math.PI) { this.pos.set(x, this.world.col.height(x, z), z); this.yaw = yaw; this.root.rotation.y = yaw; this.vel.set(0, 0); this.anim.layers.length = 0; this.anim.play('idle', { blend: 0 }); this.anim.advance(0); this.anim.sample(); this.anim.apply(); this.root.updateMatrixWorld(true); this.cape.reset(); }
  /** Queue an action; it starts now if allowed, or when the current one opens its window. */
  act(name) { if (this.state === 'death') { if (name === 'death' || name === 'idle') this.anim.play('idle', { blend: 0.9 }); return; } this.buffer = name; this.bufferT = 0.45; }
  can(name) { const s = this.state, a = this.anim; if (name === 'hit' || name === 'death') return true; if (LOCO.has(s) || s === 'block') return true; if (name === 'roll') return a.passed('free') || s.startsWith('attack') && a.passed('hit') || s === 'victory'; if (name === 'attack') return s.startsWith('attack') && (a.passed('combo') || a.passed('free')) || a.passed('free'); return a.passed('free'); }
  start(name) {
    if (name === 'attack') { this.combo = this.state === 'attack1' ? 2 : this.state === 'attack2' ? 3 : this.comboT > 0 && this.combo < 3 ? this.combo + 1 : 1; name = 'attack' + this.combo; this.comboT = 0; }
    this.anim.play(name); this.emit('start', name);
  }

  update(dt, input) {
    const C = CONFIG.controls, a = this.anim, col = this.world.col; this.comboT -= dt; this.bufferT -= dt; if (this.bufferT < 0) this.buffer = null;
    const mag = Math.min(1, Math.hypot(input.x, input.z)), moving = mag > 0.08, dir = moving ? Math.atan2(input.x, input.z) : this.yaw;
    if (this.buffer && this.can(this.buffer)) { const b = this.buffer; this.buffer = null; if ((b === 'roll' || b === 'attack') && moving) this.yaw = b === 'roll' ? dir : this.yaw + clamp(angle(dir - this.yaw), -1.2, 1.2); this.start(b); }

    const s = this.state, loco = LOCO.has(s), wade = clamp((this.world.water - this.pos.y) / 0.5), slow = 1 - C.waterDrag * wade; let target = 0;
    if (loco && !this.demo) { target = moving ? (input.run ? C.runSpeed : C.walkSpeed) * slow * Math.max(mag, 0.5) : 0; if (input.block) a.play('block'); }
    if (s === 'block' && !input.block && !this.demo) a.play('idle');
    if (loco && moving || s === 'block' && moving) this.yaw += angle(dir - this.yaw) * (1 - Math.exp(-C.turnSpeed * dt * (s === 'block' ? 0.5 : 1)));
    const sp = this.vel.length(), ns = loco ? sp + clamp(target - sp, -C.acceleration * dt * 1.4, C.acceleration * dt) : damp(sp, 0, 14, dt); this.speed = ns;
    // locomotion state follows the real speed; clip rate matches it so feet grip the ground
    if (loco && !this.demo) { const want = ns < 0.25 ? 'idle' : ns < (C.walkSpeed + C.runSpeed) * 0.42 ? 'walk' : 'run'; if (want !== s && (want !== 'idle' || target === 0)) { const ph = LOCO.has(s) && s !== 'idle' ? a.top.t / a.top.clip.dur : want === 'idle' ? 0 : 0.12; a.play(want, { phase: ph }); } const c = a.top.clip; if (c.speed) a.top.rate = clamp(ns / (c.speed * CONFIG.hero.height / 1.96), 0.55, 1.35); }

    const { move, events, done } = a.advance(dt); for (const e of events) { this.emit(e, s); if (e === 'combo') this.comboT = 0.9; if (e === 'swing') this.emit('swing', s); }
    if (done && !a.top.clip.hold && !this.demo) a.play(moving && s === 'roll' ? (input.run ? 'run' : 'walk') : 'idle', s === 'roll' && moving ? { phase: 0.1, blend: 0.16 } : {}); if (s === 'roll' && done && moving) this.speed = input.run ? C.runSpeed * 0.8 : C.walkSpeed;
    if (s === 'victory' && done && moving && !this.demo) a.play('walk');

    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), step = this.speed * dt + move * (a.top.w ?? 1), p = this.pos; this.vel.set(fx * this.speed, fz * this.speed);
    const d = damp(0, angle(this.yaw - this.root.rotation.y), s === 'roll' ? 30 : 18, dt); this.root.rotation.y += d;
    const n = Math.max(1, Math.ceil(Math.abs(step) / 0.15)); for (let i = 0; i < n; i++) { p.x += (fx * step) / n; p.z += (fz * step) / n; col.resolve(p, this.radius); }
    this.world.contain(p); const g = col.height(p.x, p.z); p.y = damp(p.y, g, g > p.y ? 14 : 10, dt);

    a.sample(); a.plant(this.root, (x, z) => col.height(x, z), dt, s === 'roll' ? 0 : s === 'death' ? 0.4 : 1); this.lean(dt, d / Math.max(dt, 1e-4)); a.apply(); this.root.updateMatrixWorld(true);
    this.cape.update(dt, (x, z) => col.height(x, z)); this.feet(dt); this.blade(s);
  }
  /** Inertia for the hanging pieces plus a bank into turns: cheap secondary motion. */
  lean(dt, turn) {
    const S = this.sway, q = this.anim.q, I = this.sk.index, sp = Math.min(this.speed ?? 0, 6), k = 70, c = 9, tz = sp * 0.055, tx = clamp(turn * 0.05, -0.3, 0.3); S.vz += ((tz - S.z) * k - S.vz * c) * dt; S.vx += ((tx - S.x) * k - S.vx * c) * dt; S.z += S.vz * dt; S.x += S.vx * dt;
    const rot = (n, x, z) => { const i = I[n] * 4, A = new THREE.Quaternion().fromArray(q, i).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z))); A.toArray(q, i); }; rot('skirt1', S.z * 0.8, S.x * 0.6); rot('skirt2', S.z * 1.2 + S.vz * 0.02, S.x); rot('skirt3', S.z * 0.9 + S.vz * 0.03, S.x * 1.2); rot('tassetL', S.z * 0.15, S.x * 0.2); rot('tassetR', S.z * 0.15, S.x * 0.2); const b = clamp(turn * 0.022, -0.16, 0.16) * Math.min(1, sp / 4); rot('spine1', 0, -b); rot('spine2', 0, -b * 0.6);
  }
  feet() { const v = new THREE.Vector3(); for (const s of ['L', 'R']) { v.setFromMatrixPosition(this.sk.bone('toe' + s).matrixWorld); const g = this.world.col.height(v.x, v.z), h = v.y - g, was = this.foot[s]; if (h < 0.075 && was > 0.075 && this.state !== 'idle') this.emit('step', { x: v.x, z: v.z, wet: g < this.world.water, run: this.speed > 3 }); this.foot[s] = h; if (g < this.world.water && v.y < this.world.water + 0.12 && this.speed > 0.4) this.emit('wade', { x: v.x, z: v.z, k: this.speed }); } }
  blade(s) { const v = this.tip.getWorldPosition(new THREE.Vector3()), k = this.tipPrev.distanceTo(v); if (s.startsWith('attack') && v.y < this.world.water + 0.05 && k > 0.02) this.emit('cut', { x: v.x, z: v.z, k }); this.tipSpeed = k; this.tipPrev.copy(v); }
}
const angle = (a) => { a = ((a + Math.PI) % TAU + TAU) % TAU; return a - Math.PI; };
