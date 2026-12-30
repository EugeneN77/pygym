/* ============================================================================
   10. THE TABLE. Static geometry is batched by material; moving parts are
   separate meshes or instances. Everything is rebuilt when the seed changes.
   ========================================================================== */
import { CONFIG, makeRng, clamp, lerp, makeInvader, TYPE_LIST } from './core.js';
import { THREE, LITE, look, HOSTILE, hdr, V, NOISE, mk, tex, paintHull, paintLivery, paintMat, Paint, tmpM, tmpQ, tmpE, tmpS, tmpC, at, slab, poly, Batch, sweep, circleProf, flipperShape } from './gfx.js';
import { pick, planLamps, paintInserts, paintField, paintGlow, paintPlastics, paintFrame, paintGlass, CELL, FRAME, GLASS_H } from './art.js';
import { buildToys, TURRET } from './toys.js';

const std = (color, roughness, metalness, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const basic = (hex, k, extra) => new THREE.MeshBasicMaterial({ color: hdr(hex, k), ...extra });
const OUTLINE = [[-6.7, -12.1], [-6.7, 6.5], [-5.6, 11.2], [-3.2, 14.2], [-2.2, 17], [3.2, 17], [4.2, 14.2], [6.6, 11.2], [7.7, 6.5], [7.7, -12.1]];
const instanced = (geo, mat, n, shadow = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow; return m; };
const poseI = (m, i, x, y, h, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { tmpE.set(rx, ry, rz, 'YXZ'); tmpM.compose(V(x, y, h), tmpQ.setFromEuler(tmpE), tmpS.set(sx, sy, sz)); m.setMatrixAt(i, tmpM); };

/** Voxel craft from a sprite. Shading is baked per face, and depth grows toward the middle of the body. */
function voxelGeo(grid, hex) {
  const P = [], N = [], C = [], H = grid.length, W = grid[0].length, s = 0.103, base = new THREE.Color(hex), eye = new THREE.Color('#ffffff'), solid = (x, y) => y >= 0 && x >= 0 && y < H && x < W && grid[y][x] > 0;
  const face = (c, k, n, q) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); N.push(...n); C.push(c.r * k, c.g * k, c.b * k); } };
  // A dark base plate one cell wider than the craft works as an ink outline, so hostiles stand out from busy artwork.
  const rim = new THREE.Color(look.T.ink); for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) { if (!solid(x, y) && !solid(x - 1, y) && !solid(x + 1, y) && !solid(x, y - 1) && !solid(x, y + 1)) continue; const x0 = (x - W / 2 + 0.12) * s, x1 = x0 + s * 0.78, z0 = (y - H / 2 + 0.12) * s, z1 = z0 + s * 0.78, j = s * 0.13; face(rim, 1, [0, 1, 0], [[x0 - j, -0.11, z1 + j], [x1 + j, -0.11, z1 + j], [x1 + j, -0.11, z0 - j], [x0 - j, -0.11, z0 - j]]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!grid[y][x]) continue; const inner = solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1), e = grid[y][x] === 2, c = e ? eye : base, t = e ? 0.17 : inner ? 0.2 : 0.12, x0 = (x - W / 2) * s, x1 = x0 + s * 0.96, z0 = (y - H / 2) * s, z1 = z0 + s * 0.96, b = -0.1;
    face(c, e ? 2.4 : inner ? 1.15 : 0.9, [0, 1, 0], [[x0, t, z1], [x1, t, z1], [x1, t, z0], [x0, t, z0]]); face(c, 0.5, [0, 0, 1], [[x0, b, z1], [x1, b, z1], [x1, t, z1], [x0, t, z1]]); face(c, 0.32, [1, 0, 0], [[x1, b, z1], [x1, b, z0], [x1, t, z0], [x1, t, z1]]); face(c, 0.4, [-1, 0, 0], [[x0, b, z0], [x0, b, z1], [x0, t, z1], [x0, t, z0]]); face(c, 0.25, [0, 0, -1], [[x1, b, z0], [x0, b, z0], [x0, t, z0], [x1, t, z0]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

const WELL_FRAG = NOISE + `uniform float t,lit;uniform vec3 a,b;varying vec2 p;void main(){float r=length(p),an=atan(p.y,p.x);float sw=an+t*(.8+lit*2.4)+2.6/(r+.12);
  float n=fbm(vec3(cos(sw)*1.7,sin(sw)*1.7,r*5.-t*.5));float disc=smoothstep(.36,.44,r)*smoothstep(1.,.5,r);vec3 c=mix(a,b,smoothstep(.42,.8,r))*n*disc*(.75+lit*2.7);
  float ph=smoothstep(.05,0.,abs(r-.4));c+=vec3(1.,.93,.8)*ph*(.55+lit*1.7);float al=max(smoothstep(.42,.38,r),disc*(.35+n*.65));gl_FragColor=vec4(c*smoothstep(.3,.42,r),max(al,ph));}`;

/** Point a part's UVs at the plastics sheet. `fn` turns a table position into sheet pixels. */
const onSheet = (geo, fn) => { const p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const [x, y] = fn(p.getX(i), -p.getZ(i)); uv[i * 2] = x / 1024; uv[i * 2 + 1] = 1 - y / 1024; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; };
/** Map a box's own 0..1 face UVs into one cell of the sheet. */
const cellBox = (w, h, d, cell) => { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, [cx, cy, cw, ch] = CELL[cell]; for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * cw) / 1024, 1 - (cy + (1 - uv.getY(i)) * ch) / 1024); return g; };
const face = (shape, h) => new THREE.ShapeGeometry(shape, 48).rotateX(-Math.PI / 2).translate(0, h, 0);
const starShape = (n, r0, r1) => poly(Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? r1 : r0, a = i * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; }));

