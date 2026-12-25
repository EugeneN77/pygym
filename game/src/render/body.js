// A body with weight: used from the moment of a tackle until the player is back on his feet. Joints are masses held together
// by bones, muscles pull them towards a pose, and gravity, turf, momentum and the other man decide the rest.
import { NB, BONE as B, RADIUS, Rig, basisQ, qmul, turn, mixq as mix } from './rig.js';

const N = NB + 1, TOP = NB, SUB = 1 / 120, ITER = 5; // TOP: crown of the head
const MASS = [11, 6, 7, 11, 2, 4, 2, 2.4, 1.6, .8, 2, 2.4, 1.6, .8, 7, 4, 1.8, .6, 7, 4, 1.8, .6, 2], W = MASS.map(m => 1 / m), RAD = [...RADIUS.map((r, i) => i < 4 ? r - .01 : r), .07];
const LINKS = [ // [a, b, stiffness]: bones, then braces that give the trunk its volume
  ...[[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, TOP], [3, 6], [6, 7], [7, 8], [8, 9], [3, 10], [10, 11], [11, 12], [12, 13], [0, 14], [14, 15], [15, 16], [16, 17], [0, 18], [18, 19], [19, 20], [20, 21], [14, 18], [7, 11]].map(l => [...l, 1]),
  ...[[1, 14], [1, 18], [2, 7], [2, 11], [4, 7], [4, 11], [0, 2], [1, 3]].map(l => [...l, .7]), ...[[14, 7], [18, 11], [14, 11], [18, 7], [0, 3], [3, 5], [3, TOP], [5, 7], [5, 11], [15, 17], [19, 21]].map(l => [...l, .16])];
const APART = [[9, 7, .30], [13, 11, .30], [16, 14, .34], [20, 18, .34], [15, 19, .17], [16, 20, .16], [17, 21, .14], [15, 3, .34], [19, 3, .34], [8, 1, .2], [12, 1, .2], [9, 5, .17], [13, 5, .17], [16, 19, .14], [20, 15, .14], [9, 0, .16], [13, 0, .16]];
const CAPS = [[0, 3, .135], [14, 15, .085], [18, 19, .085], [15, 16, .06], [19, 20, .06], [7, 8, .055], [11, 12, .055], [5, TOP, .10]]; // what other bodies bump into
const MUSCLE = [0, .3, .3, .3, .6, .7, .5, .5, .8, .8, .5, .5, .8, .8, .3, .7, .8, .9, .3, .7, .8, .9, .7];

