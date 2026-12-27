import * as THREE from 'three';
import { clamp, TAU } from '../core/rng.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ID = Q();
const m4 = new THREE.Matrix4(), a1 = V(), a2 = V(), a3 = V(), q1 = Q(), q2 = Q(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

/** Quaternion taking the orthonormal pair (d0, h0) onto (d, h). */
function frame(d0, h0, d, h, out) {
  a3.crossVectors(d0, h0); m4.makeBasis(d0, h0, a3); q1.setFromRotationMatrix(m4);
  a3.crossVectors(d, h); m4.makeBasis(d, h, a3); return out.setFromRotationMatrix(m4).multiply(q1.invert());
}

/**
 * Control rig. Animators (see poses.js) describe hips, spine twist, sword and foot
 * placement; this solves every bone so hands never leave the hilt and planted feet
 * never slide. Runs only while clips are being baked, plus for run-time foot planting.
 */
export class Rig {
  constructor(sk) { this.s = sk; this.lq = sk.names.map(Q); this.wq = sk.names.map(Q); this.wp = sk.names.map(V); this.hip = V(); this.twist = {}; }
  i(n) { return this.s.index[n]; }
  /** Set a bone's local rotation and refresh its root-space transform. */
  setL(i, q) { const p = this.s.parent[i]; this.lq[i].copy(q); if (p < 0) { this.wq[i].copy(q); this.wp[i].copy(this.hip); } else { this.wp[i].copy(this.s.offset[i]).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].copy(this.wq[p]).multiply(q); } }
  setW(i, q) { const p = this.s.parent[i]; q2.copy(this.wq[p]).invert().multiply(q); this.setL(i, q2.clone()); }
  euler(x, y, z) { return Q().setFromEuler(e1.set(x, y, z, 'YXZ')); }

  /** Analytic two-bone IK: law of cosines gives the bend, the pole vector its plane. */
  limb(up, lo, end, target, pole, d0, h0) {
    const A = this.wp[up], la = this.s.offset[lo].length(), lb = this.s.offset[end].length(), d = V().subVectors(target, A), M = (la + lb) * 0.999, s0 = M * 0.955; let L = Math.max(d.length(), Math.abs(la - lb) + 0.01); d.normalize();
    if (L > s0) L = s0 + (M - s0) * (1 - Math.exp(-(L - s0) / (M - s0)));   // soft limit: the bend angle has infinite slope at full reach, which snaps knees and elbows
    const cosA = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA), p = V().copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(d, -d.z); p.normalize();
    const u = V().copy(d).multiplyScalar(cosA).addScaledVector(p, sinA), k = V().copy(A).addScaledVector(u, la), e = V().copy(A).addScaledVector(d, L), v = V().subVectors(e, k).normalize(), h = V().crossVectors(u, v); if (h.lengthSq() < 1e-8) h.crossVectors(p, d).negate(); h.normalize();
    return { up: frame(d0, h0, u, h, Q()), lo: frame(d0, h0, v, h, Q()) };
  }

  solve(P) {
    const S = this, I = (n) => S.i(n);
    S.hip.set(...P.hips); const [hx, hy, hz] = P.hipsRot; S.setL(0, S.euler(hx, hy, hz));
    const [sx, sy, sz] = P.spine; ['spine1', 'spine2', 'chest'].forEach((n, k) => { const w = [0.28, 0.34, 0.38][k]; S.setL(I(n), S.euler(sx * w, sy * w, sz * w)); });
    S.setL(I('neck'), S.euler(P.head[0] * 0.4, P.head[1] * 0.4, P.head[2] * 0.4)); S.setL(I('head'), S.euler(P.head[0] * 0.6, P.head[1] * 0.6, P.head[2] * 0.6));
    const cw = S.wq[I('chest')], cp = S.wp[I('chest')], toRoot = (v) => (P.space > 0 ? v.lerp(v.clone().applyQuaternion(cw).add(cp), P.space) : v), dirRoot = (v) => (P.space > 0 ? v.lerp(v.clone().applyQuaternion(cw), P.space).normalize() : v.normalize());

    const grip = toRoot(V().fromArray(P.grip)), blade = dirRoot(V().fromArray(P.blade));
    for (const [side, s] of [['R', -1], ['L', 1]]) {
      const cl = I('clav' + side), ua = I('upperArm' + side), fa = I('foreArm' + side), ha = I('hand' + side); S.setL(cl, ID); S.setL(ua, ID);
      const holds = side === 'R' ? 1 : P.two, off = V().copy(S.s.offset[I('weapon')]); if (s > 0) off.x *= -1;
      // hand frame around the hilt: thumb toward the blade, knuckles in line with the forearm
      const c = V().copy(grip).addScaledVector(blade, side === 'R' ? 0 : -0.17), reach = V().subVectors(c, S.wp[ua]); reach.add(V().set(0, 0, 0.16).applyQuaternion(cw)); reach.addScaledVector(blade, -reach.dot(blade)); if (reach.lengthSq() < 1e-5) reach.set(-s, 0, 0.2); reach.normalize();   // chest-forward bias keeps the frame defined when the hilt points at the shoulder
      const X = reach.clone().multiplyScalar(s), Y = V().crossVectors(blade, X), hq = Q().setFromRotationMatrix(m4.makeBasis(X, Y, blade)); let wrist = c.clone().sub(off.applyQuaternion(hq));
      if (holds < 1) { const t = toRoot(V().fromArray(P.left)), dn = V().subVectors(t, S.wp[ua]).normalize(), fw = V(0).set(-0.15, 0.1, 1).addScaledVector(dn, -dn.dot(V().set(-0.15, 0.1, 1))).normalize(), fq = Q().setFromRotationMatrix(m4.makeBasis(dn, V().crossVectors(fw, dn), fw)); wrist = t.lerp(wrist, holds); hq.copy(fq.slerp(hq, holds)); }
      // the shoulder girdle follows the arm: raise with elevation, protract when reaching
      const local = V().subVectors(wrist, S.wp[ua]).applyQuaternion(q2.copy(cw).invert()).multiplyScalar(1 / 0.58), lift = clamp(local.y, -0.3, 1) * 0.42, fwd = clamp(local.z, -0.6, 1) * 0.30; S.setL(cl, S.euler(0, -s * fwd, s * lift)); S.setL(ua, ID);
      const pole = V().fromArray(side === 'R' ? P.elbowR : P.elbowL).applyQuaternion(cw), r = S.limb(ua, fa, ha, wrist, pole, a1.set(s, 0, 0).clone(), a2.set(0, -s, 0).clone()); S.setW(ua, r.up); S.setW(fa, r.lo); S.setW(ha, hq);
      // roll of the wrist, unwrapped against the previous frame so the forearm never flips at 180 degrees
      const h = S.lq[ha], was = S.twist[side] ?? 0; let tw = 2 * Math.atan2(h.x, h.w); tw += Math.round((was - tw) / TAU) * TAU; S.twist[side] = tw; S.setL(I('foreTwist' + side), S.euler(tw * 0.5, 0, 0)); S.setL(I('upperTwist' + side), ID);
      const curl = side === 'R' ? 0.94 : P.fist + (0.94 - P.fist) * holds; ['index', 'middle', 'ring', 'pinky'].forEach((f, k) => { [1.12, 1.35, 0.85].forEach((g, j) => S.setL(I(f + (j + 1) + side), S.euler(0, 0, -s * g * clamp(curl + k * 0.03)))); });
      S.setL(I('thumb1' + side), S.euler(0.35 * curl, s * 0.25 * curl, -s * 0.75 * curl)); S.setL(I('thumb2' + side), S.euler(0, s * 0.35 * curl, -s * 0.35 * curl)); S.setL(I('thumb3' + side), S.euler(0, s * 0.45 * curl, 0));
      const lift2 = clamp(local.y * 0.9 + 0.35, 0, 1); S.setL(I('pauldron' + side), S.euler(0, -s * fwd * 0.5, s * (lift2 * 0.55 - 0.42)));
      const L = side === 'L' ? P.footL : P.footR, th = I('thigh' + side), sh = I('shin' + side), ft = I('foot' + side); S.setL(th, ID);
      const yaw = L[4], kp = V().set(Math.sin(yaw) + s * 0.08, 0.05, Math.cos(yaw)), g = S.limb(th, sh, ft, V().set(L[0], L[1], L[2]), kp, a1.set(0, -1, 0).clone(), a2.set(1, 0, 0).clone()); let tq = g.up, sq = g.lo, fq2 = S.euler(L[3], yaw, 0);
      if (P.fk > 0) { const F = side === 'L' ? P.fkL : P.fkR, hq0 = S.wq[0], t2 = hq0.clone().multiply(S.euler(-F[0], 0, s * 0.10)), s2 = t2.clone().multiply(S.euler(F[1], 0, 0)); tq = tq.clone().slerp(t2, P.fk); sq = sq.clone().slerp(s2, P.fk); fq2.slerp(s2.clone().multiply(S.euler(0.55, 0, 0)), P.fk); }
      S.setW(th, tq); S.setW(sh, sq); S.setW(ft, fq2); S.setL(I('thighTwist' + side), ID); S.setL(I('toe' + side), S.euler(-L[5], 0, 0));
      // tassets ride on the thigh so plates never cut through it
      const tl = S.lq[th], flex = clamp(-2 * Math.asin(clamp(tl.w < 0 ? -tl.x : tl.x, -1, 1)), -0.3, 1.5);   // q and -q are the same rotation S.setL(I('tasset' + side), S.euler(-Math.max(0, flex) * 0.72, 0, s * 0.03));
    }
    S.setL(I('weapon'), ID); const bend = (n) => { const q = S.lq[I(n)]; return q.w < 0 ? q.x : -q.x; }, fl = Math.max(0, bend('thighL'), bend('thighR')) * 1.5; S.setL(I('skirt1'), S.euler(-fl * 0.75 + 0.03, 0, 0)); S.setL(I('skirt2'), S.euler(fl * 0.4, 0, 0)); S.setL(I('skirt3'), S.euler(fl * 0.25, 0, 0));
    return this;
  }
}