export function buildTable(game) {
  const { id, T } = look, M = T.mat, L = game.layout, seed = game.seed, G = new THREE.Group(), out = { group: G }, lamps = planLamps(id, T, L);
  /* ---- materials: B holds textured and metal parts, P painted parts, K clear plastic ---- */
  const plating = paintHull(seed), hull = std(M.cab, 0.55, 0.3, { ...plating, normalScale: new THREE.Vector2(0.9, 0.9) }); hull.userData.box = 0.125; const livery = std('#ffffff', 0.5, 0.08, { map: paintLivery(seed) }); livery.userData.box = 0.075;
  const steel = std('#dfe6ea', 0.17, 1), sheet = tex(paintPlastics(id, T)), plastic = std('#ffffff', 0.26, 0, { map: sheet, emissive: '#ffffff', emissiveMap: sheet, emissiveIntensity: T.light.plastic });
  const paint = paintMat(), B = new Batch(), P = new Paint(paint), K = new Paint(paintMat({ transparent: true, opacity: 0.17, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })), black = '#0b0d14';

  /* ---- playfield. The light map holds the bulbs under the plastics, so the print looks lit from inside ---- */
  const inserts = tex(paintInserts(T, lamps)), art = { map: tex(paintField(id, T, seed, L, lamps)), lightMap: tex(paintGlow(id, T, L)), lightMapIntensity: T.light.gi };
  out.field = LITE ? std('#ffffff', 0.3, 0, { ...art, envMapIntensity: 0.6 }) : new THREE.MeshPhysicalMaterial({ ...art, roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.8 });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(11, 22).rotateX(-Math.PI / 2), out.field); pf.position.copy(V(0.5, 0)); pf.receiveShadow = true; G.add(pf);

  /* ---- cabinet: printed frame, side rails, lockdown bar ---- */
  const deck = poly(OUTLINE), hole = new THREE.Path(); hole.moveTo(-5, -11.5); hole.lineTo(-5, 5.5); hole.absarc(0.5, 5.5, 5.5, Math.PI, 0, true); hole.lineTo(6, -11.5); hole.closePath(); deck.holes.push(hole); B.add(hull, slab(deck, -0.35, 0.95, 0.04));
  { const g = face(deck, 0.652), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - FRAME.x0) / (FRAME.x1 - FRAME.x0), (-p.getZ(i) - FRAME.y0) / (FRAME.y1 - FRAME.y0)); const map = tex(paintFrame(id, T, seed)), m = new THREE.Mesh(g, std('#ffffff', 0.3, 0.05, { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: T.light.plastic * 0.7 })); m.receiveShadow = true; G.add(m); }
  for (const side of [OUTLINE.slice(0, 4), OUTLINE.slice(6)]) side.forEach(([x, y], i) => { const [x1, y1] = side[i + 1] || [], a = Math.atan2(y1 - y, x1 - x), l = Math.hypot(x1 - x, y1 - y), k = x > 0.5 ? 0.17 : -0.17; P.cyl(M.rail, x - k, y, 0.55, 0.2, 0.2, 0.62); if (x1 === undefined) return; const mx = (x + x1) / 2 - k, my = (y + y1) / 2; P.box(M.rail, mx, my, 0.55, l, 0.4, 0.6, a); B.box(steel, mx, my, 1.15, l, 0.3, 0.05, a); P.box(M.trim, mx - k * 1.25, my, 0.66, l, 0.06, 0.07, a, 1.5); });
  B.box(steel, 0.5, -12.1, 0.42, 14.9, 0.75, 0.62); P.box(M.trim, 0.5, -11.68, 0.7, 13.6, 0.07, 0.08, 0, 1.3);
  const edge = [[-5.02, -11.5, 0]]; for (let i = 0; i <= 60; i++) { const a = Math.PI * (1 - i / 60); edge.push([0.5 + Math.cos(a) * 5.52, 5.5 + Math.sin(a) * 5.52, 0]); } edge.push([6.02, -11.5, 0]); B.add(steel, sweep(edge, 0, edge.length - 1, circleProf(0, 0.6, 0.055, 6), true));
  // The carrier underneath: hull, wings and engines.
  const grow = (kx, ky) => poly(OUTLINE.map(([x, y]) => [0.5 + (x - 0.5) * kx, (y - 2) * ky + 2])); B.add(hull, slab(grow(1.13, 1.04), -2.5, 1.9, 0.1)); P.add(black, slab(grow(1.02, 0.98), -3.9, 1.5, 0.05)); P.add(M.trim, slab(grow(1.145, 1.05), -1.25, 0.28), null, 0.4);
  for (const s of [-1, 1]) {
    const w = pts => poly(pts.map(([x, y]) => [0.5 + s * x, y])), e = 0.5 + s * 11.6; B.add(livery, slab(w([[7.4, 5.5], [17.5, -4.5], [19, -11.5], [17.2, -12.6], [7.4, -11]]), -2.25, 0.55, 0.08));
    B.add(hull, slab(w([[17, -3.6], [18, -2.4], [19.2, -6], [20, -14], [18.4, -14.5], [17.2, -12]]), -2.7, 1.5, 0.1)); P.add(M.rail, new THREE.CylinderGeometry(1, 1.25, 5.4, 28), at(e, -9.6, -1.4, 0, Math.PI / 2)); P.add(M.trim, new THREE.CylinderGeometry(1.28, 1.28, 0.7, 28), at(e, -8.6, -1.4, 0, Math.PI / 2)); B.add(steel, new THREE.TorusGeometry(1.05, 0.13, 10, 32), at(e, -6.9, -1.4));
  }

  /* ---- backbox: a lit backglass, tipped back to face the player ---- */
  { const w = 10.4, h = w * GLASS_H, lean = at(0.5, 12.85, 1.7, 0, -0.74), put = (g, x, y, z) => g.translate(x, y, z).applyMatrix4(lean); P.add(black, put(new THREE.BoxGeometry(w + 0.5, h + 0.45, 0.7), 0, 0, -0.38)); for (const s of [-1, 1]) { P.add(M.trim, put(new THREE.BoxGeometry(w + 0.2, 0.11, 0.1), 0, (h / 2 + 0.05) * s, 0.02), null, 1.4); P.add(M.trim, put(new THREE.BoxGeometry(0.11, h + 0.2, 0.1), (w / 2 + 0.05) * s, 0, 0.02), null, 1.4); P.add(M.post, put(new THREE.SphereGeometry(0.34, 18, 12), 4.4 * s, h / 2 + 0.42, -0.3), null, 1.8); P.add(black, put(new THREE.CylinderGeometry(0.4, 0.44, 0.2, 18), 4.4 * s, h / 2 + 0.28, -0.3)); }
    out.glass = new THREE.MeshBasicMaterial({ map: tex(paintGlass(id, T, seed)) }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), out.glass); m.applyMatrix4(lean); G.add(m); P.box(black, 0.5, 13.9, 0.64, 7.6, 1.6, 0.9); }

  /* ---- walls, from the same data as the colliders ---- */
  for (const w of L.walls) { for (let i = 0; i < w.pts.length - 1; i++) { const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1], l = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), x = (ax + bx) / 2, y = (ay + by) / 2; if (w.mat === 'hull') { P.box(M.wall, x, y, 0, l, w.r * 2, w.h, a); P.box(M.trim, x, y, w.h, l, w.r * 1.3, 0.04, a, 1.2); } else if (w.mat === 'lane') P.box(M.laneCap, x, y, 0, l, w.r * 2, w.h, a, 0.7); else { B.box(steel, x, y, 0, l, w.r * 2, w.h, a); P.box(w.mat === 'ramp' ? pick(M.edge, x < 0 ? 0 : 1) : M.trim, x, y, w.h, l, w.r * 1.1, 0.04, a, 1.4); } }
    for (const [x, y] of w.pts) if (w.mat === 'hull') P.cyl(M.wall, x, y, 0, w.r, w.r, w.h, 12); else if (w.mat === 'lane') { P.cyl(M.laneCap, x, y, 0, w.r, w.r, w.h, 12, 0.7); P.cyl('#ffffff', x, y, w.h, w.r * 1.2, w.r * 0.8, 0.07, 12); } else B.cyl(steel, x, y, 0, w.r, w.r, w.h, 12); }
  for (const a of L.arcs) if (a.visible) { const S = []; for (let i = 0; i <= 28; i++) { const t = lerp(a.a1, a.a0, i / 28); S.push([a.x + Math.cos(t) * a.R, a.y + Math.sin(t) * a.R, 0]); } B.add(steel, sweep(S, 0, 28, [[a.r, 0], [a.r, 0.5], [-a.r, 0.5], [-a.r, 0]])); }
  for (const s of L.gates) { const a = Math.atan2(s.dy, s.dx), l = Math.sqrt(s.l2); P.box(M.trim, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0.14, l * 0.86, 0.03, 0.26, a, 0.6); B.box(steel, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0.52, l, 0.04, 0.04, a); }

  /* ---- lit posts and the bulbs that peek out from under the plastics ---- */
  const post = (x, y, h = 0.72, c = M.post) => { P.cyl(c, x, y, 0, 0.12, 0.1, h, 12, 1.1); P.cyl('#ffffff', x, y, h, 0.09, 0.05, 0.08, 10); }, bulb = (x, y, i = 0, h = 0.3) => P.ball(pick(T.bulbs, i), x, y, h, 0.1, 3.4, 1.2);
  for (const s of [-1, 1]) { const i = s < 0 ? 0 : 1; post(1.5 * s, 2.4, 0.8, pick(M.edge, i)); post(3.08 * s, 2.2, 0.8, pick(M.edge, i)); post(3.8 * s, 2.6, 0.8); bulb(4.78 * s, 1.0, i, 0.72); bulb(4.95 * s, -2.05, i + 1, 0.72); bulb(2.95 * s, 4.3, i + 1); bulb(2.45 * s, 3.9, i); bulb(4.9 * s, -9.6, i); bulb(3.95 * s, -9.95, i + 1, 0.72); }

  /* ---- slingshots and turrets ---- */
  out.turrets = [];
  for (const s of L.slings) {
    const [t, o, q] = s.pts; for (const [x, y] of s.pts) { P.cyl(M.rubber, x, y, 0.1, 0.15, 0.15, 0.3); P.cyl(M.post, x, y, 0, 0.1, 0.1, 0.5, 12, 1); } for (const [a, b] of [[t, o], [o, q], [q, t]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); P.box(M.rubber, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.18, l, 0.2, 0.14, Math.atan2(b[1] - a[1], b[0] - a[0])); }
    const cx = (t[0] + o[0] + q[0]) / 3, cy = (t[1] + o[1] + q[1]) / 3, tri = k => poly(s.pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])), [sx, sy, sw] = CELL[s.side < 0 ? 'slingL' : 'slingR'];
    K.add('#ffffff', slab(tri(1.24), 0.5, 0.06)); P.add(black, slab(tri(1.12), 0.52, 0.03)); B.add(plastic, onSheet(face(tri(1.14), 0.575), (x, y) => { const d = (Math.abs(x) - 1.85) * 180; return [s.side < 0 ? sx + sw - d : sx + d, sy + (-y - 4.4) * 170]; })); bulb(cx, cy, s.side < 0 ? 0 : 1, 0.28); bulb(cx + 0.18 * s.side, cy + 0.6, s.side < 0 ? 1 : 0, 0.28);
    const tx = 2.78 * s.side, ty = -5.7; P.cyl(black, tx, ty, 0.57, 0.36, 0.32, 0.14, 24); P.cyl(M.trim, tx, ty, 0.71, 0.33, 0.33, 0.04, 24, 1); const head = new THREE.Group(), H = new Paint(paint); head.position.copy(V(tx, ty, 0.95)); TURRET[id](H, s.side); head.add(H.mesh()); G.add(head); out.turrets.push(head);
  }

  /* ---- ramps and wireforms ---- */
  const [cc, cg] = mk(128, 256); cg.fillStyle = M.chevron; for (let k = 0; k < 2; k++) { const y = 20 + k * 128; cg.beginPath(); cg.moveTo(16, y + 56); cg.lineTo(64, y); cg.lineTo(112, y + 56); cg.lineTo(112, y + 84); cg.lineTo(64, y + 28); cg.lineTo(16, y + 84); cg.fill(); } const chev = tex(cc, { repeat: 1 }); out.chevron = new THREE.MeshBasicMaterial({ map: chev, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  L.rails.forEach((r, n) => {
    const S = r.S, k = r.split, w = i => lerp(0.76, 0.5, clamp(i / 46, 0, 1)), tint = pick(M.ramp, r.side < 0 ? 0 : 1), rim = pick(M.edge, r.side < 0 ? 0 : 1); K.add(tint, sweep(S, 0, k, [[0, 0, -1], [0, 0, 1]], false, w)); for (const s of [-1, 1]) { K.add(tint, sweep(S, 0, k, [[0, 0, s], [0, 0.5, s]], false, w)); P.add(rim, sweep(S, 0, k, circleProf(0, 0.5, 0.05).map(([u, v]) => [u, v, s]), true, w), null, 1.5); }
    const cm = new THREE.Mesh(sweep(S, 3, k - 4, [[0, 0.012, -0.62], [0, 0.012, 0.62]], false, w), out.chevron); G.add(cm);
    for (const [u, v] of [[-0.2, 0.08], [0.2, 0.08], [-0.34, 0.34], [0.34, 0.34]]) B.add(steel, sweep(S, k - 1, r.N, circleProf(u, v, 0.034, 6), true));
    for (let i = k + 2; i < r.N; i += 13) { const a = S[i - 1], b = S[Math.min(i + 1, r.N)]; B.add(steel, new THREE.TorusGeometry(0.35, 0.028, 6, 14, Math.PI), at(S[i][0], S[i][1], S[i][2] + 0.34, Math.atan2(b[0] - a[0], -(b[1] - a[1])), 0, Math.PI)); if (Math.abs(S[i][0]) > 4.42 && i % 2) B.box(steel, 4.9 * r.side, S[i][1], S[i][2] + 0.1, 0.3, 0.07, 0.05); }
    P.box(rim, r.mouth.x, r.mouth.y - 0.02, 0, 1.46, 0.1, 0.03, r.side * -0.2, 1.5);
  });

  /* ---- bumpers: printed cap, lit body, star skirt ---- */
  const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40), capGeo = lathe([[0.56, 0.7], [0.69, 0.74], [0.72, 0.81], [0.63, 0.92], [0.42, 1.01], [0.2, 1.05], [0.0001, 1.06]]);
  out.bBody = instanced(new THREE.CylinderGeometry(0.42, 0.5, 0.66, 28, 1, true).translate(0, 0.38, 0), new THREE.MeshBasicMaterial(), 3); G.add(out.bBody);
  out.caps = L.bumpers.map((b, i) => { const [x, y, s] = CELL['cap' + i], m = new THREE.Mesh(onSheet(capGeo.clone(), (px, py) => [x + s / 2 + px / 0.72 * s * 0.485, y + s / 2 - py / 0.72 * s * 0.485]), plastic); m.position.copy(V(b.x, b.y)); m.castShadow = true; G.add(m); poseI(out.bBody, i, b.x, b.y, 0); out.bBody.setColorAt(i, tmpC.set('#fff')); P.add(M.skirt[0], slab(starShape(12, 0.92, 0.7), 0.1, 0.05), at(b.x, b.y, 0)); P.add(M.skirt[1], new THREE.TorusGeometry(0.62, 0.05, 8, 36).rotateX(Math.PI / 2), at(b.x, b.y, 0.2), 1.6); return m; });

  /* ---- targets, spinners, flippers, plunger ---- */
  const dg = cellBox(0.72, 0.66, 0.11, 'drop'); out.drops = L.drops.map(d => { const m = new THREE.Mesh(dg, plastic); m.position.copy(V(d.cx, d.cy, 0.33)); m.rotation.y = Math.atan2(d.nx, -d.ny); m.castShadow = true; G.add(m); return m; }); L.arms.forEach(d => B.add(plastic, cellBox(0.66, 0.62, 0.1, 'arm'), at(d.cx, d.cy, 0.33, Math.atan2(d.nx, -d.ny))));
  const sg = cellBox(0.98, 0.44, 0.04, 'spin'); out.spin = [-1, 1].map(s => { const m = new THREE.Mesh(sg, plastic); m.position.copy(V(4.44 * s, 3.4, 0.46)); m.castShadow = true; G.add(m); B.box(steel, 4.44 * s, 3.4, 0.45, 1.12, 0.03, 0.03); return { m, v: 0 }; });
  const F = CONFIG.flipper, fp = new Paint(paint), [f0, f1, f2] = M.flipper; fp.add(f1, slab(flipperShape(F.rBase, F.rTip, F.length), 0.14, 0.24), null, id === 'launch' ? 1.1 : 0); fp.add(f0, slab(flipperShape(F.rBase - 0.05, F.rTip - 0.05, F.length), 0.06, 0.42, 0.02)); fp.add(f1, slab(flipperShape(0.13, 0.05, F.length * 0.9), 0.5, 0.015)); fp.cyl(f2, 0, 0, 0.48, 0.17, 0.13, 0.12, 20, 0.5);
  const proto = fp.mesh(); out.flippers = game.flippers.map(f => { const m = proto.clone(); m.position.copy(V(f.x, f.y)); G.add(m); return m; });
  out.plunger = new THREE.Group(); { const pb = new Batch(), k = new Paint(paint); pb.add(steel, new THREE.CylinderGeometry(0.07, 0.07, 2.4, 10).rotateX(Math.PI / 2).translate(0, 0.27, 1.25)); for (let i = 0; i < 6; i++) pb.add(steel, new THREE.TorusGeometry(0.15, 0.022, 6, 16).translate(0, 0.27, 0.3 + i * 0.16)); pb.flush(out.plunger); k.add(M.trim, new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16).rotateX(Math.PI / 2).translate(0, 0.27, 0.08), null, 0.8); out.plunger.add(k.mesh()); } G.add(out.plunger);
  const apron = poly([[-5, -11.55], [-5, -9.75], [-3.7, -9.75], [-1.15, -10.95], [1.15, -10.95], [3.7, -9.75], [5, -9.75], [5, -11.55]]); P.add(black, slab(apron, 0.42, 0.14, 0.02)); B.add(plastic, onSheet(face(apron, 0.59), (x, y) => [(x + 5) * 102.4, (-y - 9.7) * 192 / 1.88]));

  /* ---- black hole and exit portal ---- */
  const wmat = ([a, b]) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lit: { value: 0 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }, vertexShader: 'varying vec2 p;void main(){p=position.xy/1.15;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: WELL_FRAG });
  out.well = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), wmat(M.well)); out.well.rotation.x = -Math.PI / 2; out.well.position.copy(V(L.well.x, L.well.y, 0.02)); out.well.renderOrder = 2; G.add(out.well);
  { const r = L.rails[1], i = Math.round(r.N * 0.44), p = r.S[i], q = r.S[i + 1]; out.portal = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), wmat(M.portal)); out.portal.position.copy(V(p[0], p[1], p[2] + 0.3)); out.portal.rotation.set(-0.35, Math.atan2(q[0] - p[0], -(q[1] - p[1])), 0, 'YXZ'); out.portal.renderOrder = 3; G.add(out.portal); }

  /* ---- inserts: one mesh for every lamp, one more for the light that spills out ---- */
  { const n = lamps.length, col = new THREE.BufferAttribute(new Float32Array(n * 12), 3), quads = (kx, h, uvOf) => { const p = [], uv = [], ix = []; lamps.forEach((l, i) => { const c = Math.cos(l.rot), s = Math.sin(l.rot), pill = l.k === 'pill', w = kx ? l.w * (pill ? 0.72 : kx) : l.pw / 2, t = kx ? l.h * (pill ? 0.95 : kx) : l.ph / 2, [u0, v0, u1, v1] = uvOf(l); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(l.x + a * w * c - b * t * s, h, -(l.y + a * w * s + b * t * c)); uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); } ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', col); g.setIndex(ix); return g; };
    const a = new THREE.Mesh(quads(0, 0.013, l => l.uv), new THREE.MeshBasicMaterial({ map: inserts, vertexColors: true, transparent: true, depthWrite: false })), b = new THREE.Mesh(quads(1.25, 0.02, () => [-1, -1, 1, 1]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, vertexShader: 'varying vec2 q;varying vec3 c;void main(){q=uv;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;varying vec3 c;void main(){float d=length(q);float a=pow(max(0.,1.-d),2.)*smoothstep(.12,.46,d);gl_FragColor=vec4(max(c-.3,0.)*a*.9,1.);}' })); b.renderOrder = 1; G.add(a, b);
    out.lampColor = col; out.lamps = {}; lamps.forEach((l, i) => { out.lamps[l.id] = { i, c: new THREE.Color(l.col), v: 0, t: 0, x: l.x, y: l.y }; }); }
  const run = []; for (let y = -11; y < 5.4; y += 0.82) run.push([-5.36, y]); for (let a = Math.PI; a > 0; a -= 0.145) run.push([0.5 + Math.cos(a) * 5.86, 5.5 + Math.sin(a) * 5.86]); for (let y = 5.2; y > -11.2; y -= 0.82) run.push([6.36, y]); out.runway = instanced(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial(), run.length); run.forEach(([x, y], i) => { poseI(out.runway, i, x, y, 0.7); out.runway.setColorAt(i, tmpC.set('#000')); }); out.runway.userData.n = run.length; G.add(out.runway);

  /* ---- toys in the corners beside the arch ---- */
  out.toys = buildToys(id, paint); out.toys.forEach((m, i) => { const s = i ? 1 : -1, x = 0.5 + 4.42 * s; m.position.copy(V(x, 10.15, 1.75)); m.rotation.set(-0.8, -0.22 * s, 0); m.scale.setScalar(M.toy[i]); G.add(m); P.cyl(black, x, 10.25, 0.64, 1.25, 1.15, 0.14, 36); P.cyl(M.trim, x, 10.25, 0.78, 1.1, 1.1, 0.03, 36, 0.9); });

  /* ---- hostiles ---- */
  const arng = makeRng(seed ^ 0xa11e), amat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }); amat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*.95;'); };
  out.sprites = {}; out.aliens = {}; for (const t of TYPE_LIST) { const fr = makeInvader(arng, t === 'tank'); out.sprites[t] = fr; out.aliens[t] = fr.map(g => { const m = instanced(voxelGeo(g, HOSTILE[t]), amat, 26, true); m.receiveShadow = false; m.count = 0; m.setColorAt(0, tmpC.set('#fff')); G.add(m); return m; }); }
  out.boss = buildBoss(seed); G.add(out.boss.group); out.wing = buildWingmen(paint); G.add(out.wing.group);
  B.flush(G); G.add(P.mesh()); const kg = K.mesh(false); kg.renderOrder = 1; G.add(kg);
  out.dispose = () => G.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) { for (const k of ['map', 'lightMap', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]) m[k].dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); return out;
}

