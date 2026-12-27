import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GeoBuilder } from '../core/geo.js';
import { RNG, noise3, fbm, clamp, smooth, TAU } from '../core/rng.js';
import { Scatter, place } from './scatter.js';

// Atlas cells, inset by a texel so mips do not bleed: bough, fern frond, split leaf, creeper
const e = 0.004, CELL = { bough: [e, e, 0.5 - e, 0.5 - e], fern: [0.5 + e, e, 1 - e, 0.5 - e], broad: [e, 0.5 + e, 0.5 - e, 1 - e], creeper: [0.5 + e, 0.5 + e, 1 - e, 1 - e], solid: [0.225, 0.62, 0.235, 0.70] };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** Leaf card with random roll whose normals point away from the cluster centre. */
function leafCard(b, p, center, size, rng, cell = CELL.bough, shade = 1) {
  const n = p.clone().sub(center).normalize(), r = V(rng.range(-1, 1), rng.range(-0.3, 0.3), rng.range(-1, 1)).normalize();
  const up = n.clone().multiplyScalar(0.8).add(V(rng.range(-0.6, 0.6), rng.range(-0.55, 0.35), rng.range(-0.6, 0.6))).normalize();
  r.addScaledVector(up, -r.dot(up)).normalize(); n.y += 0.35; n.normalize();
  const k = shade * rng.range(0.8, 1.15); b.tint = [k, k, k * 0.95];
  b.card(p.clone().addScaledVector(up, -size * 0.45), r, up, size, size, cell, n, 1, 0.5);
}
/** Curtain of creeper: crossed strips hanging from a point, freer towards the tip. */
function curtain(b, x, y, z, len, rng, w = 1.1) {
  const seg = 2.3, n = Math.max(1, Math.round(len / seg)), a = rng.range(0, TAU);
  for (let c = 0; c < 2; c++) { const r = V(Math.cos(a + c * 1.57), 0, Math.sin(a + c * 1.57)), N = V(-r.z, 0.3, r.x).normalize();
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, k = 0.62 + 0.38 * t1; b.tint = [k, k, k]; b.card(V(x, y - len * t1, z), r, UP, w * (1 - t1 * 0.35), (len / n) * 1.04, CELL.creeper, N, t0 * 1.6, t1 * 1.6); } }
}

