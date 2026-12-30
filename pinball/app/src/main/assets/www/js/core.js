/* ============================================================================
   1. CONFIG. Every number worth tuning lives here.
   Units: the ball is 0.54 across and the playfield is 11 x 22. Real tables
   are about 0.51 m wide, so one unit is close to 47 mm. Speeds are units/s.
   ========================================================================== */
const CONFIG = {
  seed: 1977,                       // galaxy, hostiles, hull detail, bumper cluster and wave order
  physics: {
    hz: 600,                        // substeps per second; max travel per substep stays under half a ball radius
    ballR: 0.27,
    gravity: 20,                    // pull down the 6.5 degree slope
    railGravity: 90,                // pull along ramps per unit of height (eased from the true ~176 so ramps are makeable)
    railDrag: 2.1,                  // wireform drag, sets a readable ~13 u/s return speed
    maxSpeed: 58,
    rolling: 0.05,                  // rolling loss per second
    wallE: 0.45, rubberE: 0.72, metalE: 0.3,
    bumperKick: 15, slingKick: 13,
  },
  flipper: { length: 1.84, restDeg: -28, upDeg: 27, omegaUp: 20.5, omegaDown: 15, accel: 2400, restitution: 0.28, rBase: 0.26, rTip: 0.15, grip: 2.6 },
  plunger: { min: 22, max: 46, chargeTime: 1.05 },
  well: { radius: 2.1, idlePull: 0, litPull: 46, capture: 0.42, captureSpeed: 36, hold: 1.25 },
  rules: {
    balls: 3, ballSave: 14, multiballSave: 10,
    energyMax: 40, energyStart: 24, shieldMax: 100, shieldReboot: 60, stunTime: 1.6,
    boltDamage: 7, breachDamage: 12, bossEvery: 4,
    comboWindow: 2.5, comboMax: 8, tiltLimit: 3.1, tiltDecay: 0.45,
  },
  weapons: { cooldown: 0.2, boltSpeed: 34, ballDamage: 3, laserDamage: 1 },
  hostiles: { baseCount: 8, perWave: 1.6, maxCount: 21, march: 0.5, marchPerWave: 0.07, fireEvery: 3.4, fireFaster: 0.86, boltSpeed: 6.2 },
  boss: { hp: 34, hpPerLevel: 14, radius: 1.15, fireEvery: 3.1, shield: 14 },
  camera: { fov: 34, fovPortrait: 27, pitchLandscape: 50, pitchPortrait: 64, follow: 0.05, shake: 1 },
  light: { bloomThreshold: 1.0 },   // everything else about light belongs to the theme, in themes.js
  quality: { maxPixelRatio: 2, maxPixelRatioLite: 1.75, minPixelRatio: 0.6, targetMs: 17.5, shadows: 2048, shadowsLite: 1024 },
  audio: { master: 0.7, music: 0.32, fx: 0.9, bpm: 116 },
};

/* ============================================================================
   2. SMALL MATHS
   ========================================================================== */
/** mulberry32: a 32-bit seeded generator. The same seed always gives the same table. */
function makeRng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;
const smooth = t => t * t * (3 - 2 * t);

/* ============================================================================
   3. TABLE LAYOUT. One data set drives both the colliders and the meshes, so
   what you see is what the ball hits. x runs right, y runs up the table.
     playfield   x -5..5,  y -11..5.5, closed at the top by an arc
     arc         centre (0.5, 5.5), radius 5.5
     shooter     x 5.16..6
   ========================================================================== */
const ARC = { x: 0.5, y: 5.5, R: 5.5 };
/** Bumper clusters. Every one leaves more than a ball's width between solids. */
const BUMPER_SETS = [
  [[-1.7, 6.7], [1.5, 6.7], [0, 5.5]],
  [[-1.6, 5.9], [1.6, 5.9], [0, 6.8]],
  [[-1.9, 6.7], [0.4, 6.7], [-0.6, 5.3]],
];

