// Anatomical pose vector -> bone matrices. All angles in degrees, poses blend linearly.
export const K = {};
const KEYS = ['px', 'py', 'pz', 'tilt', 'roll', 'yaw', 'lean', 'side', 'twist', 'npitch', 'nyaw', 'nroll', 'clavL', 'clavR',
  'aLf', 'aLa', 'aLr', 'aLe', 'aLt', 'aLw', 'aRf', 'aRa', 'aRr', 'aRe', 'aRt', 'aRw',
  'lLf', 'lLa', 'lLr', 'lLk', 'lLn', 'lRf', 'lRa', 'lRr', 'lRk', 'lRn', 'air'];
KEYS.forEach((k, i) => { K[k] = i; });
export const NP = KEYS.length;
export const pose = (o = {}) => { const p = new Float32Array(NP); for (const k in o) { if (!(k in K)) throw new Error('pose key ' + k); p[K[k]] = o[k]; } return p; };
export const mirror = p => {
  const q = new Float32Array(p);
  for (const [a, b] of [['clavL', 'clavR'], ['aLf', 'aRf'], ['aLa', 'aRa'], ['aLr', 'aRr'], ['aLe', 'aRe'], ['aLt', 'aRt'], ['aLw', 'aRw'], ['lLf', 'lRf'], ['lLa', 'lRa'], ['lLr', 'lRr'], ['lLk', 'lRk'], ['lLn', 'lRn']]) { q[K[a]] = p[K[b]]; q[K[b]] = p[K[a]]; }
  for (const k of ['px', 'roll', 'yaw', 'side', 'twist', 'nyaw', 'nroll']) q[K[k]] = -p[K[k]];
  return q;
};
export const NB = 22;
const B = { pelvis: 0, s1: 1, s2: 2, s3: 3, neck: 4, head: 5, cL: 6, uL: 7, fL: 8, hL: 9, cR: 10, uR: 11, fR: 12, hR: 13, tL: 14, kL: 15, aL: 16, bL: 17, tR: 18, kR: 19, aR: 20, bR: 21 };
export { B as BONE };
const D = Math.PI / 180;

// --- quaternion helpers on plain arrays [x,y,z,w]
export const qmul = (o, a, b) => {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o;
};
const qx = (o, d) => { const a = d * D / 2; o[0] = Math.sin(a); o[1] = o[2] = 0; o[3] = Math.cos(a); return o; };
const qy = (o, d) => { const a = d * D / 2; o[1] = Math.sin(a); o[0] = o[2] = 0; o[3] = Math.cos(a); return o; };
const qz = (o, d) => { const a = d * D / 2; o[2] = Math.sin(a); o[0] = o[1] = 0; o[3] = Math.cos(a); return o; };
const inv = q => [-q[0], -q[1], -q[2], q[3]];
const arc = (a, b) => { // shortest rotation taking direction a to b
  const la = Math.hypot(...a), x = a.map(v => v / la), c = [x[1] * b[2] - x[2] * b[1], x[2] * b[0] - x[0] * b[2], x[0] * b[1] - x[1] * b[0]];
  const w = 1 + x[0] * b[0] + x[1] * b[1] + x[2] * b[2], n = Math.hypot(...c, w); return [c[0] / n, c[1] / n, c[2] / n, w / n];
};
const t1 = [0, 0, 0, 1], t2 = [0, 0, 0, 1], t3 = [0, 0, 0, 1], t4 = [0, 0, 0, 1];
const DOWN = [0, -1, 0];
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
// contact radius of each joint: keeps feet, knees, hips, hands... on the grass in any pose
export const RADIUS = [.12, .12, .13, .13, .09, .11, .08, .07, .06, .05, .08, .07, .06, .05, .10, .065, .078, .032, .10, .065, .078, .032];

