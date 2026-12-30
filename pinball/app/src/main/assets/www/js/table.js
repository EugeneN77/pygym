/* ============================================================================
   10. THE TABLE. Static geometry is batched by material; moving parts are
   separate meshes or instances. Everything is rebuilt when the seed changes.
   ========================================================================== */
import { CONFIG, makeRng, clamp, lerp, makeInvader, TYPE_LIST } from './core.js';
import { THREE, LITE, COL, HOSTILE, hdr, V, NOISE, mk, tex, paintHull, paintLivery, paintPlayfield, layoutLamps, lampSpots, tmpM, tmpQ, tmpE, tmpS, tmpC, at, slab, poly, Batch, sweep, circleProf, flipperShape } from './gfx.js';

const std = (color, roughness, metalness, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const basic = (hex, k, extra) => new THREE.MeshBasicMaterial({ color: hdr(hex, k), ...extra });
const OUTLINE = [[-6.7, -12.1], [-6.7, 6.5], [-5.6, 11.2], [-3.2, 14.2], [-2.2, 17], [3.2, 17], [4.2, 14.2], [6.6, 11.2], [7.7, 6.5], [7.7, -12.1]];
const instanced = (geo, mat, n, shadow = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow; return m; };
const poseI = (m, i, x, y, h, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { tmpE.set(rx, ry, rz, 'YXZ'); tmpM.compose(V(x, y, h), tmpQ.setFromEuler(tmpE), tmpS.set(sx, sy, sz)); m.setMatrixAt(i, tmpM); };

/** Voxel craft from a sprite. Shading is baked per face, and depth grows toward the middle of the body. */
function voxelGeo(grid, hex) {
  const P = [], N = [], C = [], H = grid.length, W = grid[0].length, s = 0.103, base = new THREE.Color(hex), eye = new THREE.Color('#f4fffb'), solid = (x, y) => y >= 0 && x >= 0 && y < H && x < W && grid[y][x] > 0;
  const face = (c, k, n, q) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); N.push(...n); C.push(c.r * k, c.g * k, c.b * k); } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!grid[y][x]) continue; const inner = solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1), e = grid[y][x] === 2, c = e ? eye : base, t = e ? 0.17 : inner ? 0.2 : 0.12, x0 = (x - W / 2) * s, x1 = x0 + s * 0.96, z0 = (y - H / 2) * s, z1 = z0 + s * 0.96, b = -0.1;
    face(c, e ? 2.4 : inner ? 1.15 : 0.9, [0, 1, 0], [[x0, t, z1], [x1, t, z1], [x1, t, z0], [x0, t, z0]]); face(c, 0.5, [0, 0, 1], [[x0, b, z1], [x1, b, z1], [x1, t, z1], [x0, t, z1]]); face(c, 0.32, [1, 0, 0], [[x1, b, z1], [x1, b, z0], [x1, t, z0], [x1, t, z1]]); face(c, 0.4, [-1, 0, 0], [[x0, b, z0], [x0, b, z1], [x0, t, z1], [x0, t, z0]]); face(c, 0.25, [0, 0, -1], [[x1, b, z0], [x0, b, z0], [x0, t, z0], [x1, t, z0]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

const WELL_FRAG = NOISE + `uniform float t,lit;uniform vec3 a,b;varying vec2 p;void main(){float r=length(p),an=atan(p.y,p.x);float sw=an+t*(.8+lit*2.4)+2.6/(r+.12);
  float n=fbm(vec3(cos(sw)*1.7,sin(sw)*1.7,r*5.-t*.5));float disc=smoothstep(.36,.44,r)*smoothstep(1.,.5,r);vec3 c=mix(a,b,smoothstep(.42,.8,r))*n*disc*(.75+lit*2.7);
  float ph=smoothstep(.05,0.,abs(r-.4));c+=vec3(1.,.93,.8)*ph*(.55+lit*1.7);float al=max(smoothstep(.42,.38,r),disc*(.35+n*.65));gl_FragColor=vec4(c*smoothstep(.3,.42,r),max(al,ph));}`;

export function buildTable(game) {
  const L = game.layout, seed = game.seed, T = new THREE.Group(), B = new Batch(), rng = makeRng(seed ^ 0x3c3c), out = { group: T }; layoutLamps(L);
  /* ---- materials ---- */
  const plating = paintHull(seed), hull = std('#ffffff', 1, 0.12, { ...plating, normalScale: new THREE.Vector2(0.9, 0.9) }); hull.userData.box = 0.125;
  const dark = std('#33464b', 0.55, 0.65, { normalMap: plating.normalMap }); dark.userData.box = 0.28; const livery = std('#ffffff', 0.6, 0.08, { map: paintLivery(seed) }); livery.userData.box = 0.075;
  const orange = std(COL.orange, 0.38, 0.05), mustard = std(COL.mustard, 0.4, 0.05), steel = std('#d5dcda', 0.2, 1), rubber = std('#f3ead6', 0.75, 0), black = std('#141d20', 0.55, 0.3), petrol = std('#1c5f6c', 0.45, 0.1);
  const clear = new THREE.MeshStandardMaterial({ color: '#c8f4f2', transparent: true, opacity: 0.17, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), win = basic('#ffd27a', 2.1);

  /* ---- playfield ---- */
  const art = paintPlayfield(seed, L), pfMat = LITE ? std('#ffffff', 0.36, 0, { map: art, envMapIntensity: 0.5 }) : new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.8 });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(11, 22).rotateX(-Math.PI / 2), pfMat); pf.position.copy(V(0.5, 0)); pf.receiveShadow = true; T.add(pf);

  /* ---- carrier hull ---- */
  const deck = poly(OUTLINE), hole = new THREE.Path(); hole.moveTo(-5, -11.5); hole.lineTo(-5, 5.5); hole.absarc(0.5, 5.5, 5.5, Math.PI, 0, true); hole.lineTo(6, -11.5); hole.closePath(); deck.holes.push(hole); B.add(hull, slab(deck, -0.35, 0.95, 0.04));
  const grow = (kx, ky) => poly(OUTLINE.map(([x, y]) => [0.5 + (x - 0.5) * kx, (y - 2) * ky + 2])); B.add(hull, slab(grow(1.13, 1.04), -2.5, 1.9, 0.1)); B.add(dark, slab(grow(1.02, 0.98), -3.9, 1.5, 0.05)); B.add(orange, slab(grow(1.145, 1.05), -1.25, 0.28));
  for (const s of [-1, 1]) {
    const w = pts => poly(pts.map(([x, y]) => [0.5 + s * x, y])); B.add(livery, slab(w([[7.4, 5.5], [17.5, -4.5], [19, -11.5], [17.2, -12.6], [7.4, -11]]), -2.25, 0.55, 0.08));
    B.add(hull, slab(w([[17, -3.6], [18, -2.4], [19.2, -6], [20, -14], [18.4, -14.5], [17.2, -12]]), -2.7, 1.5, 0.1)); B.add(dark, new THREE.CylinderGeometry(1, 1.25, 5.4, 28), at(0.5 + s * 11.6, -9.6, -1.4, 0, Math.PI / 2)); B.add(orange, new THREE.CylinderGeometry(1.28, 1.28, 0.7, 28), at(0.5 + s * 11.6, -8.6, -1.4, 0, Math.PI / 2)); B.add(steel, new THREE.TorusGeometry(1.05, 0.13, 10, 32), at(0.5 + s * 11.6, -6.9, -1.4));
  }
  const flat = (mat, pts, h = 0.646) => B.add(mat, slab(poly(pts), h, 0.012));
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const y = 11.45 + k * 0.42, c = x => 0.5 + s * x; flat([orange, mustard, petrol][k], [[c(0), y + 0.5], [c(4.6), y - 0.72], [c(4.6), y - 0.98], [c(0), y + 0.24]].sort(() => 0)); }
  flat(orange, [[-6.62, -11.9], [-6.32, -11.9], [-6.32, 6.4], [-6.62, 6.4]]); flat(orange, [[7.32, -11.9], [7.62, -11.9], [7.62, 6.4], [7.32, 6.4]]); flat(mustard, [[-6.24, -11.9], [-6.1, -11.9], [-6.1, 6.4], [-6.24, 6.4]]); flat(mustard, [[7.1, -11.9], [7.24, -11.9], [7.24, 6.4], [7.1, 6.4]]);
  // Steel lining along the playfield edge.
  const edge = [[-5.02, -11.5, 0]]; for (let i = 0; i <= 60; i++) { const a = Math.PI * (1 - i / 60); edge.push([0.5 + Math.cos(a) * 5.52, 5.5 + Math.sin(a) * 5.52, 0]); } edge.push([6.02, -11.5, 0]); B.add(steel, sweep(edge, 0, edge.length - 1, circleProf(0, 0.6, 0.055, 6), true));
  // Command bridge at the bow.
  B.box(hull, 0.5, 14.1, 0.64, 5.8, 2.1, 1); B.box(dark, 0.5, 14.2, 1.64, 5, 1.8, 0.16); B.box(hull, 0.5, 14.3, 1.8, 4, 1.6, 0.95); B.box(orange, 0.5, 14.3, 2.75, 4.2, 1.75, 0.14); B.box(hull, 0.5, 14.4, 2.89, 2.4, 1.2, 0.7); B.box(dark, 0.5, 14.4, 3.59, 1.3, 0.8, 0.3);
  for (const s of [-1, 1]) { B.box(hull, 0.5 + s * 3.9, 13.2, 0.64, 1.3, 1.3, 0.75); B.cyl(dark, 0.5 + s * 3.9, 13.2, 1.39, 0.42, 0.34, 0.4); B.cyl(steel, 0.5 + s * 1.6, 14.6, 2.89, 0.035, 0.02, 2.2, 6); B.add(steel, new THREE.SphereGeometry(0.62, 20, 8, 0, 6.29, 0, 1.0), at(0.5 + s * 2.35, 14.5, 3.2, 0, 2.45)); B.cyl(dark, 0.5 + s * 2.35, 14.5, 1.8, 0.07, 0.07, 1.3, 8); }
  for (let i = 0; i < 15; i++) if (rng() < 0.86) B.box(win, 0.5 + (i - 7) * 0.24, 13.49, 2.25, 0.14, 0.02, 0.16); for (let i = 0; i < 9; i++) B.box(win, 0.5 + (i - 4) * 0.24, 13.79, 3.2, 0.17, 0.02, 0.2);
  // Greebles crowd every spare bit of deck.
  const gm = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.35 }), n = LITE ? 260 : 460, gb = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), gm, n, true); gb.frustumCulled = true; const pal = ['#eadbbd', '#d9c7a2', '#4b6066', '#33464b', '#e9582f', '#c9b48c'].map(c => new THREE.Color(c));
  for (let i = 0; i < n; i++) { let x, y, tries = 0; do { const s = rng() < 0.5 ? -1 : 1; if (rng() < 0.45) { x = 0.5 + s * rng.range(5.72, 6.5); y = rng.range(-11.6, 6); } else { x = 0.5 + s * rng.range(2.4, 6.4); y = rng.range(7, 12.4); } } while (tries++ < 40 && (Math.hypot(x - 0.5, Math.max(0, y - 5.5)) < 5.95 || Math.abs(x - 0.5) > (y < 6.5 ? 6.55 : 6.55 - (y - 6.5) * 0.24 - Math.max(0, y - 11.2) * 0.55))); const k = rng(); poseI(gb, i, x, y, 0.62, 0, 0, 0, rng.range(0.08, 0.42), k * k * 0.42 + 0.04, rng.range(0.08, 0.5)); gb.setColorAt(i, rng.pick(pal)); } gb.instanceMatrix.needsUpdate = true; T.add(gb);
  // Name board on the bridge.
  { const [c, g] = mk(1024, 200); g.fillStyle = '#10272d'; g.fillRect(0, 0, 1024, 200); g.strokeStyle = COL.mustard; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 180); g.font = '92px Michroma'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe2a8'; g.fillText('TILT VECTOR', 512, 106); const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.98), new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color(1.5, 1.5, 1.5) })); m.position.copy(V(0.5, 12.86, 1.26)); m.rotation.x = -0.5; T.add(m); out.sign = m; B.box(dark, 0.5, 12.92, 0.64, 5.2, 0.24, 0.5); }

  /* ---- walls, from the same data as the colliders ---- */
  const M = { metal: steel, hull, lane: orange, ramp: steel };
  for (const w of L.walls) { for (let i = 0; i < w.pts.length - 1; i++) { const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1], l = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax); B.box(M[w.mat], (ax + bx) / 2, (ay + by) / 2, 0, l, w.r * 2, w.h, a); if (w.mat === 'hull') B.box(orange, (ax + bx) / 2, (ay + by) / 2, w.h, l, w.r * 1.3, 0.03, a); } for (const [x, y] of w.pts) { B.cyl(M[w.mat], x, y, 0, w.r, w.r, w.h, 12); if (w.mat === 'lane') B.cyl(mustard, x, y, w.h, w.r * 1.15, w.r * 0.8, 0.06, 12); } }
  for (const a of L.arcs) if (a.visible) { const S = []; for (let i = 0; i <= 28; i++) { const t = lerp(a.a1, a.a0, i / 28); S.push([a.x + Math.cos(t) * a.R, a.y + Math.sin(t) * a.R, 0]); } B.add(steel, sweep(S, 0, 28, [[a.r, 0], [a.r, 0.5], [-a.r, 0.5], [-a.r, 0]])); }
  for (const s of L.gates) { const a = Math.atan2(s.dy, s.dx), l = Math.sqrt(s.l2); B.box(mustard, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0.14, l * 0.86, 0.03, 0.26, a); B.box(steel, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0.52, l, 0.04, 0.04, a); }

  /* ---- slingshots and turrets ---- */
  out.turrets = [];
  for (const s of L.slings) {
    const [t, o, q] = s.pts; for (const [x, y] of s.pts) { B.cyl(rubber, x, y, 0.1, 0.15, 0.15, 0.3); B.cyl(steel, x, y, 0, 0.09, 0.09, 0.5, 10); }
    for (const [a, b] of [[t, o], [o, q], [q, t]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); B.box(rubber, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.18, l, 0.2, 0.14, Math.atan2(b[1] - a[1], b[0] - a[0])); }
    const cx = (t[0] + o[0] + q[0]) / 3, cy = (t[1] + o[1] + q[1]) / 3, tri = k => { const p = s.pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); return poly(p); }; B.add(orange, slab(tri(1.12), 0.5, 0.05, 0.015)); B.add(mustard, slab(tri(0.92), 0.555, 0.012)); B.add(petrol, slab(tri(0.74), 0.57, 0.012));
    const tx = 2.72 * s.side, ty = -5.85; B.cyl(dark, tx, ty, 0.55, 0.4, 0.34, 0.2, 24); B.cyl(steel, tx, ty, 0.75, 0.3, 0.3, 0.05, 24);
    const head = new THREE.Group(); head.position.copy(V(tx, ty, 0.8)); const HB = new Batch(); HB.add(hull, new THREE.SphereGeometry(0.31, 20, 12, 0, 6.29, 0, 1.6)); HB.add(orange, new THREE.TorusGeometry(0.31, 0.035, 8, 24).rotateX(Math.PI / 2)); for (const k of [-0.12, 0.12]) { HB.add(dark, new THREE.CylinderGeometry(0.05, 0.065, 0.72, 10).rotateX(-Math.PI / 2).translate(k, 0.12, -0.42)); HB.add(mustard, new THREE.CylinderGeometry(0.075, 0.075, 0.12, 10).rotateX(-Math.PI / 2).translate(k, 0.12, -0.72)); } HB.flush(head); T.add(head); out.turrets.push(head);
  }

  /* ---- ramps and wireforms ---- */
  const [cc, cg] = mk(128, 256); cg.fillStyle = '#ff7b3d'; for (let k = 0; k < 2; k++) { const y = 20 + k * 128; cg.beginPath(); cg.moveTo(16, y + 56); cg.lineTo(64, y); cg.lineTo(112, y + 56); cg.lineTo(112, y + 84); cg.lineTo(64, y + 28); cg.lineTo(16, y + 84); cg.fill(); } const chev = tex(cc, { repeat: 1 }); out.chevron = new THREE.MeshBasicMaterial({ map: chev, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  for (const r of L.rails) {
    const S = r.S, k = r.split, w = i => lerp(0.76, 0.5, clamp(i / 46, 0, 1)); B.add(clear, sweep(S, 0, k, [[0, 0, -1], [0, 0, 1]], false, w)); for (const s of [-1, 1]) { B.add(clear, sweep(S, 0, k, [[0, 0, s], [0, 0.5, s]], false, w)); B.add(orange, sweep(S, 0, k, circleProf(0, 0.5, 0.045).map(([u, v]) => [u, v, s]), true, w)); }
    const cm = new THREE.Mesh(sweep(S, 3, k - 4, [[0, 0.012, -0.62], [0, 0.012, 0.62]], false, w), out.chevron); T.add(cm);
    for (const [u, v] of [[-0.2, 0.08], [0.2, 0.08], [-0.34, 0.34], [0.34, 0.34]]) B.add(steel, sweep(S, k - 1, r.N, circleProf(u, v, 0.034, 6), true));
    for (let i = k + 2; i < r.N; i += 13) { const a = S[i - 1], b = S[Math.min(i + 1, r.N)]; B.add(steel, new THREE.TorusGeometry(0.35, 0.028, 6, 14, Math.PI), at(S[i][0], S[i][1], S[i][2] + 0.34, Math.atan2(b[0] - a[0], -(b[1] - a[1])), 0, Math.PI)); if (Math.abs(S[i][0]) > 4.42 && i % 2) B.box(steel, 4.9 * r.side, S[i][1], S[i][2] + 0.1, 0.3, 0.07, 0.05); }
    B.box(mustard, r.mouth.x, r.mouth.y - 0.02, 0, 1.46, 0.09, 0.02, r.side * -0.2);
  }

  /* ---- bumpers ---- */
  const capC = mk(512, 128), cx2 = capC[1]; for (let i = 0; i < 24; i++) { cx2.fillStyle = i % 2 ? COL.orange : COL.cream; cx2.fillRect(i * 512 / 24, 0, 512 / 24 + 1, 128); } cx2.fillStyle = COL.ink; cx2.fillRect(0, 84, 512, 10); cx2.fillStyle = COL.mustard; cx2.fillRect(0, 94, 512, 34);
  const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  out.bCap = instanced(lathe([[0.56, 0.7], [0.66, 0.74], [0.68, 0.8], [0.6, 0.9], [0.4, 0.99], [0.2, 1.03], [0.0001, 1.04]]), std('#ffffff', 0.32, 0.05, { map: tex(capC[0]), side: THREE.DoubleSide }), 3, true); out.bBody = instanced(new THREE.CylinderGeometry(0.4, 0.46, 0.66, 28, 1, true).translate(0, 0.38, 0), new THREE.MeshBasicMaterial(), 3); out.bSkirt = instanced(lathe([[0.4, 0.2], [0.64, 0.24], [0.66, 0.19], [0.5, 0.1], [0.5, 0]]), steel, 3, true); T.add(out.bCap, out.bBody, out.bSkirt);
  L.bumpers.forEach((b, i) => { poseI(out.bSkirt, i, b.x, b.y, 0); poseI(out.bBody, i, b.x, b.y, 0); poseI(out.bCap, i, b.x, b.y, 0); out.bBody.setColorAt(i, tmpC.set('#fff')); });

  /* ---- targets, spinners, flippers, plunger ---- */
  const tc = mk(128, 128), t2 = tc[1]; t2.fillStyle = COL.cream; t2.fillRect(0, 0, 128, 128); t2.fillStyle = COL.orange; t2.fillRect(0, 0, 128, 22); t2.fillStyle = COL.ink; t2.beginPath(); t2.moveTo(64, 34); t2.lineTo(98, 46); t2.lineTo(94, 86); t2.lineTo(64, 112); t2.lineTo(34, 86); t2.lineTo(30, 46); t2.fill(); t2.fillStyle = COL.mustard; t2.font = '700 46px Michroma'; t2.textAlign = 'center'; t2.fillText('S', 64, 90);
  const dm = std('#ffffff', 0.5, 0, { map: tex(tc[0]) }), dg = new THREE.BoxGeometry(0.72, 0.66, 0.11); out.drops = L.drops.map(d => { const m = new THREE.Mesh(dg, dm); m.position.copy(V(d.cx, d.cy, 0.33)); m.rotation.y = Math.atan2(d.nx, -d.ny); m.castShadow = true; T.add(m); return m; });
  L.arms.forEach(d => { const a = Math.atan2(d.nx, -d.ny); B.add(mustard, new THREE.CylinderGeometry(0.31, 0.31, 0.1, 24), at(d.cx, d.cy, 0.34, a, Math.PI / 2)); B.add(black, new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24), at(d.cx, d.cy, 0.34, a, Math.PI / 2)); B.add(orange, new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16), at(d.cx, d.cy, 0.34, a, Math.PI / 2)); });
  const sc = mk(128, 64), s2 = sc[1]; s2.fillStyle = COL.cream; s2.fillRect(0, 0, 128, 64); s2.fillStyle = COL.orange; for (let i = -1; i < 5; i++) { s2.beginPath(); s2.moveTo(i * 32, 64); s2.lineTo(i * 32 + 16, 64); s2.lineTo(i * 32 + 48, 0); s2.lineTo(i * 32 + 32, 0); s2.fill(); }
  const sm = std('#ffffff', 0.35, 0.1, { map: tex(sc[0]) }); out.spin = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.44, 0.04), sm); m.position.copy(V(4.44 * s, 3.4, 0.46)); m.castShadow = true; T.add(m); B.box(steel, 4.44 * s, 3.4, 0.45, 1.12, 0.03, 0.03); return { m, v: 0 }; });
  const F = CONFIG.flipper, fb = new Batch(), fShape = flipperShape(F.rBase, F.rTip, F.length); fb.add(orange, slab(fShape, 0.14, 0.24)); fb.add(hull, slab(flipperShape(F.rBase - 0.05, F.rTip - 0.05, F.length), 0.06, 0.42, 0.02)); fb.add(mustard, slab(flipperShape(0.13, 0.05, F.length * 0.9), 0.5, 0.015)); fb.cyl(steel, 0, 0, 0.48, 0.13, 0.1, 0.12, 20);
  const proto = new THREE.Group(); fb.flush(proto); out.flippers = game.flippers.map(f => { const m = proto.clone(); m.position.copy(V(f.x, f.y)); T.add(m); return m; });
  out.plunger = new THREE.Group(); { const pb = new Batch(); pb.add(steel, new THREE.CylinderGeometry(0.07, 0.07, 2.4, 10).rotateX(Math.PI / 2).translate(0, 0.27, 1.25)); pb.add(orange, new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16).rotateX(Math.PI / 2).translate(0, 0.27, 0.08)); for (let i = 0; i < 6; i++) pb.add(steel, new THREE.TorusGeometry(0.15, 0.022, 6, 16).translate(0, 0.27, 0.3 + i * 0.16)); pb.flush(out.plunger); } T.add(out.plunger);
  // Apron, with the drain cut in a V.
  B.add(hull, slab(poly([[-5, -11.55], [-5, -9.75], [-3.7, -9.75], [-1.15, -10.95], [1.15, -10.95], [3.7, -9.75], [5, -9.75], [5, -11.55]]), 0.44, 0.14, 0.02)); for (const s of [-1, 1]) { B.add(orange, slab(poly([[4.9 * s, -9.95], [3.75 * s, -9.95], [1.35 * s, -11.08], [1.95 * s, -11.08], [3.88 * s, -10.18], [4.9 * s, -10.18]]), 0.59, 0.012)); B.add(mustard, slab(poly([[4.9 * s, -10.27], [3.92 * s, -10.27], [2.2 * s, -11.08], [2.55 * s, -11.08], [4.0 * s, -10.42], [4.9 * s, -10.42]]), 0.59, 0.012)); }

  /* ---- black hole and exit portal ---- */
  const wmat = (a, b) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lit: { value: 0 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }, vertexShader: 'varying vec2 p;void main(){p=position.xy/1.15;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: WELL_FRAG });
  out.well = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), wmat('#ffe9c4', '#ff5a24')); out.well.rotation.x = -Math.PI / 2; out.well.position.copy(V(L.well.x, L.well.y, 0.02)); out.well.renderOrder = 2; T.add(out.well);
  { const r = L.rails[1], i = Math.round(r.N * 0.44), p = r.S[i], q = r.S[i + 1]; out.portal = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), wmat('#dffcff', '#2fb5c4')); out.portal.position.copy(V(p[0], p[1], p[2] + 0.3)); out.portal.rotation.set(-0.35, Math.atan2(q[0] - p[0], -(q[1] - p[1])), 0, 'YXZ'); out.portal.renderOrder = 3; T.add(out.portal); }

  /* ---- lamps ---- */
  const kinds = { dot: new THREE.CircleGeometry(0.2, 24), arrow: new THREE.ShapeGeometry(poly([[0, 0.27], [0.23, -0.2], [-0.23, -0.2]])), bar: new THREE.ShapeGeometry(poly([[-0.47, -0.12], [0.47, -0.12], [0.47, 0.12], [-0.47, 0.12]])) }; out.lamps = {}; out.lampMeshes = [];
  for (const k in kinds) { const list = lampSpots.filter(s => s.k === k), m = instanced(kinds[k].rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(), list.length); list.forEach((s, i) => { poseI(m, i, s.x, s.y, 0.014, 0, s.rot); m.setColorAt(i, tmpC.set('#000')); out.lamps[s.id] = { m, i, c: new THREE.Color(s.col), v: 0, t: 0, x: s.x, y: s.y }; }); T.add(m); out.lampMeshes.push(m); }
  const run = []; for (let y = -11; y < 5.4; y += 0.82) run.push([-5.5, y]); for (let a = Math.PI; a > 0; a -= 0.145) run.push([0.5 + Math.cos(a) * 6.0, 5.5 + Math.sin(a) * 6.0]); for (let y = 5.2; y > -11.2; y -= 0.82) run.push([6.5, y]); out.runway = instanced(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial(), run.length); run.forEach(([x, y], i) => { poseI(out.runway, i, x, y, 0.68); out.runway.setColorAt(i, tmpC.set('#000')); }); out.runway.userData.n = run.length; T.add(out.runway);

  /* ---- hostiles ---- */
  const arng = makeRng(seed ^ 0xa11e), amat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }); amat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*.85;'); };
  out.sprites = {}; out.aliens = {}; for (const t of TYPE_LIST) { const fr = makeInvader(arng, t === 'tank'); out.sprites[t] = fr; out.aliens[t] = fr.map(g => { const m = instanced(voxelGeo(g, HOSTILE[t]), amat, 26, true); m.receiveShadow = false; m.count = 0; m.setColorAt(0, tmpC.set('#fff')); T.add(m); return m; }); }
  out.boss = buildBoss(seed); T.add(out.boss.group);
  out.wing = buildWingmen(hull, orange, mustard, dark); T.add(out.wing.group);
  B.flush(T); out.dispose = () => T.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); return out;
}