function buildLayout(seed) {
  const rng = makeRng(seed ^ 0x51ab), P = CONFIG.physics;
  const L = { segs: [], arcs: [], circles: [], gates: [], spots: [], walls: [], posts: [], rails: [], drops: [], arms: [], slings: [], lanes: [], bumpers: [] };
  const seg = (ax, ay, bx, by, r, e, extra) => { const s = Object.assign({ ax, ay, bx, by, r, e, on: true }, extra); const dx = bx - ax, dy = by - ay; s.dx = dx; s.dy = dy; s.l2 = dx * dx + dy * dy || 1e-9; L.segs.push(s); return s; };
  /** A solid wall along a polyline: colliders plus an entry for the mesh builder. */
  const wall = (pts, o = {}) => { const r = o.r ?? 0.08; for (let i = 0; i < pts.length - 1; i++) seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r, o.e ?? P.wallE, { tag: o.tag }); if (!o.hidden) L.walls.push({ pts, r, h: o.h ?? 0.5, mat: o.mat ?? 'metal' }); };
  const mirror = pts => pts.map(([x, y]) => [-x, y]);

  // Outer shell. The deck around the playfield is its mesh.
  wall([[-5.15, -11.8], [-5.15, 5.5]], { r: 0.15, hidden: true });
  wall([[6.15, -11.8], [6.15, 5.5]], { r: 0.15, hidden: true });
  L.arcs.push({ x: ARC.x, y: ARC.y, R: ARC.R + 0.15, r: 0.15, a0: 0, a1: Math.PI, e: 0.18 });
  // Shooter lane divider and the rest the ball sits on.
  wall([[5.08, -11.8], [5.08, 5.25]], { r: 0.08, h: 0.62, mat: 'hull' });
  seg(5.16, -9.95, 6, -9.95, 0.08, 0.1, { tag: 'plunger' });
  // One-way gates: solid only for a ball coming from the side the normal points to.
  const gate = (ax, ay, bx, by, nx, ny) => { const s = seg(ax, ay, bx, by, 0.03, 0.25, { oneWay: true, nx, ny, tag: 'gate' }); L.gates.push(s); };
  gate(5.08, 5.3, 6.0, 6.35, -0.752, 0.659);
  gate(-1.966, 9.022, -2.65, 10.0, 0.819, 0.574);

  // Left orbit: straight guide, then an arc concentric with the shell up to the top lanes.
  wall([[-3.8, 2.6], [-3.8, 5.5]]);
  L.arcs.push({ x: ARC.x, y: ARC.y, R: 4.3, r: 0.08, a0: 125 * DEG, a1: Math.PI, e: 0.2, visible: true });
  wall([[-1.966, 9.022], [-1.55, 8.92]]);
  // Right orbit guide.
  wall([[3.8, 2.6], [3.8, 5.45]]);

  // Top lanes.
  for (const x of [-1.55, -0.52, 0.52, 1.55]) wall([[x, 8.15], [x, 8.92]], { r: 0.1, e: 0.4, mat: 'lane' });
  [-1.035, 0, 1.035].forEach((x, i) => { L.lanes.push([x, 8.5]); L.spots.push({ x, y: 8.5, r: 0.3, tag: 'lane', i }); });

  // Ramps. Low walls hold the ball out of the wedge; the open mouth hands it to a rail.
  const railPts = [[2.32, 2.3, 0], [2.5, 3.3, 0.26], [2.78, 4.7, 0.85], [3.0, 5.8, 1.45], [3.2, 6.5, 1.7], [3.85, 7.0, 1.75], [4.45, 6.4, 1.7], [4.5, 5.0, 1.6], [4.5, 2.0, 1.35], [4.5, -1.5, 1.05], [4.45, -3.4, 0.8], [3.9, -4.7, 0.5], [3.57, -5.5, 0.25]];
  for (const side of [-1, 1]) {
    const m = side < 0 ? mirror : p => p;
    wall(m([[1.5, 2.4], [2.0, 4.65], [3.8, 5.45]]), { r: 0.07, h: 0.45, mat: 'ramp' });
    wall(m([[3.08, 2.2], [3.8, 2.6]]), { r: 0.07, h: 0.45, mat: 'ramp' });
    wall(m([[3.08, 2.2], [3.3, 3.3]]), { r: 0.07, h: 0.45, mat: 'ramp' });
    L.rails.push(makeRail(railPts.map(([x, y, h]) => [x * side, y, h]), side));
  }

  // Bumpers.
  L.bumperSet = rng.int(0, BUMPER_SETS.length - 1);
  const flip = rng() < 0.5 ? -1 : 1;
  BUMPER_SETS[L.bumperSet].forEach(([x, y], i) => { const b = { x: x * (L.bumperSet === 2 ? 1 : flip), y, r: 0.55, e: 0.6, tag: 'bumper', i, kick: P.bumperKick, on: true }; L.circles.push(b); L.bumpers.push(b); });

  // Target banks, one per side. Right: drop targets (shield generators). Left: standups (arming relays).
  const A = [4.86, -1.9], B = [4.46, 0.6];
  for (const side of [1, -1]) {
    const m = side < 0 ? mirror : p => p;
    wall(m([[5.1, -2.25], A, B, [5.1, 1.35]]), { r: 0.08, h: 0.62, mat: 'hull' });
    const ux = (B[0] - A[0]) / 2.532, uy = (B[1] - A[1]) / 2.532;  // along the bank
    const nx = -uy, ny = ux;                                       // out of the bank, into play
    for (let i = 0; i < 3; i++) {
      const c = 0.45 + i * 0.8, cx = (A[0] + ux * c + nx * 0.2) * side, cy = A[1] + uy * c + ny * 0.2, hx = ux * 0.32 * side, hy = uy * 0.32;
      const s = seg(cx - hx, cy - hy, cx + hx, cy + hy, 0.06, 0.4, { tag: side > 0 ? 'drop' : 'arm', i });
      s.cx = cx; s.cy = cy; s.ang = Math.atan2(hy, hx); s.nx = nx * side; s.ny = ny;
      (side > 0 ? L.drops : L.arms).push(s);
    }
  }

  // Slingshots, inlane guides, flippers.
  for (const side of [1, -1]) {
    const m = side < 0 ? mirror : p => p;
    const T = [3.1, -4.55], O = [3.1, -6.4], N = [1.98, -7.02];
    const [t, o, n] = m([T, O, N]);
    seg(t[0], t[1], o[0], o[1], 0.12, P.rubberE); seg(o[0], o[1], n[0], n[1], 0.12, P.rubberE);
    const len = Math.hypot(n[0] - t[0], n[1] - t[1]);
    seg(t[0], t[1], n[0], n[1], 0.12, 0.5, { tag: 'sling', side, kick: P.slingKick });
    L.slings.push({ side, pts: [t, o, n], len });
    wall(m([[4.17, -4.75], [4.17, -6.8], [2.45, -7.9]]), { r: 0.08, h: 0.5 });
    L.spots.push({ x: 3.57 * side, y: -6.1, r: 0.34, tag: 'inlane', side });
    L.spots.push({ x: 4.62 * side, y: -6.3, r: 0.36, tag: 'outlane', side });
  }
  L.flippers = [new Flipper(-1), new Flipper(1)];
  L.spots.push({ x: -4.5, y: 3.4, r: 0.45, tag: 'spinner', side: -1 }, { x: 4.5, y: 3.4, r: 0.45, tag: 'spinner', side: 1 });
  L.well = { x: 0, y: 3.55 };
  return L;
}

/** Catmull-Rom through (x, y, height), resampled to equal arc length so the ball rides it as a bead on a wire. */
function makeRail(pts, side) {
  const raw = [], n = pts.length, at = i => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 40; k++) {
    const t = k / 40, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), p = [];
    for (let j = 0; j < 3; j++) p[j] = 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    raw.push(p);
  }
  raw.push(pts[n - 1].slice());
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum[i] = cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]);
  const len = cum[cum.length - 1], N = 240, S = []; let j = 0;
  for (let i = 0; i <= N; i++) { const s = len * i / N; while (j < raw.length - 2 && cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1); S.push([0, 1, 2].map(k => lerp(raw[j][k], raw[j + 1][k], f))); }
  // The apex is where potential energy peaks. Before it a slow ball rolls back out; after it, drag applies.
  let apex = 0, best = -1e9; S.forEach((p, i) => { const u = p[1] * CONFIG.physics.gravity + p[2] * CONFIG.physics.railGravity; if (u > best) { best = u; apex = i; } });
  let split = 0, bd = 1e9; S.forEach((p, i) => { const d = Math.hypot(p[0] - pts[5][0], p[1] - pts[5][1]); if (d < bd) { bd = d; split = i; } });
  return { side, S, N, len, apex, split, mouth: { x: pts[0][0], y: pts[0][1], half: 0.7 },
    pos(s, out) { const f = clamp(s / len, 0, 1) * N, i = Math.min(N - 1, f | 0), k = f - i, a = S[i], b = S[i + 1]; out.x = lerp(a[0], b[0], k); out.y = lerp(a[1], b[1], k); out.h = lerp(a[2], b[2], k); const inv = N / len; out.tx = (b[0] - a[0]) * inv; out.ty = (b[1] - a[1]) * inv; out.th = (b[2] - a[2]) * inv; return out; } };
}

/* ============================================================================
   4. PHYSICS. A ball in the plane, plus rails for anything with height.
   ========================================================================== */
class Flipper {
  constructor(side) { this.side = side; this.x = 2.15 * side; this.y = -8.25; this.ang = CONFIG.flipper.restDeg * DEG; this.prev = this.ang; this.om = 0; this.on = false; this.power = 1; }
  /** Unit vector from pivot to tip. The right flipper is the mirror of the left. */
  dir(ang = this.ang) { return [-this.side * Math.cos(ang), Math.sin(ang)]; }
  step(dt) {
    const F = CONFIG.flipper, up = F.upDeg * DEG, rest = F.restDeg * DEG;
    if (this.on && this.power > 0) { this.om = Math.min(this.om + F.accel * dt, F.omegaUp); if (this.om < 0) this.om = 0; }
    else this.om = Math.max(this.om - F.accel * dt, -F.omegaDown);
    this.ang += this.om * dt;
    if (this.ang >= up) { this.ang = up; if (this.om > 0) this.om = 0; }
    if (this.ang <= rest) { this.ang = rest; if (this.om < 0) this.om = 0; }
  }
}

let ballId = 0;
class World {
  constructor(layout, cb) { this.L = layout; this.cb = cb; this.balls = []; this.hostiles = []; this.wellPull = 0; this.tmp = {}; }
  addBall(x, y, vx = 0, vy = 0) { const b = { id: ++ballId, x, y, h: 0, vx, vy, px: x, py: y, ph: 0, mode: 'free', s: 0, v: 0, rail: null, off: 0, t: 0, inside: new Set(), still: 0, rx: 0, ry: 0 }; this.balls.push(b); return b; }