/** Mothership: lathed saucer with seeded ribs, a lit reactor and a hex shield. */
function buildBoss(seed) {
  const rng = makeRng(seed ^ 0xb055), Q = look.T.boss, foe = HOSTILE.base, group = new THREE.Group(), body = new THREE.Group(), B = new Batch(), shell = std(Q.shell, 0.35, 0.4), rib = std(Q.rib, 0.5, 0.6), glow = basic(foe, 2.6), pale = std(Q.pale, 0.4, 0.2); const k = rng.range(0.85, 1.15);
  B.add(shell, new THREE.LatheGeometry([[0.0001, -0.3], [0.5, -0.28], [1.05, -0.06], [1.28, 0.05], [1.22, 0.14], [0.86, 0.3 * k], [0.62, 0.36 * k], [0.6, 0.42 * k]].map(p => new THREE.Vector2(...p)), 48)); B.add(pale, new THREE.TorusGeometry(1.24, 0.05, 8, 48).rotateX(Math.PI / 2).translate(0, 0.08, 0)); const n = rng.int(7, 11);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; B.add(rib, new THREE.BoxGeometry(0.16, 0.16, 0.7).translate(0, 0.24, 0.86), new THREE.Matrix4().makeRotationY(a)); B.add(glow, new THREE.SphereGeometry(0.075, 10, 8).translate(0, 0.16, 1.17), new THREE.Matrix4().makeRotationY(a + Math.PI / n)); B.add(rib, new THREE.ConeGeometry(0.1, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0.02, 1.45), new THREE.Matrix4().makeRotationY(a)); }
  B.flush(body); group.add(body); const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 14, 0, 6.29, 0, 1.6), basic(foe, 2)); core.position.y = 0.36 * k; group.add(core);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.62, 48, 24, 0, 6.29, 0, 1.57), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hit: { value: 0 }, on: { value: 1 }, c: { value: new THREE.Color(foe) } }, vertexShader: 'varying vec3 n,v,p;void main(){p=position;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: `uniform float t,hit,on;uniform vec3 c;varying vec3 n,v,p;float hex(vec2 q){q.x*=1.1547;q.y+=mod(floor(q.x),2.)*.5;q=abs(fract(q)-.5);return abs(max(q.x*1.5+q.y,q.y*2.)-1.);}
    void main(){float f=pow(1.-abs(dot(n,v)),2.2);float h=smoothstep(.12,.02,hex(p.xz*3.4));gl_FragColor=vec4((c*.8+.2)*(f*1.5+h*(.22+hit*1.6)+hit*.35+.05+.06*sin(t*3.+p.y*9.))*on,1.);}` })); group.add(shield);
  const bar = new THREE.Mesh(new THREE.RingGeometry(1.72, 1.86, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { hp: { value: 1 }, sh: { value: 1 }, c: { value: new THREE.Color(foe) } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float hp,sh;uniform vec3 c;varying vec2 p;void main(){float a=atan(p.x,-p.y)/6.2831853+.5;float on=step(a,hp);gl_FragColor=vec4(mix(vec3(.05,.03,.08),mix(c*2.4,vec3(1.8,2.,2.2),sh),on),.9);}' })); bar.rotation.x = -Math.PI / 2; bar.position.y = -0.46; group.add(bar); group.visible = false; return { group, body, core, shield, bar };
}
/** Two escort fighters off the wings, visible when the screen is wide enough. */
function buildWingmen(paint) {
  const { T } = look, C = T.c, group = new THREE.Group(), list = [], P = new Paint(paint); P.add(C.pale, new THREE.LatheGeometry([[0.0001, -2.4], [0.16, -1.9], [0.34, -0.9], [0.42, 0.2], [0.36, 1.2], [0.24, 1.5]].map(q => new THREE.Vector2(...q)), 20).rotateX(Math.PI / 2)); P.add(C.a, new THREE.CylinderGeometry(0.435, 0.435, 0.3, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1)); P.add(C.b, new THREE.SphereGeometry(0.26, 14, 8).scale(1, 0.8, 2).translate(0, 0.24, -0.75));
  for (const s of [-1, 1]) { P.add(C.pale, slab(poly([[0.3 * s, 0.2], [2.1 * s, -1.1], [2.1 * s, -1.6], [0.3 * s, -1.2]]), -0.05, 0.1)); P.add(C.b, slab(poly([[1.2 * s, -0.46], [1.55 * s, -0.7], [1.55 * s, -1.47], [1.2 * s, -1.4]]), 0.055, 0.01)); P.add(C.a, new THREE.CylinderGeometry(0.09, 0.13, 1.7, 10).rotateX(-Math.PI / 2).translate(2.1 * s, 0, 0.7)); P.add(C.a, new THREE.BoxGeometry(0.06, 0.7, 0.7).rotateX(-0.4).translate(0.26 * s, 0.42, 1.1)); }
  const p = P.mesh(), gm = basic('#ffb35a', 2.6, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); for (const s of [-1, 1]) { const g = new THREE.Group(), e = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.7, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.3), gm); g.add(p.clone(), e); g.scale.setScalar(0.92); group.add(g); list.push({ g, e, s }); } return { group, list };
}

/** Per-frame view update. Positions blend between the last two physics ticks so motion stays smooth at any refresh rate. */
export function syncTable(o, g, a, dt, t, show) {
  const { T } = look, M = T.mat; g.flippers.forEach((f, i) => { const q = lerp(f.prev, f.ang, a); o.flippers[i].rotation.y = f.side < 0 ? q : Math.PI - q; });
  o.turrets.forEach((h, i) => { h.rotation.y = -g.turret[g.layout.slings[i].side < 0 ? 0 : 1]; h.userData.k = Math.max(0, (h.userData.k || 0) - dt * 9); h.children.forEach(c => c.position.z = h.userData.k * 0.1); });
  o.drops.forEach((m, i) => { const w = g.drops[i] ? -0.36 : 0.33; m.position.y += (w - m.position.y) * Math.min(1, dt * 16); });
  o.spin.forEach(s => { s.v *= Math.exp(-dt * 1.5); s.m.rotation.x += s.v * dt; }); o.plunger.position.copy(V(5.58, -9.86 - g.charge * 0.95));
  const W = o.well.material.uniforms; W.t.value = t; W.lit.value += ((g.lit ? 1 : 0.12) - W.lit.value) * Math.min(1, dt * 3); const P = o.portal.material.uniforms; P.t.value = -t; o.pk = Math.max(0.1, (o.pk || 0) - dt * 0.9); P.lit.value = o.pk; o.chevron.map.offset.y = -t * 0.45; o.chevron.color.setScalar(0.5 + 0.35 * Math.sin(t * 5) ** 2 + (g.multiball ? 0.8 : 0));
  o.bump = o.bump || [0, 0, 0]; const big = Math.max(...o.bump); o.toys.forEach((m, i) => { const s = i ? 1 : -1, d = m.userData; d.k = Math.max(d.k - dt * 1.6, big > 0.9 ? 1 : 0, show > 1 ? 0.8 : 0); m.position.y = 1.75 + Math.sin(t * 1.7 + i * 2) * 0.05 + Math.abs(Math.sin(t * 13)) * d.k * 0.3; m.rotation.z = Math.sin(t * 1.1 + i) * 0.06 + Math.sin(t * 17) * d.k * 0.14; if (M.spin === i) m.rotation.y = t * 0.35; else m.rotation.y = -0.22 * s + Math.sin(t * 0.7 + i) * 0.12; });
  // The table's own lighting dips on a tilt and strobes with the light shows.
  const gi = T.light.gi * (g.stun > 0 ? 0.25 : show > 0 ? 0.75 + 0.6 * Math.max(0, Math.sin(t * 22)) : g.multiball ? 1 + 0.25 * Math.sin(t * 9) : 1); o.field.lightMapIntensity += (gi - o.field.lightMapIntensity) * Math.min(1, dt * 18); o.glass.color.setScalar(1.05 + (show > 0 ? 0.35 * Math.max(0, Math.sin(t * 22)) : 0));
  g.layout.bumpers.forEach((b, i) => { const k = o.bump[i] = Math.max(0, o.bump[i] - dt * 5.5); const c = o.caps[i]; c.position.y = -k * 0.13; c.scale.set(1 + k * 0.06, 1, 1 + k * 0.06); o.bBody.setColorAt(i, tmpC.copy(hdr(pick(M.body, i), 0.9 + 0.25 * Math.sin(t * 2 + i * 2) + k * 4.4))); }); o.bBody.instanceColor.needsUpdate = true;
  // Hostiles.
  const fr = (t * 1.7 | 0) % 2; for (const ty in o.aliens) o.aliens[ty].forEach((m, k) => { m.count = 0; m.visible = k === fr; });
  for (const q of g.aliens) { const m = o.aliens[q.type][fr]; if (m.count >= 26 || q.t < 0) continue; const i = m.count++, s = 1 + q.flash * 0.16; poseI(m, i, q.x, q.y, q.h + 0.08, 0.58, 0, q.tilt, s); m.setColorAt(i, tmpC.setScalar(1 + q.flash * 3)); } for (const ty in o.aliens) { const m = o.aliens[ty][fr]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  const B = g.boss, b = o.boss; b.group.visible = !!B; if (B) { b.group.position.copy(V(B.x, B.y, B.h + 0.15)); b.body.rotation.y = t * 0.55; b.group.rotation.z = -B.vx * 0.05; b.core.scale.setScalar(1 + Math.sin(t * 6) * 0.03 + B.flash * 0.14); b.core.material.color.copy(hdr(HOSTILE.base, 1.5 + B.flash * 5)); const u = b.shield.material.uniforms; u.t.value = t; u.hit.value = Math.max(0, u.hit.value - dt * 3.5); u.on.value += ((B.shielded ? 1 : 0) - u.on.value) * Math.min(1, dt * 5); b.shield.visible = u.on.value > 0.02; const h = b.bar.material.uniforms; h.hp.value = B.shielded ? B.sh / CONFIG.boss.shield : B.hp / B.max; h.sh.value = B.shielded ? 1 : 0; }
  o.wing.list.forEach(({ g: w, e, s }, i) => { w.position.set(0.5 + s * 13.4 + Math.sin(t * 0.6 + i * 2) * 0.45, 0.6 + Math.sin(t * 0.9 + i) * 0.35, -3.4 + Math.sin(t * 0.43 + i * 3) * 1.1); w.rotation.set(0.05, 0, -Math.cos(t * 0.6 + i * 2) * 0.24); e.scale.z = 0.85 + Math.random() * 0.3; });
  // Lamps: game state sets the target level, a light show can override it for a moment.
  const on = (id, v) => { const l = o.lamps[id]; if (l) l.t = v; }, bl = 0.5 + 0.5 * Math.sin(t * 9), slow = 0.5 + 0.5 * Math.sin(t * 3.4), play = g.phase !== 'bonus';
  for (let i = 0; i < 3; i++) { on('lane' + i, g.lanes[i] ? 1 : g.skillOn && g.skill === i ? bl : 0); on('drop' + i, g.drops[i] ? 1 : 0.12 + slow * 0.25); on('arm' + i, g.arms[i] ? 1 : 0.12); on('warp' + i, i < g.warp ? 1 : 0); } for (let i = 2; i <= 6; i++) on('mult' + i, g.mult >= i ? 1 : 0); for (const s of ['L', 'R']) { const hot = g.multiball ? bl : g.lastRamp && g.time - g.lastRampT < 7 && (s === 'L') === (g.lastRamp > 0) ? bl : slow * 0.55; on('ramp' + s, hot); on('ramp2' + s, hot * 0.8); on('orbit' + s, slow * 0.35); } on('well', g.lit ? bl : 0.04); on('well2', g.lit ? 1 - bl : 0.04); on('save', play && g.save > 0 ? (g.save < 3 ? bl : 1) : g.extra > 0 ? slow : 0); on('kick', g.kickback ? 1 : 0); on('multi', g.multiball ? bl : g.lit ? slow : 0); on('jack', g.multiball ? 1 - bl : 0); on('extra', g.extra > 0 ? 1 : 0); on('skill', g.skillOn ? bl : 0); on('nova', g.warp > 1 ? bl : 0); on('boss', g.boss ? bl : 0); for (let i = 0; i < 5; i++) { const run = Math.max(0, Math.sin(t * 5 + i * 1.1)) ** 3; on('trL' + i, run); on('trR' + i, run); } for (let i = 0; i < 4; i++) { const w = (g.wave - 1) % CONFIG.rules.bossEvery; on('w' + i, i < w ? 1 : i === w ? bl : 0); }
  for (const id in o.lamps) { const l = o.lamps[id], sh = show > 0 ? Math.max(0, Math.sin(t * 16 - l.y * 0.9 + Math.abs(l.x))) : -1, want = sh >= 0 ? sh : l.t; l.v += (want - l.v) * Math.min(1, dt * 22); const k = 0.26 + l.v * 1.5, w = l.v * l.v * 0.1; for (let j = l.i * 4; j < l.i * 4 + 4; j++) o.lampColor.setXYZ(j, l.c.r * k + w, l.c.g * k + w, l.c.b * k + w); } o.lampColor.needsUpdate = true;
  const n = o.runway.userData.n, alarm = g.stun > 0 || g.shield < 25; for (let i = 0; i < n; i++) { const k = Math.pow(0.5 + 0.5 * Math.sin((i / n) * 37 - t * 5), 6); o.runway.setColorAt(i, tmpC.copy(hdr(alarm ? '#ff2b3c' : g.multiball ? '#ffffff' : pick(T.bulbs, i), 0.55 + (alarm ? bl : k) * 2.3))); } o.runway.instanceColor.needsUpdate = true;
}