export class Rig {
  /** joints: Float32Array(NB*3) rest positions in metres (already scaled for this player) */
  constructor(joints) {
    this.j = joints;
    const v = (a, b) => [0, 1, 2].map(k => joints[b * 3 + k] - joints[a * 3 + k]);
    this.al = {};
    for (const s of ['L', 'R']) {
      this.al['u' + s] = arc(v(B['u' + s], B['f' + s]), DOWN); this.al['f' + s] = arc(v(B['f' + s], B['h' + s]), DOWN); this.al['h' + s] = this.al['f' + s];
      this.al['t' + s] = arc(v(B['t' + s], B['k' + s]), DOWN); this.al['k' + s] = arc(v(B['k' + s], B['a' + s]), DOWN);
      for (const k of ['u', 'f', 'h', 't', 'k']) this.al[k + s + 'i'] = inv(this.al[k + s]);
    }
    this.q = Array.from({ length: NB }, () => [0, 0, 0, 1]);   // world rotations
    this.p = new Float32Array(NB * 3);                          // world joint positions
    this.lift = 0;
  }

  local(i, P) {
    const o = t4;
    const arm = (s, f) => { // canonical arm: hanging, elbow bends forward
      const sg = s === 'L' ? 1 : -1;
      qmul(t1, qx(t3, -P[K['a' + s + 'f']]), qz(t2, sg * P[K['a' + s + 'a']])); qmul(t1, t1, qy(t2, sg * P[K['a' + s + 'r']]));
      return qmul(f, t1, this.al['u' + s]);
    };
    switch (i) {
      case 0: qmul(t1, qy(t2, P[K.yaw]), qx(t3, P[K.tilt])); return qmul(o, t1, qz(t2, P[K.roll]));
      case 1: case 2: case 3: { const w = i === 1 ? .3 : .35; qmul(t1, qy(t2, P[K.twist] * w), qx(t3, P[K.lean] * w)); return qmul(o, t1, qz(t2, P[K.side] * w)); }
      case 4: qmul(t1, qy(t2, P[K.nyaw] * .4), qx(t3, P[K.npitch] * .5)); return qmul(o, t1, qz(t2, P[K.nroll] * .5));
      case 5: qmul(t1, qy(t2, P[K.nyaw] * .6), qx(t3, P[K.npitch] * .5)); return qmul(o, t1, qz(t2, P[K.nroll] * .5));
      case 6: return qz(o, P[K.clavL]);
      case 10: return qz(o, -P[K.clavR]);
      case 7: return arm('L', o);
      case 11: return arm('R', o);
      case 8: case 12: { const s = i === 8 ? 'L' : 'R', sg = i === 8 ? 1 : -1; qmul(t1, qx(t2, -P[K['a' + s + 'e']]), qy(t3, sg * (P[K['a' + s + 't']] - 28))); qmul(t1, this.al['u' + s + 'i'], t1); return qmul(o, t1, this.al['f' + s]); }
      case 9: case 13: { const s = i === 9 ? 'L' : 'R'; qmul(t1, this.al['f' + s + 'i'], qy(t2, (s === 'L' ? -1 : 1) * 42)); qmul(t1, t1, qx(t2, -P[K['a' + s + 'w']])); return qmul(o, t1, this.al['h' + s]); }
      case 14: case 18: { const s = i === 14 ? 'L' : 'R', sg = i === 14 ? 1 : -1; qmul(t1, qx(t3, -P[K['l' + s + 'f']]), qz(t2, sg * P[K['l' + s + 'a']])); qmul(t1, t1, qy(t2, sg * P[K['l' + s + 'r']])); return qmul(o, t1, this.al['t' + s]); }
      case 15: case 19: { const s = i === 15 ? 'L' : 'R'; qmul(t1, this.al['t' + s + 'i'], qx(t2, P[K['l' + s + 'k']])); return qmul(o, t1, this.al['k' + s]); }
      case 16: case 20: { const s = i === 16 ? 'L' : 'R'; const n = P[K['l' + s + 'n']]; return qmul(o, this.al['k' + s + 'i'], qx(t1, n < 0 ? -n * .7 : -n)); }
      default: { const s = i === 17 ? 'L' : 'R'; const n = P[K['l' + s + 'n']]; return qx(o, n < 0 ? n * .9 : 0); } // toes stay flat at push-off
    }
  }

