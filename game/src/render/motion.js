// Recorded human movement (assets/motion.bin, built by tools/build_motion.mjs) and the search that picks,
// several times a second, the recorded moment that best continues what a player is doing (motion matching).
import { K, NP, mirror } from './rig.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const BLOCK = 16, DIMS = 26, HV = 12, TP = 14, TD = 20; // features: feet, feet speed, hip speed, path ahead, facing ahead
const WEIGHT = [...Array(6).fill(.9), ...Array(6).fill(.75), 1.5, 1.5, ...Array(6).fill(1.15), ...Array(6).fill(.95)];
const AHEAD = [.2, .4, .6];
export const FPS = 30;

/** Real players sprint faster than the performers ran: above a jog, look for a slower run and play it quicker. */
export const matchSpeed = v => v < 3.6 ? v : 3.6 + (v - 3.6) * .27;

export class MotionDB {
  static async load(url) { const r = await fetch(url); if (!r.ok) throw new Error('motion.bin ' + r.status); return new MotionDB(await r.arrayBuffer()); }
  constructor(buf) {
    const h = new DataView(buf).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, h))), n = M.n, nf = M.nf;
    const src = new Int16Array(buf, 4 + h, n * NP), ft = new Int16Array(buf, 4 + h + n * NP * 2, n * nf), mm = new Set([K.px, K.py, K.pz, K.air]);
    const P = this.P = new Float32Array(2 * n * NP), F = new Float32Array(2 * n * DIMS); this.n = n; this.N = 2 * n; this.contact = new Uint8Array(2 * n); this.speed = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < NP; k++) P[i * NP + k] = src[i * NP + k] * (mm.has(k) ? 1e-4 : 1e-2);
      P.set(mirror(P.subarray(i * NP, i * NP + NP)), (n + i) * NP);
      const f = k => ft[i * nf + k] / 1000, a = i * DIMS, b = (n + i) * DIMS;
      for (let k = 0; k < DIMS; k++) F[a + k] = f(k);
      for (const o of [0, 6]) for (let k = 0; k < 3; k++) { const s = k ? 1 : -1; F[b + o + k] = s * f(o + 3 + k); F[b + o + 3 + k] = s * f(o + k); }
      for (let k = 12; k < DIMS; k++) F[b + k] = f(k) * (k % 2 ? 1 : -1);
      this.contact[i] = (f(26) > .5 ? 1 : 0) | (f(27) > .5 ? 2 : 0); this.contact[n + i] = (f(27) > .5 ? 1 : 0) | (f(26) > .5 ? 2 : 0); this.speed[i] = this.speed[n + i] = Math.hypot(f(HV), f(HV + 1));
    }
    this.clips = []; this.clipOf = new Uint16Array(2 * n); this.byName = {};
    for (const m of [0, 1]) for (const c of M.clips) { const k = { name: c.n, tag: c.tag, a: c.o + m * n, b: c.o + m * n + c.f - 1, mirrored: !!m }; this.clips.push(k); this.clipOf.fill(this.clips.length - 1, k.a, k.b + 1); if (!m) this.byName[c.n] = k; else this.byName[c.n + ' mirrored'] = k; }
    // scale every feature group by its spread, so that no unit dominates
    this.scale = new Float32Array(DIMS); for (const [o, l] of [[0, 6], [6, 6], [12, 2], [14, 6], [20, 6]]) { let s = 0, m = 0; const c = 2 * n * l; const mean = Array(l).fill(0); for (let i = 0; i < 2 * n; i++) for (let k = 0; k < l; k++) mean[k] += F[i * DIMS + o + k] / (2 * n); for (let i = 0; i < 2 * n; i++) for (let k = 0; k < l; k++) s += (F[i * DIMS + o + k] - mean[k]) ** 2; s = Math.sqrt(s / c) || 1; for (let k = 0; k < l; k++) this.scale[o + k] = WEIGHT[o + k] / s; void m; }
    for (let i = 0; i < 2 * n; i++) for (let k = 0; k < DIMS; k++) F[i * DIMS + k] *= this.scale[k]; this.F = F;
    // frames grouped in blocks with bounds, so most of the search can be skipped
    const B = []; this.clips.forEach((c, ci) => { if (c.tag === 'act') return; const end = c.b - 9; for (let i = c.a; i <= end; i += BLOCK) B.push([i, Math.min(end, i + BLOCK - 1), ci]); });
    this.blocks = B; this.lo = new Float32Array(B.length * DIMS); this.hi = new Float32Array(B.length * DIMS);
    B.forEach(([a, b], j) => { for (let k = 0; k < DIMS; k++) { let lo = 1e9, hi = -1e9; for (let i = a; i <= b; i++) { const v = F[i * DIMS + k]; if (v < lo) lo = v; if (v > hi) hi = v; } this.lo[j * DIMS + k] = lo; this.hi[j * DIMS + k] = hi; } });
    this.q = new Float32Array(DIMS);
  }
  /** Best frame for query q (scaled). extra(clip) adds a cost per clip; best/cost seed the search with the current frame. */
  search(q, extra, best, cost) {
    const { F, lo, hi, blocks } = this;
    for (let j = 0; j < blocks.length; j++) {
      const b = blocks[j], e = extra[b[2]]; let c = e; const o = j * DIMS; if (c >= cost) continue;
      for (let k = DIMS - 1; k >= 0; k--) { const v = q[k], d = v < lo[o + k] ? lo[o + k] - v : v > hi[o + k] ? v - hi[o + k] : 0; c += d * d; } if (c >= cost) continue;
      for (let i = b[0]; i <= b[1]; i++) { let s = e; const r = i * DIMS; for (let k = DIMS - 1; k >= 0; k--) { const d = q[k] - F[r + k]; s += d * d; if (s >= cost) break; } if (s < cost) { cost = s; best = i; } }
    }
    this.cost = cost; return best;
  }
  sample(t, out) { const i = Math.floor(t), c = this.clips[this.clipOf[i]], j = Math.min(i + 1, c.b), u = t - i, P = this.P, a = i * NP, b = j * NP; for (let k = 0; k < NP; k++) out[k] = P[a + k] + (P[b + k] - P[a + k]) * u; return out; }
}

