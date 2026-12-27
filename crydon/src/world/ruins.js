import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GeoBuilder, lancetPath, lancet, rollProfile, rectProfile, archCurve, surfaceNets } from '../core/geo.js';
import { noise3, TAU, clamp, smooth } from '../core/rng.js';
import { Scatter, place } from './scatter.js';

const Z = [0, 0, 1];

/** Saloon car husk lofted from cross-sections: [z, half width, sill, beltline, roof half width, roof]. */
function car(b, dark, rng) {
  const cs = [[-2.25, 0.70, 0.42, 0.72, 0.62, 0.76], [-2.1, 0.84, 0.30, 0.86, 0.74, 0.92], [-1.3, 0.90, 0.24, 0.93, 0.80, 1.0], [-0.95, 0.90, 0.24, 0.95, 0.74, 1.12], [-0.35, 0.91, 0.24, 0.95, 0.62, 1.44], [0.75, 0.91, 0.24, 0.95, 0.62, 1.45], [1.35, 0.90, 0.24, 0.95, 0.72, 1.10], [1.6, 0.88, 0.26, 0.94, 0.78, 1.0], [2.15, 0.80, 0.34, 0.86, 0.70, 0.92], [2.25, 0.70, 0.44, 0.70, 0.60, 0.74]];
  const dent = () => rng.range(-0.035, 0.035);
  const rows = cs.map(([z, w, y0, y1, rw, yr]) => [[-w * 0.92, y0], [-w, (y0 + y1) / 2 + dent()], [-w * 0.97, y1], [-rw, yr + dent()], [0, yr + 0.05 + dent()], [rw, yr + dent()], [w * 0.97, y1], [w, (y0 + y1) / 2 + dent()], [w * 0.92, y0]].map(([x, y]) => [x + dent(), y, z]));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 8; j++) { const side = j === 2 || j === 5, cab = i >= 3 && i <= 5, glass = (side && cab) || ((i === 3 || i === 5) && (j === 3 || j === 4)); (glass ? dark : b).face([rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]); }
  b.face([...rows[0]].reverse().slice(0, 9).filter((_, i) => i % 2 === 0)); b.face(rows[9].filter((_, i) => i % 2 === 0));
  for (const [x, z] of [[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.4], [0.82, 1.4]]) { const c = new THREE.CylinderGeometry(0.33, 0.33, 0.2, 14); c.rotateZ(Math.PI / 2); dark.push(x, 0.3, z, 0, rng.range(-0.2, 0.2)).add(c).pop(); c.dispose(); }
}

