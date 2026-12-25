// Pitch, stands, crowd, roof, posts, hoardings and big screens. Everything static is generated in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, FONT } from './textures.js';

const IX = 45, IZ = 70, R0 = 20; // inner edge of the stands (half extents, corner radius)

/** Closed path round the pitch: points with outward normal and arc length on the mean ring. */
function ring(corner = 9) {
  const pts = []; let s = 0; const cx = IX - R0, cz = IZ - R0;
  const corners = [[cx, cz, 0], [-cx, cz, 1], [-cx, -cz, 2], [cx, -cz, 3]];
  for (const [x, z, k] of corners) for (let i = 0; i <= corner; i++) { const a = (k + i / corner) * Math.PI / 2; pts.push({ cx: x, cz: z, nx: Math.cos(a), nz: Math.sin(a) }); }
  pts.push({ ...pts[0] });
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.max(0, i - 1)], at = d => [p.cx + p.nx * (R0 + d) - q.cx - q.nx * (R0 + d), p.cz + p.nz * (R0 + d) - q.cz - q.nz * (R0 + d)]; s += Math.hypot(...at(14)); p.s = s; }
  return pts;
}
/** Sweep a profile [[outward distance, height], ...] round the ring. */
function sweep(path, prof, flip = false) {
  const pos = [], uv = [], idx = [], m = prof.length; let v = 0; const vs = prof.map((p, i) => i ? v += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0);
  for (const p of path) prof.forEach(([d, h], i) => { pos.push(p.cx + p.nx * (R0 + d), h, p.cz + p.nz * (R0 + d)); uv.push(p.s, vs[i]); });
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; flip ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const LOWER = { d: 0, h: 1.5, rows: 27, run: .82, rise: .44 }, UPPER = { d: 19, h: 17.2, rows: 24, run: .8, rise: .62 };

export function pitchMaterial(tex, normal, noise, hi) {
  const m = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, envMapIntensity: .8 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uG: { value: tex }, uGN: { value: normal }, uNz: { value: noise }, uTeam: m.userData.team = { value: new THREE.Color('#888') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nout vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
in vec3 vW; uniform sampler2D uG, uGN, uNz; uniform vec3 uTeam; float gPaint, gMow;
float band(float d, float w, float a) { return 1. - smoothstep(w - a, w + a, abs(d)); }
float within(float v, float a, float b, float e) { return smoothstep(a - e, a + e, v) * (1. - smoothstep(b - e, b + e, v)); }
float dash(float v, float on, float period, float a) { float f = abs(fract(v / period) - .5) * period; return 1. - smoothstep(on * .5 - a, on * .5 + a, f); }
float markings(vec2 p) {
  vec2 e = fwidth(p) * .75 + .004; float ax = abs(p.x), az = abs(p.y), W = .055, L = 0.;
  float inX = 1. - smoothstep(35. - e.x, 35. + e.x, ax), inZ = 1. - smoothstep(60. - e.y, 60. + e.y, az), inF = 1. - smoothstep(50. - e.y, 50. + e.y, az);
  float kx = W / max(W, e.x * .9), kz = W / max(W, e.y * .9);                       // far lines fade instead of shimmering
  float zl = max(max(band(az - 60., max(W, e.y), e.y), band(az - 50., max(W, e.y), e.y)), max(band(az - 28., max(W, e.y), e.y), band(az, max(W, e.y), e.y)));
  zl = max(zl, band(az - 10., max(W, e.y), e.y) * dash(ax, 3., 6., e.x));            // broken ten-metre lines
  zl = max(zl, band(az - 45., max(W, e.y), e.y) * max(within(ax, 9.5, 10.5, e.x), max(within(ax, 19.5, 20.5, e.x), max(within(ax, 29.5, 30.5, e.x), 0.))));
  L = zl * inX * mix(kz, 1., .55);
  L = max(L, band(ax - 35., max(W, e.x), e.x) * inZ * mix(kx, 1., .55));
  float five = band(ax - 30., max(W, e.x), e.x), fift = band(ax - 20., max(W, e.x), e.x);
  float t = max(max(within(az, 44.5, 45.5, e.y), within(az, 25.5, 30.5, e.y)), max(within(az, 7.5, 12.5, e.y), within(az, -1., 2.5, e.y)));
  L = max(L, max(five, fift) * t * inF * mix(kx, 1., .55));
  L = max(L, band(ax, max(W, e.x), e.x) * within(az, -1., .5, e.y));
  return L; }`)
      .replace('#include <map_fragment>', /* glsl */`
vec2 p = vW.xz; float dist = length(vViewPosition);
vec2 u1 = p * .52, u2 = mat2(.8, .6, -.6, .8) * p * .137;
vec4 g1 = texture(uG, u1), g2 = texture(uG, u2); vec4 nz = texture(uNz, p * .011), nz2 = texture(uNz, p * .06);
vec3 g = mix(g1.rgb, g2.rgb * 1.05, .38 + .3 * smoothstep(15., 60., dist)); float h = mix(g1.a, g2.a, .35);
vec3 V = normalize(cameraPosition - vW);
float inside = step(abs(p.x), 40.) * step(abs(p.y), 64.);
float st = p.y / 5. + 200.5, sw = fwidth(st), stripe = mix(-1., 1., smoothstep(-sw, sw, abs(fract(st * .5) * 2. - 1.) - .5)); gMow = stripe * inside;
g = pow(g, vec3(.94)) * vec3(1.0, 1.02, .84);
g *= 1. + gMow * (.11 + .13 * abs(V.z) * (1. - V.y));                           // rolled grass leans away or towards you
g *= .80 + .40 * nz.g; g *= .90 + .22 * texture(uNz, p * .0031 + .4).g; g = mix(g, g * vec3(1.16, 1.02, .8), smoothstep(.45, .75, nz2.g) * .4);
float wear = smoothstep(.56, .74, nz2.g) * (1. - smoothstep(8., 26., abs(p.x))) * (1. - smoothstep(22., 50., abs(p.y))); g = mix(g, vec3(.17, .13, .06) * (.6 + h), wear * .34);
g *= .50 + .96 * h;
gPaint = markings(p) * smoothstep(.08, .34, h + .16) * (.86 + .14 * nz2.g);
g = mix(g, vec3(.83, .85, .82) * (.72 + .4 * h), gPaint);
if (inside < .5) g = vec3(.035, .038, .045) * (.8 + .4 * nz2.g);
diffuseColor.rgb = g;`)
      .replace('#include <normal_fragment_maps>', hi ? /* glsl */`
{ vec3 tn = texture(uGN, u1).xyz * 2. - 1.; float f = (1. - smoothstep(6., 34., dist)) * .85; vec3 wn = normalize(vec3(tn.x * f, 1., -tn.y * f + gMow * .10)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }` : '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = inside < .5 ? .7 : mix(.88, .75, gPaint);');
  };
  return m;
}

const CROWD_VERT = /* glsl */`
in float aRow; out vec2 vU; out float vRow; out vec3 vW; out vec3 vN;
void main() { vU = uv; vRow = aRow; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const CROWD_FRAG = /* glsl */`
precision highp float; uniform sampler2D uA; uniform float uT, uEx, uDim, uFlash; uniform vec3 uC[6], uAmb, uSun, uSunDir;
in vec2 vU; in float vRow; in vec3 vW; in vec3 vN;
const float PITCH = .60; const int CALM[8] = int[8](0, 3, 4, 5, 10, 11, 12, 15); const int UPP[8] = int[8](1, 2, 6, 7, 8, 9, 13, 14);
vec4 h4(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
#include <common>
void main() {
  float x = vU.x / PITCH, id0 = floor(x - .5); vec2 dx = dFdx(vec2(vU.x / 1.1 / 8., vU.y / 1.4 / 2.)), dy = dFdy(vec2(vU.x / 1.1 / 8., vU.y / 1.4 / 2.)); float px = max(length(dx) , length(dy)) * 1024.;
  vec4 acc = vec4(0.);
  for (int k = 0; k < 2; k++) { float id = id0 + float(k); vec4 h = h4(vec2(id, vRow * 7.)), g = h4(vec2(id + 91., vRow * 3. + 5.)); if (h.x < .045) continue;
    float up = step(g.w, uEx); int v = up > .5 ? UPP[int(h.y * 7.99)] : CALM[int(h.y * 7.99)];
    float bob = up * abs(sin(uT * (5.5 + h.z * 2.5) + h.w * 6.28)) * .16 + (h.z - .5) * .12;
    vec2 q = vec2((vU.x - (id + .5 + (h.w - .5) * .3) * PITCH) / 1.1 + .5, (vU.y - bob) / 1.4); if (g.x > .5) q.x = 1. - q.x; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > .94) continue;
    vec2 cell = vec2(float(v % 8), 1. - float(v / 8)); vec4 t = textureGrad(uA, (cell + q) / vec2(8., 2.), dx, dy); if (t.a > 0.01) t.rgb /= mix(1., t.a, .0);
    float mx = max(t.r, max(t.g, t.b)), mn = min(t.r, min(t.g, t.b)), shirt = (1. - smoothstep(.10, .24, (mx - mn) / (mx + .02))) * smoothstep(.12, .3, mx);
    vec3 c = g.y < .36 ? uC[int(g.z * 1.6)] : g.y < .46 ? uC[2 + int(g.z * 1.99)] : g.z < .62 ? uC[4] * (.5 + 1.6 * h.y) : g.z < .72 ? uC[5] * .7 : mix(vec3(.16), vec3(h.y, h.z, h.w), .35) * (.25 + .5 * h.z); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .72) * (.62 + .5 * h.w); t.rgb = mix(t.rgb * .82, t.rgb * c * 1.25, shirt);
    acc.rgb = mix(acc.rgb, t.rgb, t.a); acc.a = max(acc.a, t.a);
    if (uFlash > 0. && h4(vec2(id, vRow + floor(uT * 9.))).x > 1. - uFlash) acc.rgb += vec3(9.) * smoothstep(.1, .0, length(q - vec2(.5, .55))); }
  if (acc.a < .42 && (px < 5. || vU.y > .5)) discard;
  vec3 seat = uC[0] * .05 + .010; vec3 col = mix(seat, acc.rgb, smoothstep(.2, .6, acc.a));
  float shade = mix(.22, 1., smoothstep(.05, .8, vU.y)) * mix(1., .58, smoothstep(9., 34., vW.y)); float sun = saturate(dot(normalize(vN + vec3(0., .9, 0.)), uSunDir));
  gl_FragColor = vec4(col * shade * (uAmb + uSun * sun) * uDim, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function crowdGeometry(path) {
  const pos = [], uv = [], nor = [], row = [], idx = []; let r = 0;
  for (const T of [LOWER, UPPER]) for (let i = 0; i < T.rows; i++, r++) { const d = T.d + i * T.run + .5, h = T.h + i * T.rise, b = pos.length / 3;
    path.forEach((p, k) => { for (const y of [0, 1.42]) { pos.push(p.cx + p.nx * (R0 + d), h + y + .34, p.cz + p.nz * (R0 + d)); uv.push(p.s + r * 3.7, y); nor.push(-p.nx, 0, -p.nz); row.push(r); } if (k) { const a = b + k * 2; idx.push(a - 2, a, a - 1, a, a + 1, a - 1); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 1)); g.setIndex(idx); return g;
}

export class Stadium {
  constructor({ grass, grassN, crowd, noise, hi }) {
    const g = this.group = new THREE.Group(), path = ring(), std = (o) => new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, ...o });
    this.pitchMat = pitchMaterial(grass, grassN, noise, hi);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(2 * (IX + 40), 2 * (IZ + 40)).rotateX(-Math.PI / 2), this.pitchMat); pitch.receiveShadow = true; g.add(pitch); this.pitch = pitch;

    const tier = T => [[T.d - .1, T.h - 1], [T.d - .1, T.h + .1], [T.d + T.rows * T.run + 1.5, T.h + (T.rows + 1.5) * T.rise]];
    const conc = this.conc = std({ color: '#4b5058', side: THREE.DoubleSide }); g.add(new THREE.Mesh(mergeGeometries([sweep(path, [[-.1, 0], ...tier(LOWER)]), sweep(path, tier(UPPER)), sweep(path, [[UPPER.d - .2, UPPER.h - .9], [UPPER.d + 9, UPPER.h - 1.6], [UPPER.d + 9, 12]])]), conc));
    // hospitality glass between the tiers and a ribbon board above it
    const glass = canvas(512, 64), gx = glass.getContext('2d'); gx.fillStyle = '#0b0e13'; gx.fillRect(0, 0, 512, 64); for (let i = 0; i < 16; i++) { const lit = [.10, .34, .06, .16, .05, .27, .12, .07, .22, .05, .30, .09, .14, .05, .19, .08][i], gr = gx.createLinearGradient(0, 6, 0, 54); gr.addColorStop(0, `rgba(255,226,186,${lit * 1.5})`); gr.addColorStop(1, `rgba(214,176,132,${lit * .6})`); gx.fillStyle = gr; gx.fillRect(i * 32 + 1, 6, 30, 48); gx.fillStyle = 'rgba(120,150,180,.10)'; gx.fillRect(i * 32 + 1, 6, 30, 14); gx.fillStyle = 'rgba(6,8,11,.7)'; for (let k = 0; k < 3; k++) { const x = i * 32 + 5 + k * 8 + (i * 7) % 4, y = 29 + (i + k) % 3 * 2; gx.beginPath(); gx.arc(x + 2.5, y, 2.4, 0, 7); gx.fill(); gx.fillRect(x, y + 2, 5, 22); } }
    const gt = Object.assign(new THREE.CanvasTexture(glass), { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); gt.repeat.set(1 / 24, 1 / 3.1);
    this.glass = new THREE.MeshBasicMaterial({ map: gt, side: THREE.DoubleSide }); g.add(new THREE.Mesh(sweep(path, [[UPPER.d + 3.8, 12.6], [UPPER.d + 3.8, 15.7]]), this.glass));
    this.board = this.makeBoard(); const ribbon = this.ribbonMat = new THREE.MeshBasicMaterial({ map: this.board.ribbon, side: THREE.DoubleSide }); g.add(new THREE.Mesh(sweep(path, [[UPPER.d - .22, UPPER.h - .95], [UPPER.d - .22, UPPER.h + .15]]), ribbon));

    // crowd
    this.crowd = { uA: { value: crowd }, uT: { value: 0 }, uEx: { value: .1 }, uDim: { value: 1 }, uFlash: { value: 0 }, uC: { value: Array.from({ length: 6 }, () => new THREE.Color('#888')) }, uAmb: { value: new THREE.Color('#fff') }, uSun: { value: new THREE.Color('#000') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };
    g.add(new THREE.Mesh(crowdGeometry(path), new THREE.ShaderMaterial({ uniforms: this.crowd, vertexShader: CROWD_VERT, fragmentShader: CROWD_FRAG, side: THREE.DoubleSide })));

    // roof: translucent front bay, solid back, truss ribs and a light gantry
    const re = UPPER.d - 4, rb = UPPER.d + UPPER.rows * UPPER.run + 4, rh = UPPER.h + UPPER.rows * UPPER.rise + 8.5;
    this.roof = std({ color: '#c9d0d6', side: THREE.DoubleSide, roughness: .8, envMapIntensity: .55 }); g.add(new THREE.Mesh(sweep(path, [[re + 8, rh + 1.2], [rb, rh - 2.5], [rb, 0]], true), this.roof));
    this.clear = new THREE.MeshBasicMaterial({ color: '#dfe9f2', transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }); g.add(new THREE.Mesh(sweep(path, [[re, rh + 1.9], [re + 8, rh + 1.2]], true), this.clear));
    const ribs = [], dense = ring(9); let last = -99; const total = path.at(-1).s;
    for (let s = 0; s < total; s += 9.5) { let i = 1; while (dense[i].s < s) i++; const a = dense[i - 1], b = dense[i], u = (s - a.s) / (b.s - a.s || 1), nx = a.nx + (b.nx - a.nx) * u, nz = a.nz + (b.nz - a.nz) * u, l = Math.hypot(nx, nz), cx = a.cx + (b.cx - a.cx) * u, cz = a.cz + (b.cz - a.cz) * u, len = rb - re, m = re + len / 2;
      const rib = new THREE.BoxGeometry(len, .34, .22).rotateZ(-.13).translate(m, rh + .2, 0), rib2 = new THREE.BoxGeometry(len * .8, .16, .16).rotateZ(-.02).translate(m + 1, rh - 1.7, 0); const M = new THREE.Matrix4().makeRotationY(-Math.atan2(nz, nx)).setPosition(cx + nx / l * R0, 0, cz + nz / l * R0); for (const r of [rib, rib2]) ribs.push(r.applyMatrix4(M)); last = s; }
    g.add(new THREE.Mesh(mergeGeometries(ribs), std({ color: '#e6eaee', roughness: .5 })));
    this.lamps = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }); this.lampMesh = new THREE.Mesh(sweep(path, [[re - .15, rh + 1.05], [re - .15, rh + 1.75]]), this.lamps); g.add(this.lampMesh);

    this.addPosts(std); this.addBoards(); this.addScreens(rh, re); this.addFlags();
    g.traverse(o => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }

  addPosts(std) {
    this.posts = [1, -1].map(s => { const grp = new THREE.Group(), white = std({ color: '#f3f4f2', roughness: .35, transparent: true }), pad = std({ color: '#1d3a7a', roughness: .6, transparent: true }); const cyl = (r, h, x, y, rz = 0) => new THREE.CylinderGeometry(r * .8, r, h, 14).rotateZ(rz).translate(x, y, 0);
      const m = new THREE.Mesh(mergeGeometries([cyl(.075, 16, 2.87, 8), cyl(.075, 16, -2.87, 8), cyl(.06, 5.7, 0, 3, Math.PI / 2)]), white), p = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(.27, .27, 2, 20).translate(2.87, 1, 0), new THREE.CylinderGeometry(.27, .27, 2, 20).translate(-2.87, 1, 0)]), pad);
      m.castShadow = p.castShadow = p.receiveShadow = true; grp.add(m, p); grp.position.z = s * 50; grp.updateMatrixWorld(); this.group.add(grp); grp.userData = { white, pad }; return grp; });
    const fl = [], poles = []; for (const z of [50, 60, 28, 0]) for (const sx of [1, -1]) for (const sz of [1, -1]) { const out = z < 50 ? 1.6 : 0, x = sx * (35 + out), zz = sz * z; poles.push(new THREE.CylinderGeometry(.018, .022, 1.25, 6).translate(x, .62, zz)); fl.push(new THREE.PlaneGeometry(.42, .3).translate(x - sx * .22, 1.08, zz)); }
    this.group.add(new THREE.Mesh(mergeGeometries(poles), std({ color: '#eef0ee' }))); this.cornerFlags = std({ color: '#e8442e', side: THREE.DoubleSide }); const f = new THREE.Mesh(mergeGeometries(fl), this.cornerFlags); f.castShadow = true; this.group.add(f);
  }
  makeBoard() { const mk = (w, h) => Object.assign(new THREE.CanvasTexture(canvas(w, h)), { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 8 }); const ribbon = mk(2048, 64), perim = mk(2048, 64); ribbon.repeat.set(1 / 72, 1 / 1.12); perim.repeat.set(1 / 34, 1 / 1.0); return { ribbon, perim }; }
  addBoards() {
    const X = 40.2, Z = 64.2, seg = [[X, Z, -X, Z], [-X, Z, -X, -Z], [-X, -Z, X, -Z], [X, -Z, X, Z]], pos = [], uv = [], idx = []; let s = 0;
    for (const [x0, z0, x1, z1] of seg) { const L = Math.hypot(x1 - x0, z1 - z0), b = pos.length / 3; pos.push(x0, .04, z0, x1, .04, z1, x0, .96, z0, x1, .96, z1); uv.push(s, 0, s + L, 0, s, .94, s + L, .94); idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); s += L; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.boardMat = new THREE.MeshBasicMaterial({ map: this.board.perim, side: THREE.DoubleSide }); this.group.add(new THREE.Mesh(g, this.boardMat));
  }
  addScreens(rh, re) {
    const c = this.screenC = canvas(1024, 448); this.screenT = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); this.screenM = new THREE.MeshBasicMaterial({ map: this.screenT });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 9.6), this.screenM); m.position.set(0, rh - 6.8, s * (IZ + re + 1.5)); m.rotation.y = s > 0 ? Math.PI : 0; const b = new THREE.Mesh(new THREE.BoxGeometry(22.8, 10.4, .8), new THREE.MeshStandardMaterial({ color: '#15171b', roughness: .7 })); b.position.copy(m.position); b.position.z += s * .45; this.group.add(b, m); }
  }
  addFlags() { // supporters' flags on the lower tier
    const N = 34, g = new THREE.PlaneGeometry(1.9, 1.2, 8, 4).translate(.95, .6, 0), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k in g.attributes) ig.setAttribute(k, g.attributes[k]); ig.instanceCount = N; const p = ring(9), o = [], c = []; let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { const s = rnd() * p.at(-1).s; let k = 1; while (p[k].s < s) k++; const a = p[k - 1], b = p[k], u = (s - a.s) / (b.s - a.s || 1), row = 2 + Math.floor(rnd() * 18), d = R0 + LOWER.d + row * LOWER.run; o.push((a.cx + a.nx * d) * (1 - u) + (b.cx + b.nx * d) * u, LOWER.h + row * LOWER.rise + 1.7, (a.cz + a.nz * d) * (1 - u) + (b.cz + b.nz * d) * u, Math.atan2(a.nx, a.nz)); c.push(i % 3 === 2 ? 1 : 0, rnd() * 6.28); }
    ig.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(o), 4)); ig.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 2));
    this.flagU = { uT: this.crowd.uT, uEx: this.crowd.uEx, uF: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uAmb: this.crowd.uAmb };
    const m = new THREE.Mesh(ig, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.flagU, vertexShader: `in vec4 aO; in vec2 aC; uniform float uT, uEx; out vec2 vU; out float vC, vS; void main() { vU = uv; vC = aC.x; vec3 q = position; float w = uT * 5. + aC.y; q.z += sin(q.x * 3.2 - w) * .16 * q.x; vS = cos(q.x * 3.2 - w); float a = sin(uT * (1.4 + uEx * 2.) + aC.y) * .5 + .5; q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; float s = sin(aO.w), c = cos(aO.w); q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); gl_Position = projectionMatrix * viewMatrix * vec4(q + aO.xyz, 1.); }`,
      fragmentShader: `#include <common>\nuniform vec3 uF[4], uAmb; in vec2 vU; in float vC, vS; void main() { int k = int(vC + .5) * 2; vec3 c = vU.y > .5 ? uF[k] : uF[k + 1]; gl_FragColor = vec4(c * uAmb * (.8 + .25 * vS), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; this.group.add(m);
  }

  /** title: what the boards call the occasion. home: whose ground it is (0 or 1) */
  setTeams(a, b, kits, title = 'Test Rugby 2026', home = 0) {
    const T = this.title = title.toUpperCase(), [h, v] = home ? [b, a] : [a, b], [hk, vk] = home ? [kits[1], kits[0]] : kits; this.key = '';
    const C = this.crowd.uC.value; [hk.main, h.colors[1], vk.main, v.colors[1], '#1c2430', '#d9d9d4'].forEach((h, i) => C[i].set(h)); const F = this.flagU.uF.value; F[0].set(h.colors[0]); F[1].set(h.colors[1]); F[2].set(v.colors[0]); F[3].set(v.colors[1]); for (const p of this.posts) p.userData.pad.color.set(h.colors[0]);
    const draw = (t, items) => { const c = t.image, x = c.getContext('2d'), w = c.width / items.length; items.forEach(([txt, bg, fg], i) => { x.fillStyle = bg; x.fillRect(i * w, 0, w + 1, 64); x.fillStyle = fg; x.font = `700 46px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, i * w + w / 2, 35); }); t.needsUpdate = true; };
    const A = a.name.toUpperCase(), B = b.name.toUpperCase(); draw(this.board.perim, [[A, a.colors[0], '#fff'], [T, '#0c0f14', '#f4f5f2'], [B, b.colors[0] === '#ffffff' ? '#14213d' : b.colors[0], '#fff'], [`${a.nick.toUpperCase()}`, '#f4f5f2', a.colors[0]]]); draw(this.board.ribbon, [[`${A}  v  ${B}`, '#0c0f14', '#f4f5f2'], [a.nick.toUpperCase(), a.colors[0], '#fff'], [T, '#0c0f14', '#ffd166'], [b.nick.toUpperCase(), b.colors[0] === '#ffffff' ? '#14213d' : b.colors[0], '#fff']]);
    this.teams = [a, b];
  }
  drawScreen(m, big) {
    const x = this.screenC.getContext('2d'), [a, b] = this.teams, key = [m?.score, big, Math.floor(m?.minute || 0)].join(); if (key === this.key) return; this.key = key;
    x.fillStyle = '#080b10'; x.fillRect(0, 0, 1024, 448); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (big) { x.fillStyle = a.colors[0]; x.fillRect(0, 0, 1024, 448); x.fillStyle = '#fff'; x.font = `800 230px ${FONT}`; x.fillText(big, 512, 238); }
    else { [[a, 256, 0], [b, 768, 1]].forEach(([t, cx, i]) => { x.fillStyle = t.colors[0]; x.fillRect(cx - 232, 26, 464, 118); x.fillStyle = t.colors[0] === '#ffffff' ? '#111' : '#fff'; x.font = `700 100px ${FONT}`; x.fillText(t.short, cx, 90); x.fillStyle = '#fff'; x.font = `800 210px ${FONT}`; x.fillText(String(m ? m.score[i] : 0), cx, 262); }); x.fillStyle = '#ffd166'; x.font = `700 62px ${FONT}`; x.fillText(m ? `${Math.floor(m.minute)}'` : this.title, 512, 402); }
    this.screenT.needsUpdate = true;
  }

  setLight(night, sunDir, sun, amb) {
    const c = this.crowd; c.uAmb.value.copy(amb); c.uSun.value.copy(sun); c.uSunDir.value.copy(sunDir); this.night = night; this.lamps.color.set(night ? '#ffffff' : '#c8ccd0').multiplyScalar(night ? 6 : .8); this.boardMat.color.setScalar(night ? .8 : 1.15); this.screenM.color.setScalar(night ? 1 : 1.3); this.ribbonMat.color.setScalar(night ? .75 : 1); this.glass.color.setScalar(night ? .9 : .55); this.clear.opacity = night ? .12 : .4; this.roof.color.set(night ? '#59616a' : '#c9d0d6');
  }
  update(dt, cam, excite) {
    const c = this.crowd; c.uT.value += dt; c.uEx.value += (excite - c.uEx.value) * Math.min(1, dt * 2); c.uFlash.value = this.night ? .0006 + c.uEx.value * .002 : 0; this.board.perim.offset.x = (this.board.perim.offset.x + dt * .012) % 1; this.board.ribbon.offset.x = (this.board.ribbon.offset.x - dt * .01 + 1) % 1;
    this.posts.forEach((p, i) => { const z = p.position.z, near = cam.position.z < z + .5 && z - cam.position.z < 26, o = near && i === 1 ? .16 : 1; for (const m of [p.userData.white, p.userData.pad]) { m.opacity += (o - m.opacity) * Math.min(1, dt * 6); m.depthWrite = m.opacity > .5; } });
  }
}