/** Plays recorded movement for one player: where he is in the recordings, and when to jump to a better moment. */
export class Mover {
  constructor(db, seed) {
    this.db = db; this.seed = seed; const r = i => { const s = Math.sin((i + 1) * 12.9898 + seed * 781.23) * 43758.5453; return s - Math.floor(s); };
    this.taste = Float32Array.from(db.clips, (c, i) => r(i)); this.extra = new Float32Array(db.clips.length); this.r = r; this.stand(); this.jumped = false; this.rate = 1; this.amp = 1; this.mode = '';
  }
  /** the picture has cut to a man standing in his place: nothing is left of the stride he was in */
  stand() {
    const db = this.db, r = this.r, idle = db.clips.filter(c => c.tag === 'idle'), c = idle[Math.floor(r(500) * idle.length)]; this.t = c.a + Math.floor(r(501) * (c.b - c.a - 40)); this.wait = r(502) * .15; this.ax = this.az = 0; this.pvx = this.pvz = 0; this.rate = 1; this.amp = 1;
  }
  /** vx, vz: speed sideways (+ = his left) and forwards; turn: heading change still to come (radians) */
  update(dt, { vx, vz, turn = 0, ready = false, carry = false }) {
    const db = this.db, v = Math.hypot(vx, vz), m = matchSpeed(v), s = v > .01 ? m / v : 1; this.jumped = false;
    if (dt > 0) { const k = 1 - Math.exp(-dt * 14); this.ax += (clamp((vx - this.pvx) / dt, -16, 16) - this.ax) * k; this.az += (clamp((vz - this.pvz) / dt, -16, 16) - this.az) * k; } this.pvx = vx; this.pvz = vz;
    const cur = Math.floor(this.t), clip = db.clips[db.clipOf[cur]], sp = db.speed[cur], ratio = v > .5 && sp > .4 ? clamp(v / sp, .6, 2.1) : 1, want = ratio > 1 ? Math.pow(ratio, .84) : ratio, k = 1 - Math.exp(-dt * 10); this.rate += (want - this.rate) * k; this.amp += (clamp(ratio / this.rate, .85, 1.16) - this.amp) * k;
    this.t += dt * FPS * this.rate; this.wait -= dt; const end = this.t > clip.b - 1; if (end) this.t = clip.b;
    const mode = (ready ? 'r' : '') + (carry ? 'c' : '') + (v < .25 ? 's' : ''); if (mode !== this.mode) { this.mode = mode; this.wait = Math.min(this.wait, .03); const still = v < .25; db.clips.forEach((c, i) => { this.extra[i] = c.tag === 'act' ? 1e6 : (still ? 2.2 : .5) * this.taste[i] + (c.tag === 'ready' ? (ready ? 0 : 5) : ready && still ? 5 : still && c.tag !== 'idle' ? 3.5 : 0) + (c.tag === 'carry' ? (carry ? 0 : 90) : 0); }); let lo = 0; for (const e of this.extra) lo = Math.min(lo, e); this.extra.forEach((e, i) => { this.extra[i] = e - lo; }); }
    if (v < .25 && !end && clip.tag === (ready ? 'ready' : 'idle') && this.settled) return; // standing about: let the recording run on
    if (this.wait > 0 && !end) return; if (!end) { if (db.budget <= 0) return; db.budget--; } // a few searches per frame, so the load on a phone stays even
    this.settled = v < .25 && clip.tag === (ready ? 'ready' : 'idle'); this.wait = v < .25 ? .3 : .11 + this.taste[0] * .04;
    const q = db.q, i = Math.min(Math.floor(this.t), clip.b), F = db.F, S = db.scale; for (let k = 0; k < 12; k++) q[k] = F[i * DIMS + k];
    q[HV] = vx * s * S[HV]; q[HV + 1] = vz * s * S[HV + 1]; const cap = v < .25 ? 0 : 1;
    AHEAD.forEach((T, j) => { const e = .22 * (T - .22 * (1 - Math.exp(-T / .22))) * cap; q[TP + j * 2] = (vx * T + this.ax * e) * s * S[TP + j * 2]; q[TP + j * 2 + 1] = (vz * T + this.az * e) * s * S[TP + j * 2 + 1]; const a = clamp(turn * (1 - Math.exp(-8 * T)), -2.4, 2.4); q[TD + j * 2] = Math.sin(a) * S[TD + j * 2]; q[TD + j * 2 + 1] = Math.cos(a) * S[TD + j * 2 + 1]; });
    let cost = 1e9; if (!end && clip.tag !== 'act' && i <= clip.b - 9) { cost = this.extra[db.clipOf[i]] - .35; for (let k = 0; k < DIMS; k++) { const d = q[k] - F[i * DIMS + k]; cost += d * d; } }
    const best = db.search(q, this.extra, i, cost); if (Math.abs(best - this.t) > 4 || end) { this.t = best; this.jumped = true; }
  }
}