/** Emergent tree: buttressed bole, sweeping limbs, cloud-like crowns, lianas. */
function giantTree(rng, lod) {
  const T = new GeoBuilder(), B = new GeoBuilder(); B.extra = [];
  const H = 27, seg = lod ? 7 : 26, k = 5, ph = rng.range(0, TAU), lean = V(rng.range(-2, 2), 0, rng.range(-2, 2));
  const at = (t) => [lean.x * t * t + Math.sin(t * 5 + ph) * 0.35 * t, -1 + H * t, lean.z * t * t + Math.cos(t * 4 + ph) * 0.35 * t];
  const ts = lod ? [0, 0.07, 0.25, 0.65, 1] : [0, 0.03, 0.06, 0.1, 0.15, 0.22, 0.32, 0.46, 0.62, 0.8, 1];
  T.loft(ts.map((t) => ({ c: at(t), r: 1.25 - 0.55 * t })), seg, lod ? (th, i) => (i === 0 ? 2.1 : i === 1 ? 1.4 : 1) : (th, i) => { const y = ts[i] * H; return 1 + 3.1 * Math.exp(-y * 0.42) * Math.pow(Math.max(0, Math.cos(k * th + ph) * 0.5 + 0.5), 5) + 0.06 * Math.sin(th * 3 + i); }, { uvU: 1.6, vScale: 0.4 });
  const limbs = lod ? 4 : 8, crowns = [];
  for (let i = 0; i < limbs; i++) {
    const t0 = 0.62 + 0.38 * (i / limbs), a = i * 2.4 + ph, len = rng.range(7, 12) * (1.15 - 0.4 * (i / limbs)), o = V(...at(t0)), d = V(Math.cos(a), 0, Math.sin(a)), pts = [];
    for (let j = 0; j <= 4; j++) { const s = j / 4; pts.push({ c: [o.x + d.x * len * s, o.y + len * (0.18 * s + 0.42 * s * s) + Math.sin(s * 7 + i) * 0.25, o.z + d.z * len * s], r: 0.46 * (1 - s * 0.78) }); }
    T.loft(pts, lod ? 4 : 7, null, { uvU: 1.6, vScale: 0.4 }); const tip = V(...pts[4].c), mid = V(...pts[3].c); crowns.push([tip.clone().add(V(0, 1.6, 0)), rng.range(4.2, 5.8)], [mid.add(V(rng.range(-2, 2), 2.4, rng.range(-2, 2))), rng.range(3.2, 4.4)]);
    if (!lod && i % 2) curtain(B, tip.x * 0.8, tip.y, tip.z * 0.8, rng.range(7, 15), rng, 1.3);
  }
  crowns.push([V(...at(1)).add(V(0, 5, 0)), 6]);
  const mid = V(lean.x, H + 1, lean.z), per = lod ? 7 : 26, size = lod ? 6.8 : 4.3;
  for (const [c, r] of crowns) for (let i = 0; i < per; i++) {
    const y = rng.range(-0.45, 1), a = rng.range(0, TAU), q = Math.sqrt(1 - y * y), rr = r * rng.range(0.62, 1), p = V(c.x + Math.cos(a) * q * rr * 1.25, c.y + y * rr * 0.62, c.z + Math.sin(a) * q * rr * 1.25);
    leafCard(B, p, c, size * rng.range(0.75, 1.15), rng, CELL.bough, 0.5 + 0.45 * smooth(-0.5, 0.9, y) + 0.12 * smooth(4, 15, p.distanceTo(mid)));
  }
  return [T.build(), B.build()];
}
function understoryTree(rng, lod) {
  const T = new GeoBuilder(), B = new GeoBuilder(); B.extra = []; const H = 7.5, ph = rng.range(0, TAU);
  const at = (t) => [Math.sin(t * 2.6 + ph) * 0.9 * t, -0.4 + H * t, Math.cos(t * 2.2 + ph) * 0.9 * t];
  T.loft([0, 0.12, 0.4, 0.7, 1].map((t, i) => ({ c: at(t), r: [0.42, 0.24, 0.19, 0.15, 0.09][i] })), lod ? 5 : 8, null, { uvU: 0.8, vScale: 0.5 });
  const n = lod ? 5 : 7; for (let i = 0; i < n; i++) {
    const t = 0.5 + 0.5 * (i / n), a = i * 2.4 + ph, l = rng.range(2, 3.6), o = V(...at(t)), c = V(o.x + Math.cos(a) * l, o.y + l * 0.55, o.z + Math.sin(a) * l); if (!lod) T.loft([{ c: o.toArray(), r: 0.1 }, { c: c.toArray(), r: 0.03 }], 5, null, { uvU: 0.8 });
    for (let j = 0; j < (lod ? 4 : 13); j++) { const p = c.clone().add(V(rng.range(-1, 1), rng.range(-0.45, 0.8), rng.range(-1, 1)).multiplyScalar(1.7)); leafCard(B, p, c, (lod ? 3.8 : 2.5) * rng.range(0.8, 1.15), rng, CELL.bough, 0.62 + 0.3 * (p.y - c.y)); }
  }
  return [T.build(), B.build()];
}
/** Bent frond: a strip whose curvature increases towards the tip. */
function frond(b, a, len, w, rise, droop, cell, seg, y0 = 0, tint = 1, r0 = 0) {
  const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), base = b.count; let x = r0, y = y0, ang = rise;
  for (let i = 0; i <= seg; i++) { const t = i / seg, n = V(-d.x * Math.sin(ang), Math.cos(ang), -d.z * Math.sin(ang)), v = cell[1] + (cell[3] - cell[1]) * t; b.sway = t * t * 0.6; const k = tint * (0.55 + 0.45 * t); b.tint = [k, k, k];
    for (const [q, u] of [[-0.5, cell[0]], [0.5, cell[2]]]) b.vert(d.x * x + s.x * w * q, y, d.z * x + s.z * w * q, n.x, n.y, n.z, u, v);
    x += Math.cos(ang) * len / seg; y += Math.sin(ang) * len / seg; ang -= droop / seg; if (i) b.quadIdx(base + i * 2 - 2, base + i * 2, base + i * 2 + 1, base + i * 2 - 1); }
}
function treeFern(rng) {
  const T = new GeoBuilder(), B = new GeoBuilder(); B.extra = []; const H = 4.2, lx = rng.range(-0.5, 0.5);
  T.loft([0, 0.1, 0.5, 1].map((t, i) => ({ c: [lx * t * t, -0.3 + H * t, 0], r: [0.34, 0.2, 0.15, 0.17][i] })), 8, null, { uvU: 0.6, vScale: 0.9 });
  B.push(lx, H - 0.35, 0); for (let i = 0; i < 13; i++) frond(B, i * 2.4, rng.range(2.4, 3.3), 1.35, rng.range(0.55, 1.1), 1.75, CELL.fern, 5, 0, rng.range(0.8, 1.1)); B.pop();
  return [T.build(), B.build()];
}
const one = (fn) => { const b = new GeoBuilder(); b.extra = []; fn(b); return b.build(); };