export function buildRuins(rng, S, mats, col, ground, props, density) {
  const rust = new GeoBuilder(), stone = new GeoBuilder(), trim = new GeoBuilder(), far = new GeoBuilder(), group = new THREE.Group(), scatters = [], k = S.court; group.name = 'ruins';
  /* cloister screens enclosing the flooded court */
  const bay = 5.6, arcade = (x, side) => { const n = Math.floor((k.z1 - k.z0 - 4) / bay); for (let i = 0; i < n; i++) { const z = k.z0 + 5 + (i + 0.5) * bay, y = -1.4, st = rng.next(); 
      stone.push(x, y, z, Math.PI / 2); trim.push(x, y, z, Math.PI / 2);
      const h = st < CONFIG.cathedral.ruin * 0.8 ? rng.range(2.2, 4.6) : 8.6; for (const o of [-bay / 2, bay / 2]) { trim.loft([[0, 1.5], [1.8, 1.45], [2.0, 1], [Math.min(h, 4.9) - 0.5, 1], [Math.min(h, 4.9), 1.5]].map(([yy, r]) => ({ c: [o, yy, 0], r: 0.42 * r })), 10, null, { cap: true }); }
      if (h > 8) { const s = new THREE.Shape(), w = bay - 1.0; s.moveTo(-bay / 2, 4.8); s.lineTo(-w / 2, 4.8); for (const [a, b] of archCurve(w, 0.62, 8)) s.lineTo(a, 4.9 + b); s.lineTo(w / 2, 4.8); s.lineTo(bay / 2, 4.8); s.lineTo(bay / 2, h + rng.range(-0.4, 0.5)); s.lineTo(rng.range(-1, 1), h + rng.range(-0.6, 0.4)); s.lineTo(-bay / 2, h + rng.range(-0.4, 0.5)); s.closePath(); stone.panel(s, 0.9);
        for (const zz of [-0.5, 0.5]) trim.sweep(lancetPath(0, 4.8, 4.9, w, 0.62, 8, zz), rollProfile(0.13), Z); trim.sweep(Array.from({ length: 13 }, (_, q) => [Math.cos(q / 12 * TAU) * 0.5, 7.3 + Math.sin(q / 12 * TAU) * 0.5, 0.42]).slice(0, 12), rollProfile(0.08), Z, { closed: true }); props.hangers.push([x, y + 5.6 + 1.5, z + rng.range(-1.5, 1.5), rng.range(2, 5)]); props.ivy.push({ x: x + side * -0.55, z, y0: 0, y1: 7, w: bay, nx: -side, nz: 0 }); }
      stone.box(0, 0, 0, bay, 1.75, 1.05); stone.pop(); trim.pop(); col.box(x, z, 0.62, bay / 2, 0, 0.6); col.circle(x, z - bay / 2, 0.62, 5); } };
  arcade(-k.x + 0.6, -1); arcade(k.x - 0.6, 1);
  /* gatehouse: one springer still stands */
  for (const s of [-1, 1]) { const x = s * 6.4, z = k.z1 - 1, h = s === props.brokenSide ? 9 : 14; stone.box(x, -1.5, z, 3.4, h + 1.5, 3.2); trim.box(x, h, z, 3.8, 0.5, 3.6); trim.box(x, 4.6, z, 3.7, 0.35, 3.5); col.box(x, z, 1.8, 1.7); if (h > 10) { props.pinnacles.push(place(x, h + 0.5, z, 0, [1.5, 1.8, 1.5])); const arc = archCurve(9.4, 0.8, 10).slice(s < 0 ? 0 : 8, s < 0 ? 13 : 21).map(([a, b]) => [a, 7 + b, z]); stone.sweep(arc, rectProfile(1.6, 0.9), Z); trim.sweep(arc.map(([a, b, c]) => [a * 0.93, b - 0.3, c]), rollProfile(0.22), Z); }
    stone.box(s * 17.5, -1.5, z, 19, rng.range(4, 6), 1.2); col.box(s * 17.5, z, 9.6, 0.7, 0, 3.5); props.ivy.push({ x: s * 17.5, z: z - 0.7, y0: 0, y1: 4.5, w: 18, nx: 0, nz: -1 }); }
  /* cars, barriers and a road sign: the last evacuation stopped here */
  const spots = [[-7.4, k.z0 + 25, 0.5, 0.06], [8.2, k.z0 + 37, 2.5, -0.05], [6.8, k.z0 + 15.5, -0.9, 0.09], [-15.5, k.z0 + 40, 1.9, 0.04], [2.6, k.z1 + 9, 0.12, 0], [-3.4, k.z1 + 15, -0.2, 0.03]];
  const dark = new GeoBuilder(); dark.tint = [0.14, 0.14, 0.15];
  for (const [x, z, a, r] of spots) { const y = ground(x, z) - 0.12; for (const b of [rust, dark]) b.push(x, y, z, a, r, r * 0.8, 1.12); rust.tint = rng.pick([[1, 1, 1], [1.2, 0.8, 0.7], [0.8, 0.95, 1.1]]); car(rust, dark, rng); rust.pop(); dark.pop(); col.box(x, z, 1.08, 2.5, a, y + 1.55); }
  rust.tint = [1, 1, 1];
  for (let i = 0; i < 9; i++) { const x = rng.range(-9, 9), z = k.z1 - rng.range(4, 9) + (i > 5 ? 14 : 0), a = rng.range(-0.8, 0.8), y = ground(x, z) - 0.1; if (Math.abs(x) < 2) continue; stone.push(x, y, z, a, 0, rng.range(-0.1, 0.1)).box(0, 0, 0, 2.6, 0.28, 0.72).box(0, 0.28, 0, 2.6, 0.62, 0.42, 0.98, 0.5).pop(); col.box(x, z, 1.3, 0.36, a, y + 0.9); }
  { const x = 5.2, z = k.z1 + 3.5, y = ground(x, z); rust.push(x, y, z, -0.35, 0.06, 0.13).box(0, 0, 0, 0.12, 3.6, 0.12).box(0, 2.6, 0.09, 1.9, 1.1, 0.05).pop(); }
  /* lattice pylon collapsed against the jungle, cables gone */
  { const s = -props.brokenSide, L = 46; rust.push(s * 47, 0, 24, s * 0.35, 0, s * 0.36); const w = (y) => 3.6 * (1 - y / L) + 0.55; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rust.sweep([[a * w(0), -2, b * w(0)], [a * w(L), L, b * w(L)]], rectProfile(0.26, 0.26), Z);
    for (let y = 0; y < L; y += 4.2) for (let f = 0; f < 4; f++) rust.within([0, 0, 0, f * Math.PI / 2], () => { const a = w(y), b = w(y + 4.2); rust.sweep([[-a, y, a], [b, y + 4.2, b]], rectProfile(0.12, 0.12), Z); rust.sweep([[a, y, a], [-b, y + 4.2, b]], rectProfile(0.12, 0.12), Z); rust.sweep([[-a, y, a], [a, y, a]], rectProfile(0.12, 0.12), Z); });
    for (const y of [30, 36, 42]) { rust.sweep([[-8, y, 0], [8, y, 0]], rectProfile(0.3, 0.3), Z); for (const o of [-8, 8]) rust.sweep([[o, y, 0], [0, y + 3, 0]], rectProfile(0.14, 0.14), Z); } rust.pop(); }
  /* dead towers on the skyline: slab-and-column frames with bites taken out of them */
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.42 + rng.range(-0.1, 0.1), r = rng.range(170, 285), x = Math.cos(a) * r, z = Math.sin(a) * r - 10, fl = rng.int(16, 38), w = rng.range(15, 26), d = rng.range(15, 24), h = 3.9; far.push(x, -3, z, rng.range(0, 3), rng.range(-0.06, 0.06), rng.range(-0.10, 0.10));
    for (let f = 0; f < fl; f++) { const bite = f / fl > 0.55 ? clamp(1 - (f / fl - 0.55) * rng.range(0.8, 2.2), 0.2, 1) : 1; if (bite < 0.25) break; const ox = (1 - bite) * w * 0.4 * (i % 2 ? 1 : -1); far.box(ox, f * h, 0, w * bite, 0.6, d); for (let c = 0; c < 4; c++) for (const e of [-1, 1]) if (rng.chance(0.93)) far.box(ox + (c / 3 - 0.5) * (w * bite - 1), f * h + 0.6, e * (d / 2 - 0.6), 0.8, h - 0.6, 0.8); if (rng.chance(0.42)) far.box(ox + rng.range(-0.3, 0.3) * w * bite, f * h + 0.6, d / 2 - 0.2, w * bite * 0.4, h - 0.8, 0.2); } far.box(0, 0, 0, w * 0.3, fl * h * 0.92, d * 0.3); far.pop(); }
  /* inside: pews, fallen drums, great chandelier */
  const F = S.floorY; for (let i = 0; i < 26; i++) { const s = rng.sign(), z = -14 - rng.next() * (CONFIG.cathedral.bays * CONFIG.cathedral.bayLength - 16), x = s * rng.range(2.8, 4.9), tip = rng.chance(0.4), a = rng.range(-0.25, 0.25) + (tip ? rng.range(-0.8, 0.8) : 0); if (props.lightWells.some(([q, r]) => Math.hypot(q - x, r - z) < 3.4)) continue; rust.tint = [0.42, 0.34, 0.27]; rust.push(x, F + (tip ? 0.3 : 0), z, a, tip ? rng.range(-1.4, 0.4) : 0, 0).box(0, 0.42, 0, 3.3, 0.07, 0.46).box(0, 0.45, -0.24, 3.3, 0.62, 0.06); for (const o of [-1.6, 1.6]) rust.box(o, 0, -0.02, 0.09, 1.1, 0.56); rust.pop(); if (!tip) col.box(x, z, 1.7, 0.3, a, F + 0.9); } rust.tint = [1, 1, 1];
  for (const [wx, wz] of props.lightWells) if (Math.abs(wx) < 1) for (let i = 0; i < 4; i++) { const x = wx + rng.range(-5, 5), z = wz + rng.range(-4, 4), r = rng.range(0.5, 0.95); if (Math.abs(x) < 1.7) continue; trim.push(x, F + r * 0.8, z, rng.range(0, 6), Math.PI / 2 * (rng.chance(0.7) ? 1 : 0.1)); trim.loft([-0.7, -0.6, 0.6, 0.7].map((y, q) => ({ c: [0, y, 0], r: r * (q % 3 ? 1 : 0.92) })), 14, (t) => 0.94 + 0.08 * Math.cos(t * 8), { cap: true }); trim.pop(); col.circle(x, z, r + 0.1, F + r * 1.7); }
  { const z = -26, y = F + 15; for (const [r, h] of [[2.4, 0], [1.5, 1.1]]) rust.sweep(Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * TAU) * r, y + h + Math.sin(i / 28 * TAU) * r * 0.10, z + Math.sin(i / 28 * TAU) * r]), rectProfile(0.13, 0.16), [0, 1, 0], { closed: true }); rust.sweep([[0, y + 1, z], [0, CONFIG.cathedral.naveHeight - 1, z]], rectProfile(0.08, 0.08), Z); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; rust.box(Math.cos(a) * 2.4, y + 0.1 + Math.sin(a) * 0.24, z + Math.sin(a) * 2.4, 0.16, 0.34, 0.16, 0.5); if (i % 3 === 0) rust.sweep([[Math.cos(a) * 2.4, y, z + Math.sin(a) * 2.4], [0, y + 4, z]], rectProfile(0.05, 0.05), Z); } }

  /* ---- cobbles ------------------------------------------------------------------------------ */
  const cob = new GeoBuilder(); { const g = new THREE.SphereGeometry(0.5, 8, 5, 0, TAU, 0, Math.PI * 0.62), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const sq = (v) => Math.sign(v) * Math.pow(Math.abs(v) * 2, 0.55) * 0.5; P.setXYZ(i, sq(P.getX(i)), Math.max(P.getY(i), -0.3) * 0.72, sq(P.getZ(i))); } g.computeVertexNormals(); cob.add(g, { project: true }); g.dispose(); }
  const cobL = new GeoBuilder(); cobL.box(0, -0.2, 0, 0.96, 0.5, 0.96, 0.72);
  const cm = [], n = Math.round(CONFIG.courtyard.cobbles * density), pitch = 0.33; let row = 0;
  for (let z = k.z0 + 3; z < k.z1 + 10 && cm.length < n; z += pitch * 0.92, row++) for (let x = -5.6; x < 5.6; x += pitch) { const px = x + (row % 2) * pitch * 0.5 + rng.range(-0.05, 0.05), pz = z + rng.range(-0.05, 0.05), keep = smooth(5.6, 2.8, Math.abs(px)) * 1.25 - 0.32 * (noise3(px * 0.35, pz * 0.35, 2) + 1); if (rng.next() > keep || cm.length >= n) continue; const h = ground(px, pz); cm.push(place(px, h + rng.range(-0.05, 0.025), pz, rng.range(-0.25, 0.25) + rng.int(0, 3) * 1.571, [pitch * rng.range(0.86, 1.04), 0.21 * rng.range(0.8, 1.2), pitch * rng.range(0.84, 1.02)], rng.range(-0.09, 0.09), rng.range(-0.09, 0.09))); }
  scatters.push(new Scatter('cobbles', cm, 0.35, [{ parts: [[cob.build(), mats.cobble]], dist: 17 }, { parts: [[cobL.build(), mats.cobble]], dist: 60 }], { cast: false }));

  /* ---- rubble: three fractured shapes, heaped wherever something above has failed --------------- */
  const rocks = [0, 1, 2].map((i) => { const c = Array.from({ length: 9 }, () => [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1), rng.range(0.42, 0.62)].map((v, j, a) => (j < 3 ? v / Math.hypot(a[0], a[1], a[2]) : v)));
    const f = (x, y, z) => { let d = -9; for (const p of c) d = Math.max(d, x * p[0] + y * p[1] + z * p[2] - p[3]); d = Math.max(d, Math.abs(x) - 0.62, Math.abs(y) - 0.5, Math.abs(z) - 0.66); return d + 0.03 * noise3(x * 5 + i * 9, y * 5, z * 5); }; const g = new GeoBuilder(), s = surfaceNets(f, [-0.85, -0.75, -0.85], [0.85, 0.75, 0.85], 0.17); g.add(s, { project: true }); s.dispose(); return g.build(); });
  const lists = [[], [], []], m = Math.round(CONFIG.courtyard.rubble * density), sources = [...props.lightWells.map(([x, z]) => [x, z, 4.5, F]), [props.brokenSide * (S.towerX - 1), 5, 7, null], [props.brokenSide * (S.towerX + 5), 6, 6, null], [-k.x + 2, k.z0 + 24, 9, null], [k.x - 2, k.z0 + 34, 9, null], [props.brokenSide * 6.4, k.z1 - 3, 5, null]];
  for (let i = 0; i < m; i++) { const [sx, sz, r, y] = rng.pick(sources), a = rng.range(0, TAU), q = rng.next() ** 0.75 * r, x = sx + Math.cos(a) * q, z = sz + Math.sin(a) * q; if (y !== null && Math.abs(x) < 1.6 && rng.chance(0.85)) continue; const s = 0.16 + 1.15 * rng.next() ** 4.5 * (1.2 - q / r), h = Math.max(y ?? -9, y === null ? ground(x, z) : -9); if (y === null && Math.abs(x) < 3.2) continue;
    lists[i % 3].push(place(x, h + s * 0.18, z, rng.range(0, TAU), [s * rng.range(0.8, 1.4), s * rng.range(0.7, 1.1), s], rng.range(-0.6, 0.6), rng.range(-0.6, 0.6))); if (s > 0.62) col.circle(x, z, s * 0.55, h + s * 0.7); }
  lists.forEach((l, i) => scatters.push(new Scatter(`rubble${i}`, l, 0.9, [{ parts: [[rocks[i], mats.rubble]], dist: 90 }])));

  for (const [b, mat, name] of [[rust, mats.rust, 'iron'], [stone, mats.wall, 'cloister'], [trim, mats.trim, 'cloister-trim'], [far, mats.trim, 'skyline'], [dark, mats.rust, 'dark']]) { const me = new THREE.Mesh(b.build(), mat); me.name = `ruins:${name}`; me.castShadow = name !== 'skyline'; me.receiveShadow = true; group.add(me); }
  for (const s of scatters) group.add(s.group);
  return { group, scatters };
}