/** Mothership: lathed saucer with seeded ribs, a lit reactor and a hex shield. */
function buildBoss(seed) {
  const rng = makeRng(seed ^ 0xb055), group = new THREE.Group(), body = new THREE.Group(), B = new Batch(), shell = std('#7c2a6b', 0.35, 0.55), rib = std('#2b1430', 0.5, 0.7), glow = basic('#ff3c98', 2.6), pale = std('#ffc4de', 0.4, 0.2); const k = rng.range(0.85, 1.15);
  B.add(shell, new THREE.LatheGeometry([[0.0001, -0.3], [0.5, -0.28], [1.05, -0.06], [1.28, 0.05], [1.22, 0.14], [0.86, 0.3 * k], [0.62, 0.36 * k], [0.6, 0.42 * k]].map(p => new THREE.Vector2(...p)), 48)); B.add(pale, new THREE.TorusGeometry(1.24, 0.05, 8, 48).rotateX(Math.PI / 2).translate(0, 0.08, 0)); const n = rng.int(7, 11);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; B.add(rib, new THREE.BoxGeometry(0.16, 0.16, 0.7).translate(0, 0.24, 0.86), new THREE.Matrix4().makeRotationY(a)); B.add(glow, new THREE.SphereGeometry(0.075, 10, 8).translate(0, 0.16, 1.17), new THREE.Matrix4().makeRotationY(a + Math.PI / n)); B.add(rib, new THREE.ConeGeometry(0.1, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0.02, 1.45), new THREE.Matrix4().makeRotationY(a)); }
  B.flush(body); group.add(body); const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 14, 0, 6.29, 0, 1.6), basic('#ff3c98', 2)); core.position.y = 0.36 * k; group.add(core);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.62, 48, 24, 0, 6.29, 0, 1.57), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hit: { value: 0 }, on: { value: 1 } }, vertexShader: 'varying vec3 n,v,p;void main(){p=position;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: `uniform float t,hit,on;varying vec3 n,v,p;float hex(vec2 q){q.x*=1.1547;q.y+=mod(floor(q.x),2.)*.5;q=abs(fract(q)-.5);return abs(max(q.x*1.5+q.y,q.y*2.)-1.);}
    void main(){float f=pow(1.-abs(dot(n,v)),2.2);float h=smoothstep(.12,.02,hex(p.xz*3.4));gl_FragColor=vec4(vec3(1.,.42,.72)*(f*1.5+h*(.22+hit*1.6)+hit*.35+.05+.06*sin(t*3.+p.y*9.))*on,1.);}` })); group.add(shield);
  const bar = new THREE.Mesh(new THREE.RingGeometry(1.72, 1.86, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { hp: { value: 1 }, sh: { value: 1 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float hp,sh;varying vec2 p;void main(){float a=atan(p.x,-p.y)/6.2831853+.5;float on=step(a,hp);gl_FragColor=vec4(mix(vec3(.12,.02,.07),mix(vec3(2.4,.35,1.1),vec3(.7,1.9,2.),sh),on),.9);}' })); bar.rotation.x = -Math.PI / 2; bar.position.y = -0.46; group.add(bar); group.visible = false; return { group, body, core, shield, bar };
}
/** Two escort fighters off the wings, visible when the screen is wide enough. */
function buildWingmen(hull, orange, mustard, dark) {
  const group = new THREE.Group(), list = [], B = new Batch(), p = new THREE.Group(); B.add(hull, new THREE.LatheGeometry([[0.0001, -2.4], [0.16, -1.9], [0.34, -0.9], [0.42, 0.2], [0.36, 1.2], [0.24, 1.5]].map(q => new THREE.Vector2(...q)), 20).rotateX(Math.PI / 2)); B.add(orange, new THREE.CylinderGeometry(0.435, 0.435, 0.3, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1)); B.add(dark, new THREE.SphereGeometry(0.26, 14, 8).scale(1, 0.8, 2).translate(0, 0.24, -0.75));
  for (const s of [-1, 1]) { const w = poly([[0.3 * s, 0.2], [2.1 * s, -1.1], [2.1 * s, -1.6], [0.3 * s, -1.2]]); B.add(hull, slab(w, -0.05, 0.1)); B.add(mustard, slab(poly([[1.2 * s, -0.46], [1.55 * s, -0.7], [1.55 * s, -1.47], [1.2 * s, -1.4]]), 0.055, 0.01)); B.add(orange, new THREE.CylinderGeometry(0.09, 0.13, 1.7, 10).rotateX(-Math.PI / 2).translate(2.1 * s, 0, 0.7)); B.add(orange, new THREE.BoxGeometry(0.06, 0.7, 0.7).rotateX(-0.4).translate(0.26 * s, 0.42, 1.1)); }
  B.flush(p); const gm = basic('#ffb35a', 2.6, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); for (const s of [-1, 1]) { const g = p.clone(), e = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.7, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.3), gm); g.add(e); g.scale.setScalar(0.92); group.add(g); list.push({ g, e, s }); } return { group, list };
}

/** Per-frame view update. Positions blend between the last two physics ticks so motion stays smooth at any refresh rate. */
export function syncTable(o, g, a, dt, t, show) {
  const F = CONFIG.flipper; g.flippers.forEach((f, i) => { const q = lerp(f.prev, f.ang, a); o.flippers[i].rotation.y = f.side < 0 ? q : Math.PI - q; });
  o.turrets.forEach((h, i) => { h.rotation.y = -g.turret[g.layout.slings[i].side < 0 ? 0 : 1]; h.userData.k = Math.max(0, (h.userData.k || 0) - dt * 9); h.children.forEach(c => c.position.z = h.userData.k * 0.1); });
  o.drops.forEach((m, i) => { const w = g.drops[i] ? -0.36 : 0.33; m.position.y += (w - m.position.y) * Math.min(1, dt * 16); });
  o.spin.forEach(s => { s.v *= Math.exp(-dt * 1.5); s.m.rotation.x += s.v * dt; }); o.plunger.position.copy(V(5.58, -9.86 - g.charge * 0.95));
  const W = o.well.material.uniforms; W.t.value = t; W.lit.value += ((g.lit ? 1 : 0.12) - W.lit.value) * Math.min(1, dt * 3); const P = o.portal.material.uniforms; P.t.value = -t; o.pk = Math.max(0.1, (o.pk || 0) - dt * 0.9); P.lit.value = o.pk; o.chevron.map.offset.y = -t * 0.45; o.chevron.color.setScalar(0.5 + 0.35 * Math.sin(t * 5) ** 2 + (g.multiball ? 0.8 : 0));
  o.bump = o.bump || [0, 0, 0]; g.layout.bumpers.forEach((b, i) => { const k = o.bump[i] = Math.max(0, o.bump[i] - dt * 5.5); poseI(o.bCap, i, b.x, b.y, -k * 0.13, 0, 0, 0, 1 + k * 0.06, 1, 1 + k * 0.06); o.bBody.setColorAt(i, tmpC.copy(hdr('#ffb040', 0.5 + 0.16 * Math.sin(t * 2 + i * 2) + k * 4.4))); }); o.bCap.instanceMatrix.needsUpdate = true; o.bBody.instanceColor.needsUpdate = true;
  // Hostiles.
  const fr = (t * 1.7 | 0) % 2; for (const ty in o.aliens) o.aliens[ty].forEach((m, k) => { m.count = 0; m.visible = k === fr; });
  for (const q of g.aliens) { const m = o.aliens[q.type][fr]; if (m.count >= 26 || q.t < 0) continue; const i = m.count++, s = 1 + q.flash * 0.16; poseI(m, i, q.x, q.y, q.h + 0.08, 0.58, 0, q.tilt, s); m.setColorAt(i, tmpC.setScalar(1 + q.flash * 3)); } for (const ty in o.aliens) { const m = o.aliens[ty][fr]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  const B = g.boss, b = o.boss; b.group.visible = !!B; if (B) { b.group.position.copy(V(B.x, B.y, B.h + 0.15)); b.body.rotation.y = t * 0.55; b.group.rotation.z = -B.vx * 0.05; b.core.scale.setScalar(1 + Math.sin(t * 6) * 0.03 + B.flash * 0.14); b.core.material.color.copy(hdr('#ff3c98', 1.5 + B.flash * 5)); const u = b.shield.material.uniforms; u.t.value = t; u.hit.value = Math.max(0, u.hit.value - dt * 3.5); u.on.value += ((B.shielded ? 1 : 0) - u.on.value) * Math.min(1, dt * 5); b.shield.visible = u.on.value > 0.02; const h = b.bar.material.uniforms; h.hp.value = B.shielded ? B.sh / CONFIG.boss.shield : B.hp / B.max; h.sh.value = B.shielded ? 1 : 0; }
  o.wing.list.forEach(({ g: w, e, s }, i) => { w.position.set(0.5 + s * 13.4 + Math.sin(t * 0.6 + i * 2) * 0.45, 0.6 + Math.sin(t * 0.9 + i) * 0.35, -3.4 + Math.sin(t * 0.43 + i * 3) * 1.1); w.rotation.set(0.05, 0, -Math.cos(t * 0.6 + i * 2) * 0.24); e.scale.z = 0.85 + Math.random() * 0.3; });
  // Lamps: game state sets the target level, a light show can override it for a moment.
  const on = (id, v) => { const l = o.lamps[id]; if (l) l.t = v; }, bl = 0.5 + 0.5 * Math.sin(t * 9), slow = 0.5 + 0.5 * Math.sin(t * 3.4), play = g.phase !== 'bonus';
  for (let i = 0; i < 3; i++) { on('lane' + i, g.lanes[i] ? 1 : g.skillOn && g.skill === i ? bl : 0); on('drop' + i, g.drops[i] ? 1 : 0.12 + slow * 0.25); on('arm' + i, g.arms[i] ? 1 : 0.12); on('warp' + i, i < g.warp ? 1 : 0); } for (let i = 2; i <= 6; i++) on('mult' + i, g.mult >= i ? 1 : 0); for (const s of ['L', 'R']) { const hot = g.multiball ? bl : g.lastRamp && g.time - g.lastRampT < 7 && (s === 'L') === (g.lastRamp > 0) ? bl : slow * 0.55; on('ramp' + s, hot); on('ramp2' + s, hot * 0.8); on('orbit' + s, slow * 0.35); } on('well', g.lit ? bl : 0.04); on('well2', g.lit ? 1 - bl : 0.04); on('save', play && g.save > 0 ? (g.save < 3 ? bl : 1) : g.extra > 0 ? slow : 0); on('kick', g.kickback ? 1 : 0); for (let i = 0; i < 4; i++) { const w = (g.wave - 1) % CONFIG.rules.bossEvery; on('w' + i, i < w ? 1 : i === w ? bl : 0); }
  for (const id in o.lamps) { const l = o.lamps[id], sh = show > 0 ? Math.max(0, Math.sin(t * 16 - l.y * 0.9 + Math.abs(l.x))) : -1, want = sh >= 0 ? sh : l.t; l.v += (want - l.v) * Math.min(1, dt * 22); l.m.setColorAt(l.i, tmpC.copy(l.c).multiplyScalar(0.07 + l.v * 2.3)); } for (const m of o.lampMeshes) m.instanceColor.needsUpdate = true;
  const n = o.runway.userData.n, alarm = g.stun > 0 || g.shield < 25; for (let i = 0; i < n; i++) { const k = Math.pow(0.5 + 0.5 * Math.sin((i / n) * 37 - t * 5), 6); o.runway.setColorAt(i, tmpC.copy(hdr(alarm ? '#ff2b3c' : g.multiball ? '#7ff2f2' : '#ffb347', 0.25 + (alarm ? bl : k) * 2.6))); } o.runway.instanceColor.needsUpdate = true;
}
