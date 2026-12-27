import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GeoBuilder, archCurve, archRise, lancet, lancetPath, rollProfile, rectProfile } from '../core/geo.js';
import { noise3, TAU, clamp } from '../core/rng.js';

const roll = rollProfile(1, 6), bar = rectProfile(1, 1);
const scaled = (p, s) => p.map(([a, b]) => [a * s, b * s]);
const Z = [0, 0, 1];

/** Rectangular wall sheet with holes; optional arch notch cut from the bottom edge. */
function sheet(w, y0, y1, holes = [], notch = null) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, y0);
  if (notch) { s.lineTo(notch.x - notch.w / 2, y0); for (const [x, y] of archCurve(notch.w, notch.sharp ?? 1, 9)) s.lineTo(notch.x + x, notch.y + y); s.lineTo(notch.x + notch.w / 2, y0); }
  s.lineTo(w / 2, y0); s.lineTo(w / 2, y1); s.lineTo(-w / 2, y1); s.closePath();
  s.holes.push(...holes); return s;
}
const ring = (cx, cy, r, n, z = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r, z]);

/** Bar tracery: mullions, cusped sub-lights and an oculus, scaled to any lancet. */
function tracery(b, g, cx, y0, y1, w, sharp, lights, rng, broken) {
  const t = Math.min(0.17, w * 0.045), lw = w / lights, sub = y1 - lw * 0.55;
  b.sweep(lancetPath(cx, y0, y1, w - t, sharp, 7), scaled(bar, t * 1.7), Z);
  for (let i = 1; i < lights; i++) {
    const x = cx - w / 2 + i * lw; let top = sub + 0.1; if (rng.chance(broken)) top = y0 + (sub - y0) * rng.range(0.15, 0.7);
    b.sweep([[x, y0, 0], [x, top, 0]], scaled(bar, t * 1.2), Z);
  }
  for (let i = 0; i < lights; i++) if (!rng.chance(broken * 0.7)) b.sweep(lancetPath(cx - w / 2 + (i + 0.5) * lw, sub - 0.05, sub, lw - t, 0.95, 4), scaled(bar, t), Z);
  const r = w * 0.2, cy = y1 + archRise(w, sharp) * 0.42;
  if (!rng.chance(broken * 0.7)) { b.sweep(ring(cx, cy, r, 14), scaled(bar, t * 1.1), Z, { closed: true });
    for (let k = 0; k < 4; k++) b.sweep(ring(cx + Math.cos(k * TAU / 4 + 0.785) * r * 0.5, cy + Math.sin(k * TAU / 4 + 0.785) * r * 0.5, r * 0.42, 8), scaled(bar, t * 0.55), Z, { closed: true }); }
  // glazing: outward-facing sheet; uv carries metres, tint.r the breakage threshold
  g.tint = [clamp(broken + rng.range(-0.15, 0.35), 0.08, 0.95), rng.next(), 0];
  const sg = new THREE.ShapeGeometry(lancet(cx, y0, y1, w - t, sharp, 6, THREE.Shape), 5); g.add(sg); sg.dispose();
}