  step(dt) {
    for (const f of this.L.flippers) f.step(dt);
    for (const b of this.balls) { if (b.mode === 'free') this.free(b, dt); else if (b.mode === 'rail') this.ride(b, dt); }
    const B = this.balls, D = CONFIG.physics.ballR * 2;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.mode !== 'free' || b.mode !== 'free') continue;
      let nx = b.x - a.x, ny = b.y - a.y; const d = Math.hypot(nx, ny); if (d >= D || d < 1e-6) continue; nx /= d; ny /= d;
      const pen = (D - d) / 2; a.x -= nx * pen; a.y -= ny * pen; b.x += nx * pen; b.y += ny * pen;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (vn < 0) { const j2 = -0.95 * vn; a.vx -= nx * j2; a.vy -= ny * j2; b.vx += nx * j2; b.vy += ny * j2; if (vn < -3) this.cb.clack(a, -vn); }
    }
  }

  free(b, dt) {
    const P = CONFIG.physics, R = P.ballR, L = this.L;
    b.vy -= P.gravity * dt;
    const k = 1 - P.rolling * dt; b.vx *= k; b.vy *= k;
    // Black hole: inverse-distance pull inside its radius, so near misses visibly bend.
    if (this.wellPull > 0) { const W = CONFIG.well, dx = L.well.x - b.x, dy = L.well.y - b.y, d = Math.hypot(dx, dy); if (d < W.radius && d > 0.05) { const a = this.wellPull * (1 - d / W.radius) / Math.max(d, 0.35); b.vx += dx / d * a * dt; b.vy += dy / d * a * dt; } }
    const sp = Math.hypot(b.vx, b.vy); if (sp > P.maxSpeed) { b.vx *= P.maxSpeed / sp; b.vy *= P.maxSpeed / sp; }
    const y0 = b.y; b.x += b.vx * dt; b.y += b.vy * dt;

    for (const s of L.segs) if (s.on) this.hitSeg(b, s, R);
    for (const a of L.arcs) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), diff = d - a.R; if (Math.abs(diff) >= R + a.r) continue;
      const ang = Math.atan2(dy, dx); if (ang < a.a0 || ang > a.a1) continue;
      const sg = diff < 0 ? -1 : 1; this.resolve(b, dx / d * sg, dy / d * sg, R + a.r - Math.abs(diff), a.e, a);
    }
    for (const c of L.circles) { const dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy), m = R + c.r; if (d < m && d > 1e-6) this.resolve(b, dx / d, dy / d, m - d, c.e, c); }
    for (const f of L.flippers) this.hitFlipper(b, f, R, dt);
    for (const a of this.hostiles) { if (!a.solid) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = R + a.r; if (d < m && d > 1e-6) this.cb.hostile(b, a, dx / d, dy / d, m - d); }

    // Ramp mouths: crossing upward inside the opening hands the ball to the rail.
    for (const r of L.rails) if (b.vy > 0 && y0 < r.mouth.y && b.y >= r.mouth.y && Math.abs(b.x - r.mouth.x) < r.mouth.half) {
      r.pos(0, this.tmp); const tl = Math.hypot(this.tmp.tx, this.tmp.ty) || 1; b.mode = 'rail'; b.rail = r; b.s = 0.001; b.off = b.x - r.mouth.x; b.v = Math.max(1, (b.vx * this.tmp.tx + b.vy * this.tmp.ty) / tl); this.cb.railIn(b, r); return;
    }
    for (const s of L.spots) { const dx = b.x - s.x, dy = b.y - s.y, inn = dx * dx + dy * dy < s.r * s.r; if (inn && !b.inside.has(s)) { b.inside.add(s); this.cb.spot(b, s); } else if (!inn && b.inside.has(s) && dx * dx + dy * dy > (s.r + 0.15) ** 2) b.inside.delete(s); }
    const wx = b.x - L.well.x, wy = b.y - L.well.y; if (wx * wx + wy * wy < CONFIG.well.capture ** 2 && Math.hypot(b.vx, b.vy) < CONFIG.well.captureSpeed) this.cb.well(b);
  }

  hitSeg(b, s, R) {
    const px = b.x - s.ax, py = b.y - s.ay, t = clamp((px * s.dx + py * s.dy) / s.l2, 0, 1);
    let nx = px - s.dx * t, ny = py - s.dy * t; const d2 = nx * nx + ny * ny, m = R + s.r; if (d2 >= m * m) return;
    if (s.oneWay) { const side = px * s.nx + py * s.ny; if (side < 0 || b.vx * s.nx + b.vy * s.ny >= 0) return; this.resolve(b, s.nx, s.ny, Math.max(0, m - side), s.e, s); return; }
    const d = Math.sqrt(d2) || 1e-6; this.resolve(b, nx / d, ny / d, m - d, s.e, s);
  }

  /** Push out, reflect with a restitution that fades for soft and very hard hits, then apply any active kick. */
  resolve(b, nx, ny, pen, e, src) {
    b.x += nx * pen; b.y += ny * pen;
    const vn = b.vx * nx + b.vy * ny; if (vn >= 0) return;
    const hit = -vn, er = hit < 1.1 ? 0 : e / (1 + hit * 0.012); let out = er * hit;
    if (src.kick && hit > 1.6) out += src.kick;
    b.vx += nx * (hit + out); b.vy += ny * (hit + out);
    if (hit > 1.6) this.cb.hit(b, src, hit, nx, ny);
  }

  /** Tapered capsule against ball. The contact point's own velocity (omega x r) is what throws the ball. */
  hitFlipper(b, f, R, dt) {
    const F = CONFIG.flipper, [dx, dy] = f.dir(), px = b.x - f.x, py = b.y - f.y, t = clamp((px * dx + py * dy) / F.length, 0, 1);
    let nx = px - dx * F.length * t, ny = py - dy * F.length * t; const d = Math.hypot(nx, ny), r = lerp(F.rBase, F.rTip, t); if (d >= R + r || d < 1e-6) return; nx /= d; ny /= d;
    const om = -f.side * f.om, cx = dx * F.length * t + nx * r, cy = dy * F.length * t + ny * r, sx = -om * cy, sy = om * cx;
    b.x += nx * (R + r - d); b.y += ny * (R + r - d);
    const vn = (b.vx - sx) * nx + (b.vy - sy) * ny; if (vn >= 0) return;
    const e = -vn < 1.4 ? 0 : F.restitution, j = -(1 + e) * vn; b.vx += nx * j; b.vy += ny * j;
    if (f.om === 0) { const g = F.grip * dt, vt = b.vx * dx + b.vy * dy; b.vx -= dx * vt * g; b.vy -= dy * vt * g; }  // rubber grip slows a rolling ball, which widens the aiming window
    if (-vn > 2) this.cb.flip(b, f, -vn);
  }

  ride(b, dt) {
    const P = CONFIG.physics, r = b.rail, q = r.pos(b.s, this.tmp), past = b.s / r.len * r.N > r.apex;
    b.v += (-(P.gravity * q.ty + P.railGravity * q.th) - (past ? P.railDrag : 0.25) * b.v) * dt; b.s += b.v * dt;
    if (b.s <= 0) { b.mode = 'free'; b.x = r.mouth.x + b.off; b.y = r.mouth.y - 0.02; b.h = 0; b.vx = 0; b.vy = Math.min(-2, b.v); b.rail = null; return; }
    if (b.s >= r.len) { b.mode = 'free'; r.pos(r.len, q); b.x = q.x; b.y = q.y; b.h = 0; b.vx = 0; b.vy = -Math.min(7, Math.abs(b.v)); b.rail = null; this.cb.railOut(b, r); return; }
    r.pos(b.s, q); const k = Math.max(0, 1 - b.s / 1.6); b.x = q.x + b.off * k; b.y = q.y; b.h = q.h; b.vx = q.tx * b.v; b.vy = q.ty * b.v;
  }
}