const sub = (a, i, j) => [a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Body {
  constructor(rig) {
    this.rig = rig; const j = this.j = new Float32Array(N * 3); j.set(rig.j); for (let k = 0; k < 3; k++) j[TOP * 3 + k] = rig.j[B.head * 3 + k] + (k === 1 ? .17 : 0);
    this.len = LINKS.map(([a, b]) => Math.hypot(...sub(j, a, b))); this.x = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.want = new Float32Array(N * 3); this.model = new Rig(rig.j); this.on = false;
    const up0 = unit(sub(j, B.s2, B.pelvis)), upC = unit(sub(j, B.neck, B.s2)); this.restP = inv(basisQ(unit(sub(j, B.tL, B.tR)), up0)); this.restC = inv(basisQ(unit(sub(j, B.uL, B.uR)), upC)); this.dirs = {}; for (const [a, b] of [[4, 5], [5, TOP], [6, 7], [10, 11], [16, 17], [20, 21]]) this.dirs[a] = unit(sub(j, b, a));
    this.hold = []; this.qs = Array.from({ length: NB }, () => [0, 0, 0, 1]);
  }
  /** Take over from the animated pose: before = joint positions one frame (dt) earlier; push: extra speed, spin: extra turn (radians a second). */
  /** prop = how much of his weight his legs still carry at the hit; it is gone after .8 s */
  start(before, dt, push = [0, 0, 0], spin = null, prop = 0) { this.prop = prop;
    const R = this.rig, x = this.x, o = this.o; const top = (q, p) => { const t = turn(q[5], 0, .17, 0); return [p[15] + t[0], p[16] + t[1], p[17] + t[2]]; };
    x.set(R.p); const T = top(R.q, R.p); for (let k = 0; k < 3; k++) x[TOP * 3 + k] = T[k];
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const s = i === TOP ? 5 : i, v = clamp((R.p[s * 3 + k] - before[s * 3 + k]) / dt, -11, 11) + push[k] * (i < 14 || i === TOP ? 1.15 : .8); o[i * 3 + k] = x[i * 3 + k] - v * SUB; }
    if (spin) for (let i = 0; i < N; i++) { const q = i * 3, w = cross(spin, [x[q] - x[0], x[q + 1] - x[1], x[q + 2] - x[2]]); for (let k = 0; k < 3; k++) o[q + k] -= w[k] * SUB; }
    this.qs.forEach((q, i) => { for (let k = 0; k < 4; k++) q[k] = R.q[i][k]; }); this.on = true; this.t = 0; this.acc = 0; this.hold.length = 0; this.still = 0;
  }
  frame() { return qmul([0, 0, 0, 1], basisQ(unit(sub(this.x, B.tL, B.tR)), unit(sub(this.x, B.s2, B.pelvis))), this.restP); }

  /** P: pose the muscles aim for, tone: how hard (0..1), root {x,z,k}: where the match wants him, others: bodies he can bump into */
  step(dt, P, tone, root, others) {
    if (!this.on) return; this.t += dt; this.acc = Math.min(this.acc + dt, .05); const M = this.model; M.place(P, 0, 0, 0); const w = this.want, T = turn(M.q[5], 0, .17, 0), mi = inv(M.q[0]);
    for (let i = 0; i < N; i++) { const s = i === TOP ? 5 : i, a = [0, 1, 2].map(k => M.p[s * 3 + k] - M.p[k] + (i === TOP ? T[k] : 0)), r = turn(mi, a[0], a[1], a[2]); w[i * 3] = r[0]; w[i * 3 + 1] = r[1]; w[i * 3 + 2] = r[2]; }
    while (this.acc >= SUB) { this.acc -= SUB; this.sub(tone, root, others); }
    this.pose(P);
  }
  sub(tone, root, others) {
    const { x, o, want } = this, u = Math.min(1, this.t / .8), g = 9.81 * SUB * SUB * (1 - (this.prop || 0) * (1 - u * u * (3 - 2 * u)) * clamp((1.14 - x[1]) / .1, 0, 1)); // (legs carry nobody who is off the ground)
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const q = i * 3 + k, v = clamp((x[q] - o[q]) * .9965, -.11, .11); o[q] = x[q]; x[q] += v - (k === 1 ? g : 0); }
    // muscles: pull towards the pose, relative to his own hips, without pushing the whole body about
    const F = this.frame(), net = [0, 0, 0]; let m = 0; const dx = new Float32Array(N * 3);
    for (let i = 1; i < N; i++) { const t = turn(F, want[i * 3], want[i * 3 + 1], want[i * 3 + 2]), a = Math.min(.5, tone * MUSCLE[i] * .16); m += MASS[i]; for (let k = 0; k < 3; k++) { const d = clamp((x[k] + t[k] - x[i * 3 + k]) * a, -.03, .03); dx[i * 3 + k] = d; net[k] += d * MASS[i]; } }
    m += MASS[0]; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) dx[i * 3 + k] -= net[k] / m;
    calm(x, dx, m); for (let i = 0; i < N * 3; i++) { x[i] += dx[i]; o[i] += dx[i] * .75; }
    // stiffness of flesh: limbs lose speed relative to the whole body, the body itself keeps its momentum
    for (let i = 0; i < N * 3; i++) dx[i] = -(x[i] - o[i]) * .035; const av = [0, 0, 0]; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) av[k] += dx[i * 3 + k] * MASS[i] / m; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) dx[i * 3 + k] -= av[k]; calm(x, dx, m); for (let i = 0; i < N * 3; i++) o[i] -= dx[i];
    if (root) { const rx = clamp((root.x - x[0]) * root.k, -.02, .02), rz = clamp((root.z - x[2]) * root.k, -.02, .02); for (let i = 0; i < N; i++) { x[i * 3] += rx; x[i * 3 + 2] += rz; } }
    for (let it = 0; it < ITER; it++) {
      for (const h of this.hold) { const y = h.body ? h.body.x : null, a = h.i * 3, d = [0, 1, 2].map(k => (y ? y[h.j * 3 + k] : h.at[k]) + (h.off ? h.off[k] : 0) - x[a + k]), l = Math.hypot(...d), e = l - h.r; if (e <= 0) continue; const wa = W[h.i], wb = y ? W[h.j] : 0, s = clamp(e * h.k, 0, .02) / l / (wa + wb); for (let k = 0; k < 3; k++) { x[a + k] += d[k] * s * wa; if (y) y[h.j * 3 + k] -= d[k] * s * wb; } }
      LINKS.forEach(([a, b, s], n) => link(x, a, b, this.len[n], s)); for (const [a, b, r] of APART) { const d = sub(x, a, b); if (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] < r * r) link(x, a, b, r, .5); }
      this.knees(F);
      for (let i = 0; i < N; i++) { const q = i * 3; if (x[q + 1] < RAD[i]) { x[q + 1] = RAD[i]; const f = i > 13 ? .5 : .3; o[q] += (x[q] - o[q]) * f * .4; o[q + 2] += (x[q + 2] - o[q + 2]) * f * .4; } }
      if (it === ITER - 1) for (const b of others) if (b !== this && b.on) bump(this, b);
    }
  }
  knees(F) { // knees only bend one way, and hips do not fold backwards
    const x = this.x, px = turn(F, 1, 0, 0), pf = turn(F, 0, 0, 1);
    for (const t of [14, 18]) {
      const h = t * 3, n = h + 3, a = h + 6, leg = unit(sub(x, t + 2, t)), fw = unit(cross(leg, px)), off = [0, 1, 2].map(k => x[n + k] - (x[h + k] + x[a + k]) / 2), s = dot(off, fw); if (s < .006) { const c = (.006 - s) * .5; for (let k = 0; k < 3; k++) { x[n + k] += fw[k] * c * .6; x[h + k] -= fw[k] * c * .3; x[a + k] -= fw[k] * c * .7; } }
      const back = dot(sub(x, t + 1, t), pf); if (back < -.14) for (let k = 0; k < 3; k++) x[n + k] += pf[k] * (-.14 - back) * .3;
    }
  }
  /** Joint positions back to bone rotations. */
  pose(P) {
    const R = this.rig, x = this.x, q = R.q, al = R.al; R.p.set(x.subarray(0, NB * 3)); const set = (i, v) => { const b = q[i]; b[0] = v[0]; b[1] = v[1]; b[2] = v[2]; b[3] = v[3]; }, E = [0, 0, 0, 1];
    const pel = this.frame(), chest = qmul([0, 0, 0, 1], basisQ(unit(sub(x, B.uL, B.uR)), unit(sub(x, B.neck, B.s2))), this.restC); set(0, pel); set(1, mix(pel, chest, .33)); set(2, mix(pel, chest, .67)); set(3, chest);
    const swing = (i, from, to) => { const d = this.dirs[i], c = turn(from, d[0], d[1], d[2]); set(i, qmul(E.slice(), arc(c, unit(sub(x, to, i))), from)); }; swing(4, chest, 5); swing(5, q[4], TOP); swing(6, chest, 7); swing(10, chest, 11);
    for (const [s, u, sg, up] of [['L', 7, -1, 'u'], ['R', 11, -1, 'u'], ['L', 14, 1, 't'], ['R', 18, 1, 't']]) {
      const d1 = unit(sub(x, u + 1, u)), d2 = unit(sub(x, u + 2, u + 1)), c = cross(d1, d2), l = Math.hypot(...c), par = turn(up === 't' ? pel : chest, 1, 0, 0), w = clamp((l - .12) / .3, 0, 1), old = this['h' + u] || par; let hx = unit([0, 1, 2].map(k => c[k] / (l || 1) * sg * w + old[k] * (1 - w) + par[k] * .02)); this['h' + u] = hx;
      const lo = up === 'u' ? 'f' : 'k', C1 = basisQ(hx, d1.map(v => -v)), C2 = basisQ(hx, d2.map(v => -v)); set(u, qmul(E.slice(), C1, al[up + s])); if (up === 'u') { const a = (s === 'L' ? 1 : -1) * -36 * Math.PI / 360; set(u + 1, qmul(E.slice(), qmul(E.slice(), C2, [0, Math.sin(a), 0, Math.cos(a)]), al[lo + s])); } else set(u + 1, qmul(E.slice(), C2, al[lo + s]));
      if (up === 'u') set(u + 2, qmul(E.slice(), q[u + 1], R.local(u + 2, P))); else { swing(u + 2, q[u + 1], u + 3); set(u + 3, q[u + 2]); }
    }
    if (this.t < .2) { const w = this.t / .2, k = w * w * (3 - 2 * w); for (let i = 0; i < NB; i++) set(i, mix(this.qs[i], q[i], k)); }
  }
}
/** Remove the overall turn from a set of small moves: muscles cannot spin a body in the air. */
function calm(x, d, m) {
  const c = [0, 0, 0], L = [0, 0, 0]; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) c[k] += x[i * 3 + k] * MASS[i] / m; let a = 0, b = 0, e = 0, f = 0, g = 0, h = 0;
  for (let i = 0; i < N; i++) { const q = i * 3, X = x[q] - c[0], Y = x[q + 1] - c[1], Z = x[q + 2] - c[2], w = MASS[i]; L[0] += w * (Y * d[q + 2] - Z * d[q + 1]); L[1] += w * (Z * d[q] - X * d[q + 2]); L[2] += w * (X * d[q + 1] - Y * d[q]); a += w * (Y * Y + Z * Z); b += w * (X * X + Z * Z); e += w * (X * X + Y * Y); f -= w * X * Y; g -= w * X * Z; h -= w * Y * Z; }
  a += .3; b += .3; e += .3; const A = b * e - h * h, B2 = g * h - f * e, C = f * h - b * g, D = a * A + f * B2 + g * C, o = [(A * L[0] + B2 * L[1] + C * L[2]) / D, (B2 * L[0] + (a * e - g * g) * L[1] + (f * g - a * h) * L[2]) / D, (C * L[0] + (f * g - a * h) * L[1] + (a * b - f * f) * L[2]) / D];
  for (let i = 0; i < N; i++) { const q = i * 3, X = x[q] - c[0], Y = x[q + 1] - c[1], Z = x[q + 2] - c[2]; d[q] -= o[1] * Z - o[2] * Y; d[q + 1] -= o[2] * X - o[0] * Z; d[q + 2] -= o[0] * Y - o[1] * X; }
}
function link(x, a, b, len, s) { const i = a * 3, j = b * 3, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (l - len) / l * s / (W[a] + W[b]), wa = k * W[a], wb = k * W[b]; x[i] += dx * wa; x[i + 1] += dy * wa; x[i + 2] += dz * wa; x[j] -= dx * wb; x[j + 1] -= dy * wb; x[j + 2] -= dz * wb; }
function bump(A, C) { // capsule against capsule
  const x = A.x, y = C.x; if (Math.abs(x[0] - y[0]) > 1.9 || Math.abs(x[2] - y[2]) > 1.9) return;
  for (const [a, b, r] of CAPS) for (const [c, d, s] of CAPS) {
    const P = [x[a * 3], x[a * 3 + 1], x[a * 3 + 2]], Q = [y[c * 3], y[c * 3 + 1], y[c * 3 + 2]], u = sub(x, b, a), v = sub(y, d, c), w = [P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]], uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), uw = dot(u, w), vw = dot(v, w), D = uu * vv - uv * uv;
    let p = D > 1e-7 ? clamp((uv * vw - vv * uw) / D, 0, 1) : .5; const t = clamp((uv * p + vw) / vv, 0, 1); p = clamp((uv * t - uw) / uu, 0, 1);
    const n = [0, 1, 2].map(k => w[k] + u[k] * p - v[k] * t), l = Math.hypot(...n), e = r + s - l; if (e <= 0 || l < 1e-5) continue; const m = Math.min(e, .03) * .4 / l;
    for (let k = 0; k < 3; k++) { const f = n[k] * m; x[a * 3 + k] += f * (1 - p); x[b * 3 + k] += f * p; y[c * 3 + k] -= f * (1 - t); y[d * 3 + k] -= f * t; }
  }
}
const inv = q => [-q[0], -q[1], -q[2], q[3]];
const arc = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b); if (w < 1e-4) return [1, 0, 0, 0]; const n = Math.hypot(...c, w); return [c[0] / n, c[1] / n, c[2] / n, w / n]; };