export function buildJungle(rng, S, mats, col, ground, props, density) {
  const J = CONFIG.jungle, k = S.court, scatters = [], N = (n) => Math.round(n * density);
  const inCourt = (x, z, m = 0) => Math.abs(x) < k.x + m && z > k.z0 - 8 - m && z < k.z1 + m;
  const inChurch = (x, z, m = 0) => Math.abs(x) < S.aisleX + 3 + m && z > S.naveEnd - 11 - m && z < 6 + m || Math.abs(x) < S.towerX + 6.5 + m && Math.abs(z + 5) < 8 + m;
  const gate = (x, z) => Math.abs(x) < 7 && z > k.z1 - 4 && z < k.z1 + 45;
  const spots = (n, r0, r1, gap, ok, cx = 0, cz = -4) => { const out = []; for (let t = 0; t < n * 30 && out.length < n; t++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.range(r0 * r0, r1 * r1)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (ok(x, z) && out.every(([u, v]) => (u - x) ** 2 + (v - z) ** 2 > gap * gap)) out.push([x, z]); } return out; };
  const free = (m) => (x, z) => !inCourt(x, z, m) && !inChurch(x, z, m) && !gate(x, z);
  const tall = (list, s0, s1, r) => list.map(([x, z]) => { const s = rng.range(s0, s1); if (r && Math.hypot(x, z) < 90) col.circle(x, z, r * s); return place(x, ground(x, z), z, rng.range(0, TAU), [s, s * rng.range(0.9, 1.15), s]); });

  // keep a gap in the canopy where the sun comes from, so light reaches the court and west front
  const sa = CONFIG.light.sunAzimuth * Math.PI / 180, corridor = (x, z, z0, d0, d1, half) => { const d = x * Math.sin(sa) + (z - z0) * Math.cos(sa), l = Math.abs(x * Math.cos(sa) - (z - z0) * Math.sin(sa)); return d > d0 && d < d1 && l < half; };
  const lane = (x, z) => corridor(x, z, 14, 24, 92, 30) || corridor(x, z, (S.naveStart + S.naveEnd) / 2, 14, 54, -S.naveEnd / 2);
  // and keep the long view from the establishing shot to the west front open (crowns are about 9 m wide)
  const sight = (x, z) => z > S.court.z1 && Math.abs(x + 4) < 12 + 22 * Math.max(0, (S.court.z1 + 46 - z) / (S.court.z1 + 46));
  const sunny = (x, z) => free(5)(x, z) && !sight(x, z) && (!lane(x, z) || rng.chance(0.10));
  const seed = rng.fork('tree'), gA = giantTree(seed, 0), gL = giantTree(seed.fork('l'), 1), uA = understoryTree(seed, 0), uL = understoryTree(seed.fork('u'), 1), pA = treeFern(seed);
  const parts = (g) => [[g[0], mats.bark], [g[1], mats.leaf]];
  scatters.push(new Scatter('giants', tall(spots(N(J.giants), 34, 112, 10, sunny), 0.85, 1.35, 2.2), 17, [{ parts: parts(gA), dist: 62 }, { parts: parts(gL), dist: 999 }], { height: 18 }));
  scatters.push(new Scatter('forest', tall(spots(N(J.farTrees), 105, 235, 7.5, free(5)), 0.8, 1.5), 17, [{ parts: parts(gL), dist: 260, shadow: false }], { height: 18, cast: false }));
  scatters.push(new Scatter('understory', tall(spots(N(J.understory), 30, 95, 4.2, (x, z) => free(2)(x, z) && (!corridor(x, z, (S.naveStart + S.naveEnd) / 2, 12, 30, -S.naveEnd / 2) || rng.chance(0.3))), 0.75, 1.5, 0.35), 6, [{ parts: parts(uA), dist: 42 }, { parts: parts(uL), dist: 140 }], { height: 5 }));
  scatters.push(new Scatter('treeferns', tall(spots(N(J.palms), 26, 80, 3, free(1.2)), 0.6, 1.35, 0.3), 4, [{ parts: parts(pA), dist: 110 }], { height: 4 }));

  // Ground cover hugs the edges of the ruin and follows light wells into the nave
  const wells = props.lightWells.filter(([, z]) => z < S.naveStart - 9), cover = (n, s0, s1, fn) => { const out = []; for (let t = 0; t < n * 12 && out.length < n; t++) { let x, z;
    if (wells.length && rng.chance(0.13)) { const w = rng.pick(wells), a = rng.range(0, TAU), r = rng.range(0, 1) ** 0.7 * 5; x = w[0] + Math.cos(a) * r; z = w[1] + Math.sin(a) * r; } else { const a = rng.range(0, TAU), r = 14 + 62 * rng.next() ** 1.25; x = Math.cos(a) * r * 1.02; z = 10 + Math.sin(a) * r * 1.25; }
    const h = fn(x, z); if (h === null) continue; const s = rng.range(s0, s1); out.push(place(x, h, z, rng.range(0, TAU), s, rng.range(-0.12, 0.12), rng.range(-0.12, 0.12))); } return out; };
  const soil = (x, z) => { const inside = Math.abs(x) < S.aisleX - 1 && z < -2 && z > S.naveEnd + 2; if (inside && Math.abs(x) < 1.9) return null; if (inside) return wells.some(([a, b]) => Math.hypot(a - x, b - z) < 5.5) ? S.floorY : null; if (inChurch(x, z, -1) || Math.abs(x) < S.stepHalf + 0.5 && z < 13 && z > 0) return null; const h = ground(x, z); return h > S.water + 0.12 && !(Math.abs(x) < 3.6 && inCourt(x, z)) ? h - 0.04 : null; };
  const fern = one((b) => { for (let i = 0; i < 8; i++) frond(b, i * 2.4, rng.range(0.9, 1.25), 0.52, rng.range(0.7, 1.15), 1.7, CELL.fern, 3, 0.02, rng.range(0.75, 1.05)); });
  const fernL = one((b) => { for (let i = 0; i < 5; i++) frond(b, i * 2.4, 1.15, 0.6, 0.9, 1.6, CELL.fern, 1, 0.02, 0.85); });
  const broad = one((b) => { for (let i = 0; i < 7; i++) frond(b, i * 2.4, rng.range(0.8, 1.2), 0.75, rng.range(0.6, 1.2), 1.5, CELL.broad, 3, 0.15 + i * 0.04, rng.range(0.75, 1.1), 0.12); });
  const grass = one((b) => { for (let i = 0; i < 7; i++) { const a = i * 2.4, h = rng.range(0.4, 0.85), r = rng.range(0, 0.16), l = rng.range(0.1, 0.35), c = V(Math.cos(a), 0, Math.sin(a)), s = V(-c.z, 0, c.x), base = b.count; const q = (p, t, u) => { b.sway = t * 0.5; const g = 0.5 + t * 0.7; b.tint = [g * 1.15, g, g * 0.8]; return b.vert(p.x, p.y, p.z, c.x * 0.3, 0.95, c.z * 0.3, CELL.solid[0] + u * 0.01, CELL.solid[1] + t * 0.08); };
    q(c.clone().multiplyScalar(r).addScaledVector(s, -0.022), 0, 0); q(c.clone().multiplyScalar(r).addScaledVector(s, 0.022), 0, 1); q(c.clone().multiplyScalar(r + l * 0.35).addScaledVector(s, 0.016).setY(h * 0.6), 0.6, 1); q(c.clone().multiplyScalar(r + l * 0.35).addScaledVector(s, -0.016).setY(h * 0.6), 0.6, 0); q(c.clone().multiplyScalar(r + l).setY(h), 1, 0.5); b.quadIdx(base, base + 1, base + 2, base + 3); b.tri(base + 3, base + 2, base + 4); } });
  scatters.push(new Scatter('ferns', cover(N(J.ferns), 0.7, 1.7, soil), 1.3, [{ parts: [[fern, mats.leaf]], dist: 24 }, { parts: [[fernL, mats.leaf]], dist: 62 }], { cast: false }));
  scatters.push(new Scatter('broadleaf', cover(N(J.broadleaf), 0.7, 1.9, soil), 1.3, [{ parts: [[broad, mats.leaf]], dist: 60 }], { cast: false }));
  const reed = (x, z) => soil(x, z) ?? (inCourt(x, z, -1) && Math.abs(x) > 7 && fbm(x * 0.13, z * 0.13, 5, 2) > 0.10 ? Math.max(ground(x, z), S.water - 0.25) : null);
  scatters.push(new Scatter('grass', cover(N(J.grass), 0.8, 1.9, reed), 0.8, [{ parts: [[grass, mats.leaf]], dist: 34 }], { cast: false }));

  /* ---- creepers bound to the masonry --------------------------------------------------- */
  const C = new GeoBuilder(); C.extra = [];
  for (const w of props.ivy) {
    const t = V(-w.nz, 0, w.nx), n = V(w.nx, 0, w.nz), stems = Math.round(w.w * 0.42 * J.ivy * density + rng.next()), wet = 0.5 + 0.5 * noise3(w.x * 0.1, w.z * 0.13, 3.3);
    for (let i = 0; i < stems; i++) { let u = rng.range(-0.5, 0.5) * w.w, y = rng.chance(0.72) ? w.y0 : w.y1, dir = y === w.y0 ? 1 : -1, len = (w.y1 - w.y0) * rng.range(0.15, 0.4 + 0.6 * wet) * dir, a = 0; const steps = Math.ceil(Math.abs(len) / 0.85);
      for (let j = 0; j < steps; j++) { a += rng.range(-0.5, 0.5); a *= 0.8; u += a * 0.55; y += len / steps; if (Math.abs(u) > w.w * 0.5) break; const f = 1 - j / steps, s = (0.9 + 1.0 * f) * rng.range(0.8, 1.25), p = V(w.x + t.x * u + n.x * 0.12, y, w.z + t.z * u + n.z * 0.12), roll = rng.range(-0.9, 0.9), up = V(t.x * Math.sin(roll), Math.cos(roll), t.z * Math.sin(roll)).addScaledVector(n, rng.range(0.1, 0.45)).normalize(), r = up.clone().cross(n).normalize(), g = rng.range(0.6, 1.05); C.tint = [g, g, g];
        C.card(p, r, up, s, s, CELL.bough, n.clone().add(V(0, 0.5, 0)).normalize(), 0.35, 0.05); } }
  }
  for (const [x, y, z, l] of props.hangers) if (rng.chance(density)) for (let i = 0; i < 2; i++) curtain(C, x + rng.range(-0.5, 0.5), y, z + rng.range(-0.5, 0.5), Math.min(l, y - S.floorY - 2) * rng.range(0.6, 1), rng);

  /* ---- strangler fig astride the broken tower ------------------------------------------- */
  const R = new GeoBuilder(); R.tint = [1.75, 1.62, 1.38];
  if (props.crown) {
    const [cx, cy, cz, w] = props.crown, s = Math.sign(cx), hf = w / 2 + 0.75, trunk = [];
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + rng.next(), base = V(cx + Math.cos(a) * 3.4, cy + 1, cz + Math.sin(a) * 3.4), top = V(cx + Math.cos(a + 0.7) * 2.2 - s * 1.5, cy + 13, cz + Math.sin(a + 0.7) * 2.2 + 1.5); trunk.push(top); R.loft([0, 0.25, 0.55, 0.8, 1].map((t) => ({ c: [base.x + (top.x - base.x) * t + Math.sin(t * 6 + i) * 0.6, base.y + (top.y - base.y) * t, base.z + (top.z - base.z) * t + Math.cos(t * 5 + i) * 0.6], r: 1.25 - 0.5 * t })), 10, (th) => 1 + 0.16 * Math.sin(th * 3 + i), { uvU: 1.4, vScale: 0.4 }); }
    for (let i = 0; i < 11; i++) { const a = i * 2.4, o = trunk[i % 5], l = rng.range(6, 11), tip = V(o.x + Math.cos(a) * l, o.y + rng.range(0, 6), o.z + Math.sin(a) * l); R.loft([0, 0.3, 0.65, 1].map((t) => ({ c: [o.x + (tip.x - o.x) * t, o.y - 0.5 + (tip.y - o.y + 0.5) * t + Math.sin(t * 3.1) * 1.2, o.z + (tip.z - o.z) * t], r: 0.7 * (1 - t * 0.8) })), 7, null, { uvU: 1.4, vScale: 0.4 });
      for (let j = 0; j < 30; j++) { const y = rng.range(-0.5, 1), b = rng.range(0, TAU), q = Math.sqrt(1 - y * y) * rng.range(0.6, 1), c = tip; leafCard(C, V(c.x + Math.cos(b) * q * 5.6, c.y + 1.4 + y * 3.2, c.z + Math.sin(b) * q * 5.6), c, rng.range(3.1, 4.6), rng, CELL.bough, 0.55 + 0.42 * smooth(-0.5, 1, y)); }
      if (i % 2) curtain(C, tip.x, tip.y - 0.5, tip.z, rng.range(6, 14), rng, 1.3); }
    // Roots: random walks down the tower skin. Position is (face, u, y); the walk is
    // pulled back toward the wall centre and flares away from it near the ground.
    const paths = []; const M = J.figRoots;
    for (let i = 0; i < M; i++) {
      const face = i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2; let u = rng.range(-0.46, 0.46) * w, v = rng.range(-0.25, 0.25); const y0 = cy + rng.range(1, 5), g = [], n = 34, tN = rng.range(0, 50), drift = face === 0 ? -s * rng.range(-0.05, 0.16) : 0, stop = rng.chance(0.22) ? rng.range(0.4, 0.75) : 1;
      for (let j = 0; j <= n * stop; j++) { const t = j / n, y = y0 + (S.basin - 0.4 - y0) * t; v += (noise3(tN, y * 0.16, i * 3.1) * 0.55 + drift - v) * 0.35; u += v * (y0 + 1) / n * 0.62; u = clamp(u, -w * 0.56 - (face === 0 && s > 0 ? 5 : 0), w * 0.56 + (face === 0 && s < 0 ? 5 : 0));
        const flare = Math.pow(smooth(8, -1, y), 2) * rng.range(3.0, 3.6) * (0.5 + (i % 4) * 0.35), off = hf + 0.12 + flare + noise3(i, y * 0.4, 8) * 0.2 + (y < 16 && face === 0 ? 0.35 : 0); let x, z;
        if (face === 0) { x = cx + u; z = cz + off; if (Math.abs(x) < Math.abs(cx) - w / 2) z -= 0.7; } else if (face === 1) { x = cx + s * off; z = cz - u; } else { x = cx - s * (off - flare * 0.4); z = Math.max(cz + u * 0.3 + w * 0.42, cz); }
        const gy = Math.max(y, y < 3 ? ground(x, z) + 0.05 : -99); g.push({ c: [x, gy, z], r: (0.20 + 0.34 * t + 0.10 * Math.sin(t * 9 + i)) * (0.75 + (i % 3) * 0.28) * (stop < 1 ? 1 - t / stop * 0.9 : 1) + 0.03 }); }
      if (g.length > 3) { R.loft(g, 8, (th, r) => 1 + 0.14 * Math.sin(th * 2 + r * 0.5 + i), { uvU: 0.9, vScale: 0.55 }); paths.push([face, g]); const l = g[g.length - 1]; if (stop === 1 && l.c[1] < 1) col.circle(l.c[0], l.c[2], l.r + 0.25, 3); }
    }
    // anastomoses: neighbouring roots fuse where they pass close to one another
    for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) if (paths[i][0] === paths[j][0]) for (let q = 5; q < 28; q += 4) { const a = paths[i][1][q], b = paths[j][1][q + 2]; if (!a || !b) continue; const d = Math.hypot(a.c[0] - b.c[0], a.c[2] - b.c[2]); if (d < 2.6 && d > 0.5) R.loft([0, 0.5, 1].map((t) => ({ c: a.c.map((v, m) => v + (b.c[m] - v) * t - (m === 1 ? Math.sin(t * 3.14) * 0.2 : 0)), r: Math.min(a.r, b.r) * (0.75 - 0.3 * Math.sin(t * 3.14)) })), 6, null, { uvU: 0.9, vScale: 0.55 }); }
  }
  // saplings in the light wells, lit from the fallen vault
  R.tint = [1, 1, 1]; const sap = []; for (const [x, z] of wells) if (Math.abs(x) < 1 && rng.chance(0.75)) { const px = x + rng.range(4.2, 5.4) * rng.sign(), pz = z + rng.range(-2, 2); sap.push(place(px, S.floorY - 0.1, pz, rng.range(0, 6), rng.range(0.7, 1.05))); col.circle(px, pz, 0.4); }
  if (sap.length) scatters.push(new Scatter('saplings', sap, 6, [{ parts: parts(uA), dist: 300 }], { height: 5, occlude: false }));

  const group = new THREE.Group(); group.name = 'jungle'; for (const s of scatters) group.add(s.group);
  const ivy = new THREE.Mesh(C.build(), mats.ivy), roots = new THREE.Mesh(R.build(), mats.bark); for (const m of [ivy, roots]) { m.castShadow = m.receiveShadow = true; group.add(m); } ivy.name = 'ivy'; roots.name = 'fig';
  return { group, scatters };
}
