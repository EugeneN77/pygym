import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Bone table: [name, parent, offset from parent in the T-pose]. All rest rotations are
 * identity and the hero faces +Z with the left side at +X, which keeps the IK simple.
 * 66 body bones: spine 6, arms 2 x 21, legs 2 x 5, plus weapon, pauldrons and skirts.
 */
export function boneTable() {
  const h = CONFIG.hero, k = h.height / 1.96, w = h.shoulderWidth, a = h.armLength, l = h.legLength, T = [];
  const add = (n, p, x, y, z) => T.push([n, p, x * k, y * k, z * k]);
  const thigh = 0.465 * l, shin = 0.455 * l, ankle = 0.095;
  add('hips', null, 0, thigh + shin + ankle + 0.03, 0);
  add('spine1', 'hips', 0, 0.10, 0); add('spine2', 'spine1', 0, 0.13, 0); add('chest', 'spine2', 0, 0.14, 0);
  add('neck', 'chest', 0, 0.205, -0.005); add('head', 'neck', 0, 0.09, 0.015);
  for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
    add('clav' + S, 'chest', s * 0.04 * w, 0.135, 0.01); add('upperArm' + S, 'clav' + S, s * 0.175 * w, 0, -0.01); add('upperTwist' + S, 'upperArm' + S, s * 0.15 * a, 0, 0);
    add('foreArm' + S, 'upperArm' + S, s * 0.305 * a, 0, 0); add('foreTwist' + S, 'foreArm' + S, s * 0.14 * a, 0, 0); add('hand' + S, 'foreArm' + S, s * 0.275 * a, 0, 0);
    add('thumb1' + S, 'hand' + S, s * 0.028, -0.012, 0.030); add('thumb2' + S, 'thumb1' + S, s * 0.034, 0, 0.018); add('thumb3' + S, 'thumb2' + S, s * 0.028, 0, 0.010);
    ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => { const z = 0.032 - i * 0.0215, L = [0.041, 0.045, 0.041, 0.033][i]; add(f + 1 + S, 'hand' + S, s * (0.095 - Math.abs(i - 1.2) * 0.004), 0, z); add(f + 2 + S, f + 1 + S, s * L, 0, 0); add(f + 3 + S, f + 2 + S, s * L * 0.72, 0, 0); });
    add('pauldron' + S, 'clav' + S, s * 0.165 * w, 0.02, -0.01);
    add('thigh' + S, 'hips', s * 0.098, -0.03, 0); add('thighTwist' + S, 'thigh' + S, 0, -thigh * 0.5, 0); add('shin' + S, 'thigh' + S, 0, -thigh, 0); add('foot' + S, 'shin' + S, 0, -shin, 0); add('toe' + S, 'foot' + S, 0, -0.062, 0.135);
    add('tasset' + S, 'hips', s * 0.115, -0.02, 0.06);
  }
  add('weapon', 'handR', -0.082, -0.030, 0.0);
  add('skirt1', 'hips', 0, -0.04, 0.125); add('skirt2', 'skirt1', 0, -0.17, 0.01); add('skirt3', 'skirt2', 0, -0.17, 0);
  return T;
}

export class Skeleton66 {
  constructor() {
    const T = boneTable(); this.names = T.map((t) => t[0]); this.index = Object.fromEntries(this.names.map((n, i) => [n, i])); this.parent = T.map((t) => (t[1] === null ? -1 : this.index[t[1]]));
    this.offset = T.map((t) => new THREE.Vector3(t[2], t[3], t[4])); this.n = T.length;
    this.rest = []; T.forEach((_, i) => { const p = this.offset[i].clone(); if (this.parent[i] >= 0) p.add(this.rest[this.parent[i]]); this.rest.push(p); });
    this.bones = T.map((t, i) => { const b = new THREE.Bone(); b.name = t[0]; b.position.copy(this.offset[i]); return b; }); this.bones.forEach((b, i) => { if (this.parent[i] >= 0) this.bones[this.parent[i]].add(b); });
    this.root = this.bones[0]; this.root.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(this.bones);
  }
  at(name) { return this.rest[this.index[name]]; }
  bone(name) { return this.bones[this.index[name]]; }
}