export function buildCathedral(rng, S, mats, col) {
  const C = CONFIG.cathedral, ruin = C.ruin, group = new THREE.Group(); group.name = 'cathedral';
  const zones = {}; // chunked per region so the frustum can discard what is behind the camera
  const zone = (n) => (zones[n] ??= { wall: new GeoBuilder(), trim: new GeoBuilder(), floor: new GeoBuilder(), glass: new GeoBuilder(), rust: new GeoBuilder() });
  const props = { pinnacles: [], crockets: [], niches: [], torches: [], hangers: [], ivy: [], drums: [], lightWells: [] };
  const pin = (x, y, z, s, sy = s) => props.pinnacles.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, sy, s)));
  const crocket = (x, y, z, ry, s) => props.crockets.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)));
  const hN = C.naveHalf, hA = S.aisleX, L = C.bayLength, F = S.floorY, H = C.naveHeight, spring = H * 0.63, wallTop = H - 2.5;
  const zAt = (i) => S.naveStart - i * L;

  // Which bays have lost their vault: always one light well over the nave, more with ruin
  const well = rng.int(3, C.bays - 3), fallen = new Set([well]);
  for (let i = 0; i < C.bays; i++) if (rng.chance(ruin * 0.5)) fallen.add(i);

  /* ---- floor, plinth and steps ------------------------------------------------ */
  {
    const f = zone('nave').floor, len = S.stepTop - S.naveEnd + 9;
    f.box(0, F - 1.8, S.stepTop - len / 2, hA * 2 + 1.2, 1.8, len);
    const n = Math.ceil((F - S.basin) / S.stepRise) + 1;
    for (let i = 0; i < n; i++) { const y = F - i * S.stepRise; f.box(rng.range(-0.05, 0.05), y - 0.9, S.stepTop + (i + 0.5) * S.stepRun - 0.4, S.stepHalf * 2 - rng.range(0, 0.3), 0.9, S.stepRun + 0.8); }
    col.floors.push((x, z) => {
      if (Math.abs(x) < hA + 0.6 && z <= S.stepTop && z > S.stepTop - len) return F;
      if (Math.abs(x) < S.stepHalf && z > S.stepTop && z < S.stepTop + n * S.stepRun) return F - ((z - S.stepTop) / S.stepRun) * S.stepRise;
      return null;
    });
  }

  /* ---- clustered piers --------------------------------------------------------- */
  const pier = (b, x, z, y0, y1, r, face = 0) => {
    // plan: a square core with eight attached shafts, written as a polar radius
    const sec = (th) => 0.86 + 0.16 * Math.pow(Math.abs(Math.cos(2 * th)), 0.7) + 0.09 * Math.cos(8 * th);
    const rings = [[0, 1.5], [0.35, 1.5], [0.42, 1.36], [0.8, 1.34], [0.95, 1.14], [1.1, 1.18], [1.22, 1.0]].map(([y, s]) => ({ c: [x, y0 + y, z], r: r * s }));
    const cap = y1 - 1.1; for (let y = y0 + 3; y < cap - 1; y += 2.4) rings.push({ c: [x, y, z], r });
    rings.push(...[[0, 1], [0.1, 1.12], [0.2, 1.02], [0.75, 1.3], [0.85, 1.44], [1.1, 1.46]].map(([y, s]) => ({ c: [x, cap + y, z], r: r * s })));
    b._uFix = null; b.loft(rings, 32, (t) => sec(t + face), { uvU: 1 });
    col.circle(x, z, r * 1.32);
  };

  /* ---- one bay of the nave elevation, on side s = -1 | 1 --------------------------- */
  const cler = { w: L * 0.6, y0: spring - 3, y1: H - 8.2 };
  const bayWall = (i, s) => {
    const q = zone(s < 0 ? 'navL' : 'navR'), zc = zAt(i + 0.5), dead = fallen.has(i) && i !== well && rng.chance(ruin);
    const top = dead ? spring - 2 : wallTop;
    q.wall.push(s * hN, 0, zc, s * Math.PI / 2); q.trim.push(s * hN, 0, zc, s * Math.PI / 2); q.glass.push(s * (hN + 0.1), 0, zc, s * Math.PI / 2);
    const holes = [], ty = C.arcadeSpring + 7.4;
    for (let k = -1; k <= 1; k++) holes.push(lancet(k * 2.05, ty, ty + 2.4, 1.3, 1, 5));
    if (!dead) holes.push(lancet(0, cler.y0, cler.y1, cler.w, 1, 8));
    q.wall.panel(sheet(L, C.arcadeSpring - 0.1, top, holes, { x: 0, y: C.arcadeSpring, w: L - 2.3, sharp: 1 }), 1.15);
    // arcade mouldings: two orders on the nave face, one behind
    for (const [z, w, r] of [[-0.62, L - 2.35, 0.17], [-0.70, L - 1.85, 0.12], [0.62, L - 2.35, 0.17]]) q.trim.sweep(lancetPath(0, C.arcadeSpring - 0.05, C.arcadeSpring, w, 1, 9, z), scaled(roll, r), Z);
    for (let k = -1; k <= 1; k++) q.trim.sweep(lancetPath(k * 2.05, ty, ty + 2.4, 1.38, 1, 5, -0.6), scaled(roll, 0.09), Z);
    for (const y of [ty - 0.75, ty + 4.1]) { q.trim.box(0, y, -0.62, L, 0.34, 0.34); q.trim.box(0, y - 0.16, -0.58, L, 0.16, 0.2); }
    q.wall.box(0, ty - 0.6, 0.9, L, 5, 0.5);                                        // back wall of the triforium passage
    if (!dead) {
      q.trim.sweep(lancetPath(0, cler.y0, cler.y1, cler.w + 0.12, 1, 8, -0.6), scaled(roll, 0.13), Z);
      tracery(q.trim, q.glass, 0, cler.y0, cler.y1, cler.w, 1, 3, rng, ruin * 0.8);
      q.trim.box(0, cler.y0 - 0.25, 0, cler.w + 0.4, 0.25, 1.5);
    }
    q.trim.box(0, top, 0, L, 0.5, 1.6); if (!dead) for (let k = -3.5; k <= 3.5; k++) if (!rng.chance(ruin * 0.4)) q.trim.box(k, top + 0.5, 0.3, 0.62, 1.0, 0.45, 0.7);
    q.wall.pop(); q.trim.pop(); q.glass.pop();
    if (rng.chance(0.7)) props.hangers.push([s * (hN - 0.7), ty - 0.8, zc + rng.range(-3, 3), rng.range(3, 7)]);
    if (dead) props.hangers.push([s * (hN - 0.75), top, zc, 10], [s * (hN - 0.75), top, zc + 2.4, 8]);
  };

  /* ---- aisle bay: outer wall, window, buttress, flyer, roof ------------------------- */
  const aisleBay = (i, s) => {
    const q = zone(s < 0 ? 'navL' : 'navR'), zc = zAt(i + 0.5), A = C.aisleHeight, dead = rng.chance(ruin * 0.35);
    const yTop = dead ? rng.range(6, 10) : A, w = 3.7, y1 = A - 5.4;
    q.wall.push(s * hA, 0, zc, s * Math.PI / 2); q.trim.push(s * hA, 0, zc, s * Math.PI / 2); q.glass.push(s * (hA + 0.1), 0, zc, s * Math.PI / 2);
    if (dead) { // breach: ragged masonry columns instead of a wall
      for (let k = 0; k < 10; k++) { const x = -L / 2 + (k + 0.5) * L / 10; q.wall.box(x, -0.5, 0, L / 10 + 0.02, 1.5 + yTop * Math.pow(Math.abs(x) / (L / 2), 1.6) * rng.range(0.75, 1.15) + 1.2, 1.1); }
      props.lightWells.push([s * (hA - 2), zc]);
      col.box(s * hA, zc, 0.7, L / 2, 0, 2.4);
    } else {
      q.wall.panel(sheet(L, -0.5, A, [lancet(0, 5, y1, w, 1, 8)]), 1.1);
      q.trim.sweep(lancetPath(0, 5, y1, w + 0.12, 1, 8, -0.58), scaled(roll, 0.12), Z); q.trim.sweep(lancetPath(0, 5, y1, w + 0.3, 1, 8, 0.6), scaled(roll, 0.15), Z);
      tracery(q.trim, q.glass, 0, 5, y1, w, 1, 2, rng, ruin); q.trim.box(0, 4.7, 0, w + 0.5, 0.32, 1.6); q.trim.box(0, A, 0.1, L, 0.55, 1.7);
      q.trim.box(0, 4.0, -0.55, L, 0.22, 0.24); q.trim.box(0, F + 0.0, -0.5, L, 0.7, 0.5, 1, 0.6);
      for (let k = -3; k <= 3; k++) q.trim.sweep(lancetPath(k * 1.1, F + 0.7, F + 1.8, 0.86, 0.9, 3, -0.58), scaled(roll, 0.05), Z);   // blind arcade dado
      props.ivy.push({ x: s * (hA + 0.6), z: zc, y0: 0, y1: A, w: L * 0.9, nx: s, nz: 0 });
      col.box(s * hA, zc, 0.6, L / 2);
      if (i % 2 === 0) props.torches.push({ x: s * (hA - 0.75), y: F + 3.3, z: zAt(i) - 0.9, wall: [-s, 0] });
    }
    q.wall.pop(); q.trim.pop(); q.glass.pop();
    // lean-to roof with holes, only above sound bays
    if (!dead && !rng.chance(ruin * 0.55)) { const x0 = s * (hN + 0.5), x1 = s * (hA + 0.6), y0 = A + 4.6, yb = A + 0.5, a = zc + L / 2, b = zc - L / 2;
      const f = s > 0 ? [[x0, y0, a], [x1, yb, a], [x1, yb, b], [x0, y0, b]] : [[x0, y0, b], [x1, yb, b], [x1, yb, a], [x0, y0, a]]; q.wall.face(f);
      q.trim.face([...f].reverse().map(([x, y, z]) => [x, y - 0.35, z])); }
  };
  const buttress = (i, s) => {
    const q = zone(s < 0 ? 'navL' : 'navR'), z = zAt(i), x = s * (hA + 1.7), A = C.aisleHeight;
    q.wall.box(x + s * 0.5, -1, z, 3.6, 6, 1.5); q.trim.box(x + s * 0.5, 5, z, 3.8, 0.9, 1.7, 0.62, 0.8); q.wall.box(x, 5.5, z, 2.5, 8, 1.3); q.trim.box(x, 13.5, z, 2.7, 0.9, 1.5, 0.66, 0.85); q.wall.box(x - s * 0.1, 14, z, 1.7, 7, 1.15); q.trim.box(x - s * 0.1, 21, z, 2.1, 0.5, 1.5);
    pin(x - s * 0.1, 21.5, z, 1.0, 1.25); col.box(x + s * 0.5, z, 1.8, 0.75);
    if (rng.chance(ruin * 0.4)) return;                                               // fallen flyer
    const fly = (ya, yb) => { const n = 12, p = []; const x0 = x - s * 0.6, x1 = s * (hN + 0.5); for (let k = 0; k <= n; k++) { const t = k / n; p.push([x0 + (x1 - x0) * t, ya + (yb - ya) * Math.sin(t * Math.PI / 2) - 0.0, z]); }
      q.wall.sweep(p, rectProfile(0.75, 0.9), Z); q.trim.sweep(p.map(([a, b, c]) => [a, b + 0.62, c]), rectProfile(1.0, 0.24), Z); };
    fly(18.2, spring + 1.5); fly(14.4, spring - 5.2);
    q.wall.box(s * (hN + 0.9), A + 2, z, 1.0, wallTop - A - 2, 1.25);
  };

  /* ---- quadripartite rib vault over a rectangle ------------------------------------- */
  // The intrados is the union of two pointed barrels, so height = max(barrelX, barrelZ);
  // where both agree (|u| = |v|) the groins appear and the diagonal ribs run.
  const pr = (t) => { const s = 0.85, c = s - 0.5; return Math.sqrt(Math.max(0, s * s - (Math.abs(t) * 0.5 + c) ** 2)) / Math.sqrt(s * s - c * c); };
  const vault = (q, cx, cz, hx, hz, y, rise, hole, rib = 0.24) => {
    const n = 16, B = q.wall, P = (u, v) => [cx + u * hx, y + rise * Math.max(pr(u), pr(v) * 0.985), cz + v * hz];
    const keep = (u, v) => !hole || (noise3(u * 2.1 + cz, v * 2.1, cx) * 0.75 + Math.max(Math.abs(u), Math.abs(v)) * 1.7 - 0.95) > 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const u0 = (i / n) * 2 - 1, u1 = ((i + 1) / n) * 2 - 1, v0 = (j / n) * 2 - 1, v1 = ((j + 1) / n) * 2 - 1; if (!keep((u0 + u1) / 2, (v0 + v1) / 2)) continue;
      const a = P(u0, v0), b = P(u1, v0), c = P(u1, v1), d = P(u0, v1), up = (p) => [p[0], p[1] + 0.45, p[2]], uv = [a, b, c, d].map((p) => [p[0] + p[1] * 0.7, p[2]]);
      // split along the groin direction so the crease stays crisp
      if ((u0 + u1) * (v0 + v1) > 0) { B.face([a, b, c], uv); B.face([a, c, d], [uv[0], uv[2], uv[3]]); } else { B.face([a, b, d], [uv[0], uv[1], uv[3]]); B.face([b, c, d], [uv[1], uv[2], uv[3]]); }
      if (hole || n < 0) B.face([up(d), up(c), up(b), up(a)]);
    }
    if (!hole) B.box(cx, y + rise * 0.98 + 0.5, cz, hx * 2, 0.25, hz * 2, 0.98);           // extrados deck: watertight for sun and rain
    const line = (f, len) => Array.from({ length: 15 }, (_, k) => f((k / 14) * len));
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const len = hole ? rng.range(0.25, 0.6) : 1;
      q.trim.sweep(line((t) => { const p = P(sx * (1 - t * 0.999), sz * (1 - t * 0.999)); p[1] -= 0.1; return p; }, len), scaled(roll, rib), [sz * hz, 0, -sx * hx]); }
    if (!hole) { const s = new THREE.SphereGeometry(rib * 2.6, 10, 8); q.trim.within([cx, y + rise - 0.25, cz], () => q.trim.add(s)); s.dispose(); }
    else for (let k = 0; k < 7; k++) { const a = rng.range(0, TAU), p = P(Math.cos(a) * 0.72, Math.sin(a) * 0.72); if (hx > 5) props.hangers.push([p[0], p[1], p[2], rng.range(7, 17)]); }
  };
  const transverse = (q, z, hx, cx, y, rise, r) => q.trim.sweep(Array.from({ length: 25 }, (_, k) => { const u = (k / 24) * 2 - 1; return [cx + u * hx, y + rise * pr(u) - 0.12, z]; }), rectProfile(r * 2.2, r * 1.5), Z);

  for (let i = 0; i < C.bays; i++) {
    const zc = zAt(i + 0.5), q = zone(i < C.bays / 2 ? 'vaultA' : 'vaultB');
    for (const s of [-1, 1]) { bayWall(i, s); aisleBay(i, s); }
    vault(q, 0, zc, hN - 0.4, L / 2, spring, H - spring, fallen.has(i), 0.26);
    for (const s of [-1, 1]) vault(q, s * (hN + hA) / 2, zc, (hA - hN) / 2 - 0.4, L / 2, C.arcadeSpring + 0.6, 4.4, rng.chance(ruin * 0.45), 0.16);
    if (fallen.has(i)) props.lightWells.push([0, zc]);
  }
  vault(zone('vaultA'), 0, -6, hN - 0.4, 4, spring, H - spring, false, 0.26);
  for (let i = 0; i <= C.bays; i++) for (const s of [-1, 1]) {
    const q = zone(s < 0 ? 'navL' : 'navR'), z = zAt(i), v = zone(i < C.bays / 2 ? 'vaultA' : 'vaultB');
    pier(q.trim, s * hN, z, F, C.arcadeSpring, 1.05);
    // wall shafts carry the eye (and the ribs) from capital to springing
    for (const [dz, r] of [[0, 0.3], [-0.42, 0.17], [0.42, 0.17]]) q.trim.loft([[C.arcadeSpring, 1.3], [C.arcadeSpring + 0.4, 1], [spring - 0.9, 1], [spring - 0.7, 1.5], [spring - 0.1, 1.9], [spring + 0.3, 1.2]].map(([y, k]) => ({ c: [s * (hN - 0.72), y, z + dz], r: r * k })), 8);
    q.trim.loft([[F, 1.4], [F + 1, 1], [C.arcadeSpring - 0.4, 1], [C.arcadeSpring + 0.5, 1.7]].map(([y, k]) => ({ c: [s * (hA - 0.6), y, z], r: 0.42 * k })), 10); col.circle(s * (hA - 0.5), z, 0.6);
    if (i > 0) buttress(i, s);
    if (s > 0) transverse(v, z, hN - 0.4, 0, spring, H - spring, 0.36);
    transverse(v, z, (hA - hN) / 2 - 0.4, s * (hN + hA) / 2, C.arcadeSpring + 0.6, 4.4, 0.22);
    if (i % 2 === 1) props.torches.push({ x: s * (hN - 1.75), y: F, z: z, stand: true });
  }
  // skeletal roof trusses above the vault: iron, bent by whatever ended the world
  for (let i = 0; i <= C.bays * 2; i++) if (!rng.chance(ruin * 0.6)) {
    const r = zone('vaultB').rust, z = zAt(i / 2), rx = rng.range(-0.05, 0.05), hR = 11; r.push(0, wallTop + 1, z, 0, rx);
    const beam = (a, b, w = 0.28) => r.sweep([[...a, 0], [...b, 0]], rectProfile(w, w), Z);
    const cut = rng.chance(0.3) ? rng.range(0.45, 0.8) : 1; beam([-hN - 0.4, 0], [-(hN + 0.4) * (1 - cut), hR * cut]); if (cut === 1) { beam([hN + 0.4, 0], [0, hR]); beam([-hN * 0.55, hR * 0.45], [hN * 0.55, hR * 0.45], 0.2); beam([0, hR * 0.45], [0, hR], 0.2); } r.pop();
  }

  /* ---- apse: five sides of a decagon, tall lancets, half-dome of webs ------------------ */
  {
    const q = zone('apse'), cz = S.naveEnd, R = hN, n = 5, w = 2 * R * Math.tan(Math.PI / (2 * n));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i + 0.5) * Math.PI / n, x = Math.sin(a) * R, z = cz - Math.cos(a) * R, ry = Math.PI - a;
      for (const k of ['wall', 'trim', 'glass']) q[k].push(x, 0, z, ry);
      q.wall.panel(sheet(w + 0.5, -0.5, wallTop, [lancet(0, 5, 10.5, 2.6, 1.2, 7), lancet(0, 17, cler.y1, 3.0, 1.2, 8)]), 1.1);
      tracery(q.trim, q.glass, 0, 5, 10.5, 2.6, 1.2, 2, rng, ruin * 0.5); tracery(q.trim, q.glass, 0, 17, cler.y1, 3.0, 1.2, 2, rng, ruin * 0.5);
      for (const [y0, y1, ww] of [[5, 10.5, 2.75], [17, cler.y1, 3.15]]) q.trim.sweep(lancetPath(0, y0, y1, ww, 1.2, 8, -0.6), scaled(roll, 0.13), Z);
      for (const y of [4.2, 15.4]) q.trim.box(0, y, -0.55, w + 0.5, 0.35, 0.4); q.trim.box(0, wallTop, 0, w + 0.7, 0.6, 1.7);
      q.wall.box(w / 2, -1, 1.4, 1.3, 22, 2.8); q.trim.box(w / 2, 21, 1.2, 1.5, 0.9, 2.6, 0.7); q.wall.box(w / 2, 21, 0.7, 1.0, wallTop - 21, 1.2);
      for (const k of ['wall', 'trim', 'glass']) q[k].pop();
      pin(x + Math.sin(a + 0.31) * 2, wallTop + 0.3, z - Math.cos(a + 0.31) * 0.6, 0.8);
      col.box(x, z, w / 2 + 0.2, 0.7, ry);
    }
    const m = 10; for (let i = 0; i < n * 2; i++) for (let k = 0; k < m; k++) {       // conch of the apse
      const P = (a, t) => { const r = R * Math.cos(t * Math.PI / 2) ** 0.75; return [Math.sin(a) * r, spring + 1 + (H - spring - 1) * Math.sin(t * Math.PI / 2), cz - Math.cos(a) * r]; };
      const a0 = -Math.PI / 2 + i * Math.PI / (n * 2), a1 = a0 + Math.PI / (n * 2), t0 = k / m, t1 = (k + 1) / m; if (noise3(i * 0.7, k * 0.6, 4.4 + rng.s % 7) > 0.45 - ruin * 0.4 && k > 4) continue;
      q.wall.face([P(a0, t0), P(a0, t1), P(a1, t1), P(a1, t0)]); q.wall.face([P(a1, t0), P(a1, t1), P(a0, t1), P(a0, t0)].map(([x, y, z]) => [x, y + 0.4, z - 0.2]));
      if (i % 2 === 0) { if (k === 0) q.trim.sweep(Array.from({ length: 10 }, (_, j) => P(a0, j / 9)), scaled(roll, 0.2), [Math.cos(a0), 0, Math.sin(a0)]); }
    }
    for (const s of [-1, 1]) { q.wall.box(s * (hN + hA) / 2, -0.5, cz - 0.4, hA - hN, C.aisleHeight + 4, 1.1); col.box(s * (hN + hA) / 2, cz - 0.4, (hA - hN) / 2, 0.6); }
    q.floor.box(0, F, cz - 1, hN * 1.7, 0.2, 9); q.floor.box(0, F + 0.2, cz - 1.4, hN * 1.45, 0.2, 7.6); q.trim.box(0, F + 0.4, cz - 2.2, 4.2, 1.15, 1.5); q.trim.box(0, F + 1.55, cz - 2.2, 4.8, 0.22, 1.9);
    col.box(0, cz - 2.2, 2.4, 0.95, 0, F + 1.7); col.floors.push((x, z) => (Math.abs(x) < hN * 0.72 && z < cz + 2.4 && z > cz - 7 ? F + 0.4 : Math.abs(x) < hN * 0.85 && z < cz + 3.5 && z > cz - 7 ? F + 0.2 : null));
    props.altar = [0, F + 1.77, cz - 2.2];
    for (const s of [-1, 1]) props.torches.push({ x: s * 4.4, y: F + 0.2, z: cz + 1.2, stand: true });
  }

  /* ---- west front -------------------------------------------------------------------- */
  const q = zone('front'), T = S.towerX, sz = S.towerSize, half = T - sz / 2, D = 2.4, py = 11.5, pw = 5.4, ry = H * 0.66, rr = Math.min(half - 1.6, 5.7);
  const gable = H + 13, zf = 0;
  {
    const s = new THREE.Shape(); s.moveTo(-half, F - 2);
    s.lineTo(-pw / 2, F - 2); for (const [x, y] of archCurve(pw, 1, 10)) s.lineTo(x, F + 6.6 + y); s.lineTo(pw / 2, F - 2);
    s.lineTo(half, F - 2); s.lineTo(half, H - 2); s.lineTo(0.6, gable - 2); s.lineTo(-0.4, gable - 1.2); s.lineTo(-half, H - 2); s.closePath();
    const c = new THREE.Path(); c.absarc(0, ry, rr, 0, TAU, true); s.holes.push(c);
    for (const x of [-3.2, 0, 3.2]) s.holes.push(lancet(x, H - 1.5, H + 1.5, 1.5, 1.1, 6));
    q.wall.push(0, 0, zf - D / 2 + 0.4).panel(s, D, 20).pop();
    // rose window: hub, twelve colonnettes, two ranks of trefoil arches and an outer wheel
    const wh = (r, t, n = 40, z = 0) => q.trim.sweep(ring(0, ry, r, n, z), scaled(bar, t), Z, { closed: true });
    q.trim.push(0, 0, zf - 0.3); wh(rr + 0.1, 0.45, 48, 0.75); wh(rr - 0.35, 0.3, 48, 0.4); wh(rr - 0.15, 0.4, 48); wh(rr * 0.24, 0.26, 20); wh(rr * 0.58, 0.16, 36);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), si = Math.sin(a), gone = rng.chance(ruin * 0.3);
      if (!gone) q.trim.sweep([[c * rr * 0.24, ry + si * rr * 0.24, 0], [c * rr * 0.98, ry + si * rr * 0.98, 0]], scaled(bar, 0.17), Z);
      const am = a + TAU / 24; if (!gone) { q.trim.sweep(ring(Math.cos(am) * rr * 0.80, ry + Math.sin(am) * rr * 0.80, rr * 0.165, 14), scaled(bar, 0.14), Z, { closed: true }); q.trim.sweep(ring(Math.cos(am) * rr * 0.46, ry + Math.sin(am) * rr * 0.46, rr * 0.085, 10), scaled(bar, 0.1), Z, { closed: true }); } }
    q.trim.pop();
    q.glass.tint = [ruin * 0.55, 0.42, 1]; const cg = new THREE.CircleGeometry(rr, 40); const P = cg.attributes.position, V = cg.attributes.uv; for (let i = 0; i < P.count; i++) V.setXY(i, P.getX(i), P.getY(i)); q.glass.push(0, ry, zf - 0.35).add(cg).pop(); cg.dispose();
    // great portal: six recessed orders stepping out of the wall, statues between the shafts
    for (let k = 0; k < 6; k++) { const w = pw + 0.35 + k * 0.92, z = zf + 0.5 + k * 0.52, y1 = F + 6.6;
      q.trim.sweep(lancetPath(0, F, y1, w, 1, 12, z), scaled(roll, 0.21), Z); q.trim.sweep(lancetPath(0, F, y1, w + 0.44, 1, 12, z - 0.05), scaled(roll, 0.11), Z); q.wall.sweep(lancetPath(0, F - 1.5, y1, w + 0.75, 1, 12, z - 0.22), rectProfile(0.55, 0.62), Z);
      for (const s of [-1, 1]) { q.trim.box(s * (w / 2 + 0.05), F, z, 0.72, 0.9, 0.62, 0.85); q.trim.box(s * (w / 2 + 0.05), y1 - 0.5, z, 0.5, 0.55, 0.5, 1.4); } }
    const pz = zf + 3.5, pW = pw + 6.2, gy = F + 6.6 + archRise(pW - 0.7, 1);            // gablet over the porch
    for (const s of [-1, 1]) { q.wall.box(s * (pW / 2 + 0.55), F - 2.6, pz - 1.3, 1.5, 14, 3.6); q.trim.box(s * (pW / 2 + 0.55), F + 11.2, pz - 1.3, 1.8, 0.4, 3.9); pin(s * (pW / 2 + 0.55), F + 11.6, pz - 0.6, 1.3, 1.6); col.box(s * (pW / 2 + 0.3), pz - 1.4, 1.1, 1.9);
      const a = [s * (pW / 2 - 0.2), F + 10.2, pz], b = [0, gy + 4.6, pz]; q.wall.sweep([[a[0], a[1], pz - 0.4], [b[0], b[1], pz - 0.4]], rectProfile(1.1, 0.9), Z); q.trim.sweep([[a[0] * 1.06, a[1] + 0.5, pz], [0, b[1] + 0.75, pz]], rectProfile(0.4, 0.4), Z);
      for (let k = 1; k < 8; k++) crocket(a[0] * 1.06 * (1 - k / 8), a[1] + 0.7 + (b[1] - a[1] + 0.25) * k / 8, pz, s > 0 ? 0 : Math.PI, 1.0); }
    pin(0, gy + 4.9, pz, 0.8, 1.2);
    // gallery of kings
    const gyl = F + 14.6; q.trim.box(0, gyl - 0.5, zf + 0.75, half * 2, 0.5, 1.5); q.trim.box(0, gyl + 4.7, zf + 0.75, half * 2, 0.45, 1.5);
    for (let i = 0; i < 7; i++) { const x = (i - 3) * (half * 2 / 7.2); q.trim.sweep(lancetPath(x, gyl, gyl + 3.0, 1.9, 0.85, 6, zf + 1.05), scaled(roll, 0.13), Z); if (Math.abs(x) > 3.4 || gyl > gy + 3) props.niches.push([x, gyl, zf + 0.95, 0, 1.75]); }
    for (const s of [-1, 1]) for (let k = 1; k < 11; k++) crocket(s * half * (1 - k / 11), H - 2 + (gable - H) * k / 11 + 0.3, zf - 0.3, s > 0 ? 0 : Math.PI, 1.2);
    q.trim.box(0, H - 2.6, zf + 0.7, half * 2, 0.6, 0.8); for (const s of [-1, 1]) col.box(s * (half + pw / 2) / 2, zf - 0.8, (half - pw / 2) / 2, 1.3);
    // one oak door leaf survives, sagging on its hinges
    q.rust.push(-pw / 2 + 0.2, F, zf - 0.6, 1.15, 0, 0.03); q.rust.box(1.25, 0, 0, 2.5, 8.6, 0.2); for (let k = 0; k < 4; k++) q.rust.box(1.25, 1 + k * 2.1, 0.1, 2.5, 0.22, 0.12); q.rust.pop();
  }
  const tower = (s, broken) => {
    const x = s * T, cz = 0.8 - sz / 2, height = broken ? C.towerHeight * 0.66 : C.towerHeight, cut = [0, 0.27, 0.5, 0.72, 1].map((f) => f * C.towerHeight).filter((y) => y < height - 3); cut.push(height);
    for (let k = 0; k < cut.length - 1; k++) {
      const y0 = cut[k], y1 = cut[k + 1], h = y1 - y0, w = sz - k * 0.35, belfry = k === 3;
      for (let f = 0; f < 4; f++) {
        const a = f * Math.PI / 2; for (const b of ['wall', 'trim']) q[b].push(x, 0, cz, a).push(0, 0, w / 2 - 0.5);
        const hs = [], lw = belfry ? 2.5 : k === 0 ? 0 : 1.9;
        if (lw) for (const o of [-1, 1]) { hs.push(lancet(o * w * 0.18, y0 + h * 0.16, y1 - h * 0.13 - archRise(lw, 1.15), lw, 1.15, 7)); for (const [r, d, z] of [[0.16, 0.1, 0.55], [0.11, 0.55, 0.62]]) q.trim.sweep(lancetPath(o * w * 0.18, y0 + h * 0.16, y1 - h * 0.13 - archRise(lw, 1.15), lw + d, 1.15, 7, z), scaled(roll, r), Z); q.trim.sweep([[o * w * 0.18, y0 + h * 0.16, 0.2], [o * w * 0.18, y1 - h * 0.2, 0.2]], scaled(bar, 0.2), Z); }
        q.wall.panel(sheet(w, y0 - (k ? 0 : 1), y1, hs), 1.0);
        if (k === 0 && f === 0) { for (let j = 0; j < 4; j++) { const w2 = 3.2 + j * 0.75, z = 0.55 + j * 0.42; q.trim.sweep(lancetPath(0, F - 0.6, F + 4.6, w2, 1, 9, z), scaled(roll, 0.17), Z); q.wall.sweep(lancetPath(0, F - 1.5, F + 4.6, w2 + 0.5, 1, 9, z - 0.2), rectProfile(0.45, 0.5), Z); } q.rust.push(x, 0, cz + w / 2 + 0.02).panel(lancet(0, F - 0.5, F + 4.6, 3.1, 1, 8, THREE.Shape), 0.15).pop();
          for (const o of [-1, 1]) { const g0 = [o * 3.4, F + 7.6, 2], g1 = [0, F + 12.4, 2]; q.trim.sweep([g0, g1], rectProfile(0.55, 0.5), Z); for (let c = 1; c < 6; c++) crocket(x + g0[0] * (1 - c / 6), g0[1] + 4.8 * c / 6 + 0.35, cz + w / 2 + 1.5, o > 0 ? 0 : Math.PI, 0.8); } }
        if (k > 0 && k < 3) for (let j = 0; j < 9; j++) q.trim.sweep(lancetPath((j - 4) * w * 0.092, y0 + 0.5, y0 + 1.5, w * 0.075, 1, 3, 0.55), scaled(roll, 0.06), Z);     // blind arcade band
        for (const b of ['wall', 'trim']) q[b].pop().pop();
      }
      if (!belfry) { q.wall.tint = [0.45, 0.45, 0.45]; q.wall.box(x, y0, cz, w - 2.2, h, w - 2.2); q.wall.tint = [1, 1, 1]; }
      q.trim.box(x, y1 - 0.35, cz, w + 0.8, 0.4, w + 0.8); q.trim.box(x, y1 - 0.65, cz, w + 0.45, 0.3, w + 0.45);
      for (const cx of [-1, 1]) for (const c2 of [-1, 1]) { const b = 2.3 - k * 0.32, ox = x + cx * (sz / 2 - 0.2 - k * 0.2), oz = cz + c2 * (sz / 2 - 0.2 - k * 0.2); q.wall.box(ox, y0 - (k ? 0 : 1), oz, b, h - 1 + (k ? 0 : 1), b); q.trim.box(ox, y1 - 1, oz, b + 0.25, 1.1, b + 0.25, 0.72);
        if (k > 0) for (const o of [0, 1]) q.trim.sweep(lancetPath(0, 0, h * 0.42, b * 0.55, 1.2, 4).map(([u, v]) => o ? [ox + u, y0 + 1.4 + v, oz + c2 * b / 2] : [ox + cx * b / 2, y0 + 1.4 + v, oz + u]), scaled(roll, 0.08), o ? Z : [1, 0, 0]); }
      if (k === 2) props.niches.push([x, y0 + 1, cz + w / 2 + 0.75, 0, 2.0]);
    }
    const w = sz - 1.0;
    if (!broken) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) pin(x + a * (sz / 2 - 0.7), height + 0.1, cz + b * (sz / 2 - 0.7), 2.1, 2.7);
      for (let i = 0; i < 9; i++) for (const o of [-1, 1]) { const u = (i - 4) * w / 9.5; q.trim.box(x + u, height, cz + o * w / 2, 0.5, 1.3, 0.3); q.trim.box(x + o * w / 2, height, cz + u, 0.3, 1.3, 0.5); }
      for (const o of [-1, 1]) { q.trim.box(x, height + 1.3, cz + o * w / 2, w, 0.22, 0.45); q.trim.box(x + o * w / 2, height + 1.3, cz, 0.45, 0.22, w); }
      const R = w * 0.46, sh = C.spireHeight, oct = (t) => Math.cos(Math.PI / 8) / Math.cos(((t + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8);
      q.wall.loft(Array.from({ length: 11 }, (_, i) => ({ c: [x, height + (i / 10) * sh, cz], r: R * (1 - i / 10) + 0.12 })), 24, oct, { uvU: 1 });
      for (let e = 0; e < 8; e++) { const a = (e + 0.0) * TAU / 8 + Math.PI / 8, p = (t) => [x + Math.cos(a) * R * (1 - t), height + t * sh, cz + Math.sin(a) * R * (1 - t)]; q.trim.sweep([p(0), p(0.985)], scaled(roll, 0.17), [Math.sin(a), 0, -Math.cos(a)]); for (let k = 1; k < 14; k++) { const c = p(k / 14.5); crocket(c[0], c[1], c[2], -a, 1.15 - k * 0.045); } }
      for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; q.trim.push(x, height, cz, a).push(0, 0, R * 0.93); q.wall.push(x, height, cz, a).push(0, 0, R * 0.8); q.wall.panel(sheet(2.1, 0, 4.6, [lancet(0, 0.8, 2.8, 1.1, 1.1, 5)]), 1.2); for (const o of [-1, 1]) q.trim.sweep([[o * 1.3, 4.3, 0.2], [0, 7.4, 0.2]], rectProfile(0.4, 0.8), Z); q.trim.pop().pop(); q.wall.pop().pop(); }
      pin(x, height + sh - 0.6, cz, 0.6, 1.1);
    } else {
      // shattered crown: masonry columns whose height follows a low-frequency noise
      const n = 11, hN2 = (a, b) => Math.max(0, 5.5 + noise3(a * 0.33 + 5, b * 0.33, rng.s % 13) * 9);
      for (let f = 0; f < 4; f++) { q.wall.push(x, height, cz, f * Math.PI / 2); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * w / n, wx = x + u * Math.cos(f * 1.571), wz = cz - u * Math.sin(f * 1.571); for (let k = 0; k < 2; k++) q.wall.box(u, 0, w / 2 - 0.35 - k * 0.55, w / n + 0.02, hN2(wx + f * 3, wz) * (1 - k * 0.35) * rng.range(0.85, 1.1), 0.55); } q.wall.pop(); }
      props.crown = [x, height, cz, w];
      for (let k = 0; k < 8; k++) props.hangers.push([x + (k % 4 - 1.5) * 2.4, height + 0.5, cz + w / 2 + 0.7, rng.range(6, 14)]);
    }
    col.box(x, cz, sz / 2 + 0.9, sz / 2 + 0.9); props.ivy.push({ x, z: cz + sz / 2 + 0.55, y0: 0, y1: height, w: sz, nx: 0, nz: 1 }, { x: x + s * (sz / 2 + 0.5), z: cz, y0: 0, y1: height * 0.8, w: sz, nx: s, nz: 0 });
  };
  const bs = rng.chance(0.5) ? 1 : -1; props.brokenSide = bs; tower(bs, true); tower(-bs, false);
  for (const s of [-1, 1]) props.torches.push({ x: s * 7.6, y: F, z: 4.6, stand: true, big: true });

  /* ---- assemble ------------------------------------------------------------------------ */
  const glass = glassMaterial();
  for (const [name, z] of Object.entries(zones)) for (const [k, b] of Object.entries(z)) {
    if (!b.count) continue;
    const m = new THREE.Mesh(b.build(), k === 'glass' ? glass : mats[k]); m.name = `cathedral:${name}:${k}`;
    m.castShadow = k !== 'glass' && k !== 'floor'; m.receiveShadow = true; group.add(m);
  }
  return { group, props, fallen };
}