/* ============================================================================
   5. HOSTILES. Sprites, waves and formations, all from the seed.
   ========================================================================== */
/** Mirror-symmetric invader bitmaps, 9x7 with two leg frames. Random fill weighted to the middle, then a flood fill keeps the biggest piece. */
function makeInvader(rng, heavy) {
  const W = 9, H = 7;
  for (let tries = 0; tries < 60; tries++) {
    const g = Array.from({ length: H }, () => Array(W).fill(0));
    for (let y = 0; y < H; y++) for (let x = 0; x <= 4; x++) { const c = 1 - (4 - x) / 5, v = 1 - Math.abs(y - 2.8) / 4.2; if (rng() < (heavy ? 0.42 : 0.2) + c * v * 0.78) g[y][x] = g[y][W - 1 - x] = 1; }
    g[2][4] = g[3][4] = g[4][4] = 1; g[3][3] = g[3][5] = 1;
    const seen = new Set(), st = [[3, 4]]; while (st.length) { const [y, x] = st.pop(), k = y * 16 + x; if (y < 0 || x < 0 || y >= H || x >= W || !g[y][x] || seen.has(k)) continue; seen.add(k); st.push([y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!seen.has(y * 16 + x)) g[y][x] = 0;
    const n = seen.size, wide = [...seen].some(k => (k & 15) < 2); if (n < (heavy ? 34 : 22) || n > (heavy ? 52 : 40) || !wide) continue;
    const ey = 2, ex = rng() < 0.5 ? 3 : 2; g[ey][ex] = g[ey][W - 1 - ex] = 2;             // eyes
    const f2 = g.map(r => r.slice()); f2[6] = f2[6].map((_, x) => g[6][x] ? 0 : (g[5][x] ? 1 : 0)); // second frame swaps the legs
    return [g, f2];
  }
  const g = ['001010100', '011111110', '112111211', '111111111', '011111110', '010101010', '100000001'].map(r => [...r].map(Number)); return [g, g];
}
const TYPES = {
  scout:  { hp: 1, pts: 250, r: 0.42, fire: 0.4 },
  gunner: { hp: 1, pts: 400, r: 0.42, fire: 2.4 },
  diver:  { hp: 1, pts: 500, r: 0.42, fire: 0.6 },
  tank:   { hp: 4, pts: 900, r: 0.48, fire: 1.0 },
};
const TYPE_LIST = Object.keys(TYPES);

/** Formation slots for a wave, chosen from shape generators and then centred. */
function makeWave(n, seed) {
  const rng = makeRng(seed * 31 + n * 977), H = CONFIG.hostiles, count = Math.min(H.maxCount, Math.round(H.baseCount + (n - 1) * H.perWave)), dx = 1.06, dy = 0.92, slots = [];
  const shape = n === 1 ? 'block' : rng.pick(['block', 'wedge', 'wings', 'ring', 'diamond']);
  const row = (c, y, gap = 0) => { for (let i = 0; i < c; i++) { const x = (i - (c - 1) / 2) * dx; slots.push([x + Math.sign(x) * gap, y]); } };
  if (shape === 'block') { let left = count, y = 0; while (left > 0) { const c = Math.min(5, left); row(c, y); left -= c; y++; } }
  if (shape === 'wedge') { let left = count, w = 1, y = 0; while (left > 0) { const c = Math.min(w, left, 5); row(c, y); left -= c; w += 1; y++; if (y > 4) { row(left > 5 ? 5 : left, y); break; } } }
  if (shape === 'wings') { for (let i = 0; i < count; i++) { const s = i % 2 ? 1 : -1, k = i >> 1; slots.push([s * (0.75 + (k % 3) * dx), Math.floor(k / 3) + (k % 3) * 0.45]); } }
  if (shape === 'ring') { const o = Math.min(10, count); for (let i = 0; i < o; i++) { const a = i / o * Math.PI * 2; slots.push([Math.cos(a) * 2.1, 1.7 + Math.sin(a) * 1.75]); } for (let i = o; i < count; i++) { const a = (i - o) / Math.max(1, count - o) * Math.PI * 2; slots.push([Math.cos(a) * 0.85, 1.7 + Math.sin(a) * 0.8]); } }
  if (shape === 'diamond') { let left = count, y = 0; for (const w of [1, 3, 5, 5, 4, 3]) { const c = Math.min(w, left); if (c <= 0) break; row(c, y); left -= c; y++; } }
  const top = Math.max(...slots.map(s => s[1]));
  return { shape, slots: slots.map(([x, y], i) => {
    const r = rng(); let type = 'scout';
    if (n >= 2 && r < 0.2 + n * 0.02) type = 'gunner'; else if (n >= 2 && r > 0.84 - n * 0.01) type = 'diver'; else if (n >= 3 && r > 0.72 - n * 0.01) type = 'tank';
    if (n === 1 && y === 0) type = 'gunner';
    return { x, y: 1.9 - y * dy - Math.max(0, 0), type, i, row: y / (top || 1) };
  }) };
}

/* ============================================================================
   6. GAME RULES. Owns score, waves, weapons and modes. It never touches the
   screen: it emits events that the renderer, sound and display listen to.
   ========================================================================== */
class Game {
  constructor(seed) { this.subs = []; this.time = 0; this.setSeed(seed); this.toAttract(); }
  on(fn) { this.subs.push(fn); }
  emit(type, d = {}) { for (const f of this.subs) f(type, d); }
  after(t, fn) { this.timers.push({ t, fn }); }

  setSeed(seed) {
    this.seed = seed >>> 0; this.layout = buildLayout(this.seed); this.rng = makeRng(this.seed ^ 0xbeef);
    this.world = new World(this.layout, {
      hit: (b, s, v, nx, ny) => this.onHit(b, s, v, nx, ny), hostile: (b, a, nx, ny, pen) => this.onHostile(b, a, nx, ny, pen), spot: (b, s) => this.onSpot(b, s),
      flip: (b, f, v) => this.emit('flipHit', { x: b.x, y: b.y, v }), clack: (b, v) => this.emit('clack', { x: b.x, y: b.y, v }), well: b => this.onWell(b),
      railIn: (b, r) => { b.railTop = false; this.emit('railIn', { side: r.side, v: b.v }); }, railOut: (b, r) => this.emit('railOut', { x: b.x, y: b.y, side: r.side }),
    });
    this.flippers = this.layout.flippers;
  }

  /* ---- lifecycle ---- */
  resetRun() {
    this.timers = []; this.score = 0; this.ball = 1; this.extra = 0; this.wave = 0; this.bossLevel = 0; this.aliens = []; this.boss = null; this.bolts = []; this.form = null;
    this.energy = CONFIG.rules.energyStart; this.shield = CONFIG.rules.shieldMax; this.stun = 0; this.warp = 0; this.kills = 0; this.lit = false; this.kickback = true;
    this.combo = 0; this.comboT = 0; this.cool = 0; this.multiball = false; this.tilt = 0; this.tilted = false; this.save = 0; this.charge = 0; this.charging = false; this.firing = false; this.slow = 0;
    this.turret = [0, 0]; this.lastRamp = 0; this.lastRampT = -99; this.world.balls = []; this.world.hostiles = []; this.stats = { ramps: 0, spins: 0, shots: 0, hits: 0, breaches: 0, balls: [] };
    this.resetDrops(); this.arms = [false, false, false]; this.resetBall();
    for (const f of this.flippers) { f.on = false; f.power = 1; }
  }
  resetBall() { this.mult = 1; this.lanes = [false, false, false]; this.ballKills = 0; this.ballRamps = 0; this.tilt = 0; this.tilted = false; this.save = 0; this.saveArmed = true; this.skill = this.rng.int(0, 2); this.skillOn = true; this.phase = 'lane'; this.ballT = 0; }
  resetDrops() { this.drops = [false, false, false]; for (const d of this.layout.drops) d.on = true; }
  toAttract() { this.mode = 'attract'; this.auto = true; this.resetRun(); this.serve(); this.nextWave(); this.emit('attract'); }
  start() { this.mode = 'play'; this.auto = false; this.resetRun(); this.serve(); this.emit('start'); this.after(0.6, () => this.nextWave()); }
  serve(auto = false) { const b = this.world.addBall(5.58, -9.55); b.lane = true; b.autoFire = auto ? 0.5 : 0; this.emit('serve', { auto }); return b; }

  add(points, x, y, label) { points = Math.round(points / 10) * 10; this.score += points; this.emit('score', { points, x, y, label }); }
  charge_(n) { this.energy = clamp(this.energy + n, 0, CONFIG.rules.energyMax); }
  heal(n) { this.shield = clamp(this.shield + n, 0, CONFIG.rules.shieldMax); }

  /* ---- waves ---- */
  nextWave() {
    this.wave++; this.rowDrop = 0;
    if (this.wave % CONFIG.rules.bossEvery === 0) return this.startBoss();
    const w = makeWave(this.wave, this.seed); this.form = { x: 0, y: 0, dir: this.rng() < 0.5 ? -1 : 1, total: w.slots.length, shape: w.shape, hold: 0 }; this.fireT = 3;
    this.aliens = w.slots.map(s => this.makeAlien(s.type, s.x, s.y, 0.12 * s.i)); this.syncHostiles(); this.emit('wave', { n: this.wave, count: this.aliens.length, shape: w.shape });
  }
  makeAlien(type, sx, sy, delay) { const T = TYPES[type], s = this.rng() < 0.5 ? -1 : 1; return { type, sx, sy, x: s * 9, y: 24, h: 9, hp: T.hp + Math.floor((this.wave - 1) / 5), r: T.r, state: 'enter', t: -delay, from: [s * this.rng.range(3, 11), 26, 9], bend: s * -5, flash: 0, solid: false, tilt: 0, ph: this.rng() * 6.28 }; }
  startBoss() {
    const lv = this.bossLevel, hp = CONFIG.boss.hp + lv * CONFIG.boss.hpPerLevel; this.aliens = []; this.form = { x: 0, y: 0, dir: 1, total: 6, hold: 0 };
    this.boss = { boss: true, x: 0, y: 24, h: 8, r: CONFIG.boss.radius, hp, max: hp, shielded: true, sh: CONFIG.boss.shield, t: 0, state: 'enter', flash: 0, solid: false, fireT: 3, spawnT: 7 }; this.resetDrops(); this.syncHostiles(); this.emit('boss', { n: this.wave, level: lv + 1 });
  }
  syncHostiles() { this.world.hostiles = this.boss ? [this.boss, ...this.aliens] : this.aliens; }
  waveClear() { const n = this.wave, pts = 2000 * n; this.add(pts); this.heal(25); this.charge_(8); this.emit('waveClear', { n, points: pts }); this.form = null; this.after(2.6, () => this.nextWave()); }

  /* ---- things the ball touches ---- */
  onHit(b, s, v, nx, ny) {
    const d = { x: b.x - nx * 0.27, y: b.y - ny * 0.27, v, nx, ny };
    switch (s.tag) {
      case 'bumper': this.add(100, s.x, s.y); this.charge_(0.4); this.emit('bumper', { ...d, i: s.i }); break;
      case 'sling': this.add(50); this.charge_(0.4); this.emit('sling', { ...d, side: s.side }); break;
      case 'drop': if (v > 2.2 && !this.drops[s.i]) { this.drops[s.i] = true; s.on = false; this.add(1000, s.cx, s.cy); this.charge_(2); this.emit('drop', { ...d, i: s.i }); if (this.drops.every(Boolean)) this.dropsDone(); } break;
      case 'arm': if (v > 2.2) { const fresh = !this.arms[s.i]; this.arms[s.i] = true; this.add(fresh ? 750 : 150, s.cx, s.cy); this.charge_(fresh ? 4 : 1.5); this.emit('arm', { ...d, i: s.i, fresh }); if (this.arms.every(Boolean)) { this.arms = [false, false, false]; this.charge_(14); this.kickback = true; this.emit('armed'); } } break;
      default: if (v > 4) this.emit('wall', d);
    }
  }
  dropsDone() {
    this.add(5000); this.shieldDown();
    if (!this.multiball) { this.lit = true; this.emit('lit'); } else this.after(3, () => this.resetDrops() || this.emit('dropsUp'));
  }
  onSpot(b, s) {
    if (s.tag === 'lane') {
      if (this.skillOn) { this.skillOn = false; if (s.i === this.skill) { this.add(7500, s.x, s.y); this.charge_(10); this.emit('skill', s); } }
      if (!this.lanes[s.i]) { this.lanes[s.i] = true; this.add(500, s.x, s.y); }
      this.emit('lane', s); if (this.lanes.every(Boolean)) { this.lanes = [false, false, false]; this.mult = Math.min(6, this.mult + 1); this.charge_(5); this.add(2500, 0, 8.5); this.emit('mult', { m: this.mult }); }
    } else if (s.tag === 'inlane') { this.add(250); this.heal(3); this.emit('inlane', s); }
    else if (s.tag === 'outlane') {
      if (s.side < 0 && b.vy < 0 && this.kickback) { this.kickback = false; b.kick = 0.22; this.emit('kickback', s); }
      else if (b.vy < 0) { this.add(500); this.emit('outlane', s); }
    } else if (s.tag === 'spinner') { const v = Math.abs(b.vy), n = Math.max(1, Math.round(v / 4)); this.stats.spins += n; this.add(n * 100, s.x, s.y); this.charge_(n * 0.4); this.emit('spinner', { side: s.side, v: b.vy, n }); if (b.vy > 12) { this.add(1500); this.emit('orbit', s); } }
  }
  onWell(b) {
    b.mode = 'held'; b.t = CONFIG.well.hold; b.x = this.layout.well.x; b.y = this.layout.well.y; b.vx = b.vy = 0;
    if (this.lit && !this.multiball) this.startMultiball();
    else { const k = this.rng.int(0, 2); if (k === 0) { this.charge_(12); this.add(1000); } else if (k === 1) { this.heal(30); this.add(1000); } else this.add(5000); this.emit('well', { award: ['Energy +12', 'Shield +30', 'Salvage 5,000'][k] }); }
  }
  startMultiball() { this.lit = false; this.multiball = true; this.save = CONFIG.rules.multiballSave; this.jackpots = 0; this.emit('multiball'); this.after(0.9, () => this.serve(true)); this.after(2.1, () => this.serve(true)); this.after(4, () => { this.resetDrops(); this.emit('dropsUp'); }); }
  rampDone(b) {
    const side = b.rail.side; this.stats.ramps++; this.ballRamps++; let pts = 2500, label = 'Warp';
    if (this.multiball) { pts = 10000 + 2500 * this.jackpots++; this.emit('jackpot', { points: pts }); label = 'Jackpot'; }
    else if (this.lastRamp === -side && this.time - this.lastRampT < 7) { pts *= 2; label = 'Crossfire'; }
    this.lastRamp = side; this.lastRampT = this.time; this.add(pts, b.x, b.y, label); this.charge_(3); this.warp++; this.emit('ramp', { side, warp: this.warp, label }); if (this.warp >= 3) { this.warp = 0; this.nova(); }
  }
  nova() { this.emit('nova'); const list = this.aliens.filter(a => a.state !== 'enter' || a.t > 0.6); list.forEach((a, i) => this.after(0.15 + i * 0.06, () => { if (this.aliens.includes(a)) this.damage(a, 99, 'nova'); })); if (this.boss && this.boss.state === 'fight') this.damage(this.boss, 8, 'nova'); this.bolts = this.bolts.filter(q => !q.foe); }

  onHostile(b, a, nx, ny, pen) {
    const vn = b.vx * nx + b.vy * ny, tough = a.boss || a.hp > CONFIG.weapons.ballDamage;
    if (tough) { this.world.resolve(b, nx, ny, pen, 0.7, a.boss ? { kick: 5 } : {}); if (vn > -2 || (a.hitT && this.time - a.hitT < 0.12)) return; a.hitT = this.time; }
    else if (vn < 0) { b.vx -= nx * vn * 0.45; b.vy -= ny * vn * 0.45; }        // light craft only nudge the ball
    if (a.boss && a.shielded) { this.add(500); this.chipShield(a, 2.5, b.x, b.y, nx, ny); return; }
    this.damage(a, CONFIG.weapons.ballDamage, 'ball');
  }
  damage(a, n, by) {
    if (a.dead) return; a.hp -= n; a.flash = 1;
    if (a.hp > 0) { this.add(by === 'ball' ? 200 : 50); this.emit('hurt', { x: a.x, y: a.y, boss: !!a.boss, by }); return; }
    a.dead = true;
    if (a.boss) return this.bossDown(a);
    this.aliens = this.aliens.filter(q => q !== a); this.syncHostiles(); this.kills++; this.ballKills++; this.combo = Math.min(CONFIG.rules.comboMax, this.combo + 1); this.comboT = CONFIG.rules.comboWindow;
    this.add(TYPES[a.type].pts * (by === 'ball' ? 2 : 1) * this.combo, a.x, a.y, this.combo > 1 ? 'x' + this.combo : ''); if (by === 'ball') this.charge_(1);
    this.emit('kill', { a, x: a.x, y: a.y, h: a.h, type: a.type, by, combo: this.combo }); if (!this.aliens.length && !this.boss && this.form) this.waveClear();
  }
  /** The drop targets kill the mothership's shield outright. Hammering it works too, just slowly. */
  chipShield(a, n, x, y, nx, ny) { a.sh -= n; this.emit('shielded', { x, y, nx, ny, left: a.sh / CONFIG.boss.shield }); if (a.sh <= 0) this.shieldDown(); }
  shieldDown() { const B = this.boss; if (!B || !B.shielded) return; B.shielded = false; this.emit('shieldDown', { x: B.x, y: B.y }); }
  bossDown(a) {
    this.boss = null; this.bossLevel++; this.form = null; this.bolts = this.bolts.filter(q => !q.foe); const rest = this.aliens; this.aliens = []; this.syncHostiles(); rest.forEach(q => this.emit('kill', { a: q, x: q.x, y: q.y, h: q.h, type: q.type, by: 'nova', combo: 1 }));
    const pts = 50000 * this.bossLevel; this.add(pts, a.x, a.y, 'Mothership'); if (this.bossLevel < 3 || this.bossLevel % 2) this.extra++; this.heal(100); this.charge_(40); this.slow = 0.9; this.emit('bossDown', { x: a.x, y: a.y, points: pts }); this.after(4.2, () => this.nextWave());
  }

  /* ---- controls ---- */
  flip(side, on) {
    const f = this.flippers[side < 0 ? 0 : 1]; if (f.on === on) return; f.on = on; if (this.tilted) f.power = 0; const live = f.power > 0; this.emit(on ? 'flipUp' : 'flipDown', { side, live });
    if (on && live) this.lanes = side < 0 ? [this.lanes[1], this.lanes[2], this.lanes[0]] : [this.lanes[2], this.lanes[0], this.lanes[1]];
  }
  get waiting() { return this.world.balls.find(b => b.mode === 'free' && b.lane && !b.autoFire && b.y < -9.2 && Math.abs(b.vy) < 0.8); }
  press() { if (this.waiting) { this.charging = true; this.charge = 0; this.emit('chargeOn'); } else this.firing = true; }
  release() { this.firing = false; if (this.charging) { this.charging = false; const b = this.waiting; if (b) this.launch(b, this.charge); this.charge = 0; } }
  launch(b, p) { const P = CONFIG.plunger; b.vy = lerp(P.min, P.max, clamp(p, 0, 1)); b.launched = this.time; this.emit('launch', { p }); }
  nudge(dx, dy) { if (this.mode === 'over' || this.tilted || this.phase !== 'live') return; for (const b of this.world.balls) if (b.mode === 'free' && !b.lane) { b.vx += dx * 3.4; b.vy += dy * 3.4; } this.tilt += 1; this.emit('nudge', { dx, dy, tilt: this.tilt }); if (this.tilt > CONFIG.rules.tiltLimit) { this.tilted = true; for (const f of this.flippers) { f.power = 0; } this.emit('tilt'); } }

  targets() { return [...this.aliens.filter(a => a.state !== 'enter' || a.t > 0.75), ...(this.boss && this.boss.state === 'fight' ? [this.boss] : [])]; }
  /** Turrets lead their target: solve |target + v t - muzzle| = boltSpeed * t with two fixed-point passes. */
  aim(dt) {
    const T = this.targets(); this.locked = [null, null];
    [-1, 1].forEach((side, i) => {
      const mx = side * 2.72, my = -5.85; let best = null, bs = 1e9;
      for (const a of T) { const d = Math.hypot(a.x - mx, a.y - my) + (a.state === 'dive' ? -6 : 0) + (a.boss && a.shielded ? 20 : 0) + (a.x * side < 0 ? 1.2 : 0); if (d < bs) { bs = d; best = a; } }
      let want = 0; if (best) { let tx = best.x, ty = best.y; for (let k = 0; k < 2; k++) { const t = Math.hypot(tx - mx, ty - my) / CONFIG.weapons.boltSpeed; tx = best.x + (best.vx || 0) * t; ty = best.y + (best.vy || 0) * t; } want = Math.atan2(tx - mx, ty - my); }
      this.turret[i] += clamp(want - this.turret[i], -dt * 9, dt * 9); this.locked[i] = best;
    });
  }
  fire() {
    if (this.cool > 0 || this.tilted) return; if (!this.targets().length) return; if (this.energy < 1) { this.cool = 0.4; this.emit('dry'); return; }
    this.energy -= 1; this.cool = CONFIG.weapons.cooldown; this.stats.shots++;
    [-1, 1].forEach((side, i) => { const a = this.turret[i], dx = Math.sin(a), dy = Math.cos(a), S = CONFIG.weapons.boltSpeed; this.bolts.push({ x: side * 2.72 + dx * 0.7, y: -5.85 + dy * 0.7, vx: dx * S, vy: dy * S, foe: false }); }); this.emit('laser');
  }
  hurtShield(n, x, y) {
    if (this.stun > 0 || this.phase !== 'live') return; this.shield -= n; this.emit('shieldHit', { x, y, left: this.shield });
    if (this.shield <= 0) { this.shield = 0; this.stun = CONFIG.rules.stunTime; for (const f of this.flippers) f.power = 0; this.emit('stun'); }
  }

  /* ---- fixed update, 120 Hz ---- */
  tick(dt) {
    this.time += dt; this.ballT += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;
    this.cool -= dt; this.tilt = Math.max(0, this.tilt - CONFIG.rules.tiltDecay * dt); if (this.save > 0 && this.phase === 'live') this.save -= dt;
    if (this.stun > 0 && (this.stun -= dt) <= 0) { this.shield = CONFIG.rules.shieldReboot; if (!this.tilted) for (const f of this.flippers) f.power = 1; this.emit('reboot'); }
    if (this.charging) this.charge = Math.min(1, this.charge + dt / CONFIG.plunger.chargeTime);
    if (this.auto) this.pilot(dt);
    this.world.wellPull = this.lit ? CONFIG.well.litPull : CONFIG.well.idlePull;
    const sub = Math.max(1, Math.round(CONFIG.physics.hz * dt)); for (const b of this.world.balls) { b.px = b.x; b.py = b.y; b.ph = b.h; } for (const f of this.flippers) f.prev = f.ang;
    for (let i = 0; i < sub; i++) this.world.step(dt / sub);
    this.balls(dt); this.hostilesTick(dt); this.aim(dt); if (this.firing) this.fire(); this.boltsTick(dt);
  }

  balls(dt) {
    const W = this.world, gone = [];
    for (const b of W.balls) {
      if (b.mode === 'held') { b.t -= dt; b.h = -0.5 * smooth(clamp(1 - (b.t - 0.7) / 0.5, 0, 1)); if (b.t <= 0) { const r = this.layout.rails[1]; b.mode = 'rail'; b.rail = r; b.s = r.len * 0.44; b.v = 6; b.off = 0; b.railTop = true; const q = r.pos(b.s, {}); b.x = b.px = q.x; b.y = b.py = q.y; b.h = b.ph = q.h; this.emit('eject', { x: q.x, y: q.y, h: q.h }); } continue; }
      if (b.mode === 'rail') { if (!b.railTop && b.s / b.rail.len * b.rail.N > b.rail.apex) { b.railTop = true; this.rampDone(b); } continue; }
      if (b.kick) { b.kick -= dt; b.vx = 0; b.vy = 0; b.x = -4.62; if (b.kick <= 0) { b.kick = 0; b.vy = 40; this.emit('kickFire', { x: b.x, y: b.y }); } }
      if (b.autoFire && b.y < -9.2 && Math.abs(b.vy) < 1 && (b.autoFire -= dt) <= 0) { b.autoFire = 0; this.launch(b, this.rng.range(0.55, 0.95)); }
      if (b.lane && b.x < 4.9) { b.lane = false; if (this.phase === 'lane') { this.phase = 'live'; if (this.saveArmed) { this.save = CONFIG.rules.ballSave; this.saveArmed = false; } this.emit('live'); } }
      if (!isFinite(b.x + b.y + b.vx + b.vy) || b.x < -5.6 || b.x > 6.6 || b.y > 11.6) { this.lost = (this.lost || 0) + 1; b.dead = 'lost'; gone.push(b); continue; }
      if (b.y < -11.1 && !b.lane) { b.dead = 'drain'; gone.push(b); continue; }
      // Ball search: a ball at rest that no raised flipper is holding gets a shove.
      const moving = Math.hypot(b.vx, b.vy) > 0.5 || b.lane || this.flippers.some(f => f.on && f.power); b.still = moving ? 0 : b.still + dt; if (b.still > 2.5) { b.still = 0; b.vx += this.rng.range(-6, 6); b.vy += this.rng.range(5, 10); this.searches = (this.searches || 0) + 1; this.emit('search'); }
    }
    for (const b of gone) { W.balls.splice(W.balls.indexOf(b), 1); if (b.dead === 'lost') this.serve(true); else this.drained(b); }
  }
  drained(b) {
    this.emit('drain', { x: b.x, last: !this.world.balls.length });
    if (this.save > 0 && !this.tilted && this.mode !== 'over') { this.serve(true); this.emit('saved'); return; }
    if (this.world.balls.length > 0) { if (this.world.balls.length === 1 && this.multiball) { this.multiball = false; this.emit('multiEnd'); } return; }
    this.multiball = false; this.stats.balls.push(+this.ballT.toFixed(1)); this.phase = 'bonus'; this.firing = false; this.charging = false;
    const base = this.ballKills * 250 + this.ballRamps * 500 + this.wave * 500, total = this.tilted ? 0 : base * this.mult; this.emit('bonus', { base, mult: this.mult, total, tilted: this.tilted }); if (total) this.after(1.4, () => this.add(total));
    this.after(2.8, () => {
      if (this.extra > 0) { this.extra--; this.emit('extra'); } else this.ball++;
      if (this.ball > CONFIG.rules.balls) { if (this.auto) return this.toAttract(); this.mode = 'over'; this.phase = 'over'; this.emit('over', { score: this.score, wave: this.wave }); return; }
      const lit = this.lit; this.resetBall(); this.lit = lit; this.stun = 0; for (const f of this.flippers) f.power = 1; this.shield = Math.max(this.shield, 60); this.energy = Math.max(this.energy, 12); this.serve(); this.emit('nextBall', { ball: this.ball });
    });
  }

  hostilesTick(dt) {
    const H = CONFIG.hostiles, F = this.form, live = this.phase === 'live', R = this.rng; if (!F) return;
    const inForm = this.aliens.filter(a => a.state === 'form'), pace = (H.march + H.marchPerWave * this.wave) * (1 + (1 - this.aliens.length / Math.max(1, F.total)) * 1.5) * (live ? 1 : 0.35);
    F.x += F.dir * pace * dt; let lo = 9, hi = -9, low = 9; for (const a of this.aliens) if (a.state !== 'dive') { lo = Math.min(lo, a.sx); hi = Math.max(hi, a.sx); low = Math.min(low, a.sy); }
    if (inForm.length) { if (hi + F.x > 3.35 && F.dir > 0) { F.dir = -1; if (live) F.y -= 0.26; this.emit('step'); } else if (lo + F.x < -3.35 && F.dir < 0) { F.dir = 1; if (live) F.y -= 0.26; this.emit('step'); } }
    for (const a of this.aliens) {
      const ox = a.x, oy = a.y; a.t += dt; a.flash = Math.max(0, a.flash - dt * 6); const tx = a.sx + F.x, ty = a.sy + F.y;
      if (a.state === 'enter') { const k = smooth(clamp(a.t / 1.7, 0, 1)); a.solid = k > 0.92; const m = 1 - k; a.x = a.from[0] * m * m + (tx + a.bend) * 2 * k * m * 0.5 + tx * (k * k + k * m); a.y = lerp(a.from[1], ty, k); a.h = lerp(a.from[2], 0.5, k * (2 - k)); a.tilt = clamp((a.x - ox) / dt * -0.05, -0.7, 0.7); if (a.t >= 1.7) { a.state = 'form'; a.solid = true; a.h = 0.5; } }
      else if (a.state === 'form') { a.x += (tx - a.x) * Math.min(1, dt * 9); a.y += (ty - a.y) * Math.min(1, dt * 9); a.h = 0.5 + Math.sin(this.time * 2.2 + a.ph) * 0.05; a.tilt *= 1 - Math.min(1, dt * 5); if (ty < -3.5 && live) this.dive(a); }
      else { const d = a.dive; d.t += dt; const sp = 5.4 + this.wave * 0.16; a.y -= sp * dt * (d.t < 0.45 ? -0.5 : 1); a.x += (lerp(a.x, d.x, 0.04) - a.x + Math.sin(d.t * 4 + a.ph) * 0.035) * dt * 60 * 0.6; a.x = clamp(a.x, -3.9, 3.9); a.tilt = clamp((a.x - ox) / dt * -0.09, -0.6, 0.6); if (a.y < -7.9) { this.stats.breaches++; this.emit('breach', { x: a.x, y: a.y }); this.hurtShield(CONFIG.rules.breachDamage, a.x, a.y); a.state = 'enter'; a.solid = false; a.t = -0.2; a.from = [a.x * 2, 24, 8]; a.x = a.from[0]; a.y = 24; a.h = 8; if (ty < -2) F.y = Math.min(0, F.y + 1.2); } }
      a.vx = (a.x - ox) / dt; a.vy = (a.y - oy) / dt;
    }
    if (live && inForm.length) {
      if ((this.fireT -= dt) <= 0) { this.fireT = H.fireEvery * Math.pow(H.fireFaster, this.wave - 1) * R.range(0.6, 1.4) + 0.35; let sum = 0; for (const a of inForm) sum += TYPES[a.type].fire; let p = R() * sum, a = inForm[0]; for (const q of inForm) { p -= TYPES[q.type].fire; if (p <= 0) { a = q; break; } } this.foeBolt(a.x, a.y - 0.3, R.range(-2.3, 2.3)); }
      this.diveT = (this.diveT ?? 5) - dt; if (this.wave >= 2 && this.diveT <= 0) { this.diveT = Math.max(2.2, 7 - this.wave * 0.4) * R.range(0.7, 1.3); const d = inForm.filter(a => a.type === 'diver'), a = d.length ? R.pick(d) : R.pick(inForm); if (a.type !== 'tank') this.dive(a); }
    }
    const B = this.boss; if (!B) return; B.t += dt; B.flash = Math.max(0, B.flash - dt * 5); const bx = B.x;
    if (B.state === 'enter') { const k = smooth(clamp(B.t / 3, 0, 1)); B.y = lerp(26, 0.5, k); B.h = lerp(9, 0.55, k); if (B.t > 3) { B.state = 'fight'; B.solid = true; B.t = 0; } }
    else { B.x = Math.sin(B.t * 0.55) * 1.9; B.y = 0.5 + Math.sin(B.t * 0.8) * 0.35;
      if (live) { if ((B.fireT -= dt) <= 0) { B.fireT = CONFIG.boss.fireEvery * (B.hp < B.max / 2 ? 0.65 : 1); const n = 3 + Math.min(3, this.bossLevel); for (let i = 0; i < n; i++) this.foeBolt(B.x, B.y - 0.9, lerp(-2.6, 2.6, i / (n - 1))); }
        if ((B.spawnT -= dt) <= 0) { B.spawnT = 11; if (this.aliens.length < 4) { for (let i = 0; i < 3; i++) this.aliens.push(this.makeAlien(this.bossLevel > 0 && i === 1 ? 'gunner' : 'scout', (i - 1) * 1.5, -2 - Math.abs(i - 1) * 0.5, i * 0.2)); this.form.y = 0; this.form.x = 0; this.syncHostiles(); this.emit('spawn'); } } } }
    B.vx = (B.x - bx) / dt; B.vy = 0;
  }
  dive(a) { if (a.state !== 'form') return; a.state = 'dive'; a.dive = { t: 0, x: this.rng.range(-2, 2) }; this.emit('dive', { x: a.x, y: a.y }); }
  foeBolt(x, y, tx) { const S = CONFIG.hostiles.boltSpeed + this.wave * 0.18, dx = tx - x, dy = -8.6 - y, d = Math.hypot(dx, dy) || 1; this.bolts.push({ x, y, vx: dx / d * S, vy: dy / d * S, foe: true }); this.emit('foeFire', { x, y }); }
  boltsTick(dt) {
    const keep = [];
    for (const q of this.bolts) {
      q.x += q.vx * dt; q.y += q.vy * dt; let dead = q.y > 11 || q.x < -5 || q.x > 6;
      if (q.foe) { for (const b of this.world.balls) if (b.mode === 'free' && Math.hypot(b.x - q.x, b.y - q.y) < 0.42) { dead = true; this.add(100, q.x, q.y); this.emit('deflect', { x: q.x, y: q.y }); break; } if (!dead && q.y < -8.35) { dead = true; this.hurtShield(CONFIG.rules.boltDamage, q.x, q.y); } }
      else if (!dead) for (const a of this.world.hostiles) { if (a.dead || (a.state === 'enter' && a.h > 1.2)) continue; if (Math.hypot(a.x - q.x, a.y - q.y) < a.r + 0.14) { dead = true; this.stats.hits++; if (a.boss && a.shielded) this.chipShield(a, 0.25, q.x, q.y, 0, -1); else { this.emit('spark', { x: q.x, y: q.y }); this.damage(a, CONFIG.weapons.laserDamage, 'laser'); } break; } }
      if (!dead) keep.push(q);
    }
    this.bolts = keep;
  }

  /** Autopilot for attract mode and for the automated checks. It flips when a falling ball reaches the useful part of a flipper. */
  pilot(dt) {
    const F = CONFIG.flipper; this.pt = this.pt || [0, 0]; this.aimT = this.aimT || 0.6;
    this.flippers.forEach((f, i) => {
      this.pt[i] -= dt; let hit = false; const [dx, dy] = f.dir();
      for (const b of this.world.balls) { if (b.mode !== 'free' || b.lane || b.vy > 5) continue; const px = b.x + b.vx * 0.012 - f.x, py = b.y + b.vy * 0.012 - f.y, t = (px * dx + py * dy) / F.length, n = Math.abs(px * dy - py * dx); if (t > this.aimT && t < 1.12 && n < 0.66 && py > -1.3) hit = true; }
      if (hit && this.pt[i] < -0.12) { this.aimT = this.rng.range(0.5, 0.92); this.pt[i] = 0.13; this.flip(f.side, true); } else if (this.pt[i] <= 0 && f.on) this.flip(f.side, false);
    });
    const w = this.waiting; if (w && !this.charging) { this.pw = (this.pw || 0) + dt; if (this.pw > 0.8) { this.pw = 0; this.press(); this.pg = this.rng.range(0.35, 0.95); } } if (this.charging && this.charge >= this.pg) this.release();
    if (!this.charging) this.firing = this.phase === 'live' && this.energy > 10 && (this.time % 4) < 1.1;
  }
}

export { CONFIG, makeRng, clamp, lerp, smooth, DEG, ARC, BUMPER_SETS, buildLayout, World, Flipper, makeInvader, makeWave, TYPES, TYPE_LIST, Game };