  /** Pose P at ground position (x,z) facing `heading` (radians, 0 = +z): fills this.q and this.p. hips: use this rotation for the pelvis instead; from, w: joint angles (see joints()) to blend away from. */
  place(P, x, z, heading, hips, from, w) {
    const j = this.j, p = this.p, h = [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)];
    for (let i = 0; i < NB; i++) {
      let l = this.local(i, P); const pa = PARENT[i], q = this.q[i]; if (from && w < 1) l = mixq(from[i], l, w);
      if (pa < 0) {
        qmul(q, h, l); if (hips) for (let k = 0; k < 4; k++) q[k] = hips[k];
        const c = Math.cos(heading), s = Math.sin(heading), a = P[K.px], b = P[K.pz];
        p[0] = x + a * c + b * s; p[1] = 0; p[2] = z - a * s + b * c;
      } else {
        const w = this.q[pa];
        rot(w, j[i * 3] - j[pa * 3], j[i * 3 + 1] - j[pa * 3 + 1], j[i * 3 + 2] - j[pa * 3 + 2]);
        p[i * 3] = p[pa * 3] + R[0]; p[i * 3 + 1] = p[pa * 3 + 1] + R[1]; p[i * 3 + 2] = p[pa * 3 + 2] + R[2];
        qmul(q, w, l);
      }
    }
    let lo = 1e9;
    for (let i = 0; i < NB; i++) lo = Math.min(lo, p[i * 3 + 1] - RADIUS[i]);
    const up = -lo + P[K.air] + P[K.py];
    for (let i = 0; i < NB; i++) p[i * 3 + 1] += up;
  }
  /** Current joint angles, each bone relative to its parent. */
  angles() { return this.q.map((q, i) => i ? qmul([0, 0, 0, 1], inv(this.q[PARENT[i]]), q) : q.slice()); }
  /** Bend one leg (thigh bone t: 14 left, 18 right) so that its ankle lands on (x,y,z); the foot keeps its angle. */
  reach(t, x, y, z) {
    const p = this.p, k = t + 1, a = t + 2, H = [p[t * 3], p[t * 3 + 1], p[t * 3 + 2]], N = [p[k * 3] - H[0], p[k * 3 + 1] - H[1], p[k * 3 + 2] - H[2]], A = [p[a * 3] - H[0], p[a * 3 + 1] - H[1], p[a * 3 + 2] - H[2]], S = [A[0] - N[0], A[1] - N[1], A[2] - N[2]];
    const l1 = Math.hypot(...N), l2 = Math.hypot(...S); let T = [x - H[0], y - H[1], z - H[2]]; const td = Math.hypot(...T), d = Math.min(Math.max(td, .25), (l1 + l2) * .998); T = T.map(v => v / td);
    rotv(arcq(A, T), N); let m = [R[0], R[1], R[2]], e = m[0] * T[0] + m[1] * T[1] + m[2] * T[2]; m = m.map((v, i) => v - T[i] * e); let ml = Math.hypot(...m); if (ml < .004) { rot(this.q[t], 0, 0, 1); m = [R[0], R[1], R[2]]; e = m[0] * T[0] + m[1] * T[1] + m[2] * T[2]; m = m.map((v, i) => v - T[i] * e); ml = Math.hypot(...m); }
    const u = (l1 * l1 - l2 * l2 + d * d) / (2 * d), w = Math.sqrt(Math.max(0, l1 * l1 - u * u)), N2 = T.map((v, i) => v * u + m[i] / ml * w), A2 = T.map(v => v * d), S2 = A2.map((v, i) => v - N2[i]);
    qmul(this.q[t], arcq(N, N2.map(v => v / l1)), this.q[t].slice()); qmul(this.q[k], arcq(S, S2.map(v => v / l2)), this.q[k].slice());
    const mv = [H[0] + A2[0] - p[a * 3], H[1] + A2[1] - p[a * 3 + 1], H[2] + A2[2] - p[a * 3 + 2]]; for (let i = 0; i < 3; i++) { p[k * 3 + i] = H[i] + N2[i]; p[a * 3 + i] += mv[i]; p[(a + 1) * 3 + i] += mv[i]; }
  }
  /** lift or lower the whole body */
  raise(d) { for (let i = 1; i < NB * 3; i += 3) this.p[i] += d; }
  /** Lay a foot (ankle bone a) flat on the grass, pointing towards h, by weight w. */
  flat(a, h, w) { const f = [0, Math.sin(h / 2), 0, Math.cos(h / 2)], p = this.p, j = this.j; for (const b of [a, a + 1]) { const q = mixq(this.q[b], f, w); for (let i = 0; i < 4; i++) this.q[b][i] = q[i]; } rot(this.q[a], j[a * 3 + 3] - j[a * 3], j[a * 3 + 4] - j[a * 3 + 1], j[a * 3 + 5] - j[a * 3 + 2]); for (let i = 0; i < 3; i++) p[a * 3 + 3 + i] = p[a * 3 + i] + R[i]; }
  /** a direction fixed to a bone, in the world */
  dir(b, v) { rot(this.q[b], v[0], v[1], v[2]); return [R[0], R[1], R[2]]; }
  save() { return { p: this.p.slice(), q: this.q.map(q => q.slice()) }; }
  load(s) { this.p.set(s.p); s.q.forEach((q, i) => { for (let k = 0; k < 4; k++) this.q[i][k] = q[k]; }); }
  /** Write this player's bones into the texture rows. */
  write(out, row) {
    const j = this.j, p = this.p;
    for (let i = 0; i < NB; i++) {
      const q = this.q[i], X = q[0], Y = q[1], Z = q[2], W = q[3], o = (row * NB * 3 + i * 3) * 4;
      const a = 1 - 2 * (Y * Y + Z * Z), b = 2 * (X * Y - Z * W), c = 2 * (X * Z + Y * W), d = 2 * (X * Y + Z * W), e = 1 - 2 * (X * X + Z * Z), f = 2 * (Y * Z - X * W),
        g = 2 * (X * Z - Y * W), hh = 2 * (Y * Z + X * W), k = 1 - 2 * (X * X + Y * Y);
      const jx = j[i * 3], jy = j[i * 3 + 1], jz = j[i * 3 + 2];
      out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = p[i * 3] - (a * jx + b * jy + c * jz);
      out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = p[i * 3 + 1] - (d * jx + e * jy + f * jz);
      out[o + 8] = g; out[o + 9] = hh; out[o + 10] = k; out[o + 11] = p[i * 3 + 2] - (g * jx + hh * jy + k * jz);
    }
  }
  solve(P, x, z, heading, out, row) { this.place(P, x, z, heading); this.write(out, row); }

  /** World position of a point given in bone space (offset from the joint, rest orientation). */
  point(bone, ox, oy, oz, out) {
    rot(this.q[bone], ox, oy, oz);
    out.x = this.p[bone * 3] + R[0]; out.y = this.p[bone * 3 + 1] + R[1]; out.z = this.p[bone * 3 + 2] + R[2];
    return out;
  }
}
const arcq = (a, b) => arc(a, b); // b is a unit vector
const rotv = (q, v) => rot(q, v[0], v[1], v[2]);
const R = [0, 0, 0];
function rot(q, x, y, z) {
  const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  R[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; R[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; R[2] = z + q[3] * tz + q[0] * ty - q[1] * tx;
}
export const mixq = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = [0, 1, 2, 3].map(k => a[k] * (1 - t) + b[k] * s * t), l = Math.hypot(...q); return q.map(v => v / l); };
export const turn = (q, x, y, z) => { rot(q, x, y, z); return [R[0], R[1], R[2]]; };
/** quaternion of the frame whose x axis is (about) hx and whose y axis is exactly y */
export function basisQ(hx, y) {
  const d = hx[0] * y[0] + hx[1] * y[1] + hx[2] * y[2]; let x = [hx[0] - y[0] * d, hx[1] - y[1] * d, hx[2] - y[2] * d]; const l = Math.hypot(...x) || 1; x = x.map(v => v / l);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], t = x[0] + y[1] + z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return q;
}