import { U } from '../render/materials.js';
import { SKY_GLSL } from '../render/sky.js';
/** Leaded stained glass, lit by the sky behind it. Panes drop out at a per-window rate. */
function glassMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uNoise: U.uNoise, uSunDir: U.uSunDir, uTime: U.uTime },
    vertexShader: 'attribute vec3 color; varying vec2 vU; varying vec3 vP,vN,vC; void main(){ vU=uv; vC=color; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vP,vN,vC; uniform sampler2D uNoise; uniform vec3 uSunDir; uniform float uTime; ${SKY_GLSL}
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      void main(){ vec2 p=vU; bool rose=vC.b>.5; vec2 g;
        if(rose){ float r=length(p),a=atan(p.y,p.x); g=vec2(r*2.1,(a/6.2832+.5)*(r<1.4?12.:(r<3.3?24.:48.))); } else g=mat2(.7071,-.7071,.7071,.7071)*p*2.6;
        vec2 id=floor(g),f=fract(g); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); float k=h(id+floor(vC.g*91.)); 
        float br=texture(uNoise,p*.09+vC.g).r+(k-.5)*.22; if(br<vC.r*.95-.02) discard;
        float t=h(id*1.7+vC.g*13.); vec3 c=t<.30?vec3(.10,.26,.42):t<.5?vec3(.48,.09,.05):t<.7?vec3(.62,.40,.10):t<.86?vec3(.12,.36,.20):vec3(.50,.50,.42);
        c*=.55+.7*texture(uNoise,p*.7).g; vec3 V=normalize(vP-cameraPosition); bool inside=dot(V,vN)>0.;
        vec3 s=skyRadiance(normalize(vec3(V.x,abs(V.y)+.06,V.z)),uSunDir,uNoise,uTime); float sun=max(dot(V,uSunDir),0.);
        vec3 o=inside? c*(s*5.+vec3(1.,.8,.55)*(.35+2.2*pow(sun,4.))) : c*.035+s*.10;
        o*=smoothstep(.02,.07,e); gl_FragColor=vec4(o,1.); }`,
  });
}
