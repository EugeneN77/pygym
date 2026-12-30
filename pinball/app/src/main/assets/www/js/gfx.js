import * as THREE from '../vendor/three.bundle.js';
import { CONFIG, makeRng, lerp } from './core.js';
import { THEMES } from './themes.js';
const { mergeGeometries } = THREE;

/** Phones and tablets get lighter materials, smaller shadows and a lower resolution cap. */
// A phone with a mouse or stylus attached can report a fine pointer, so the Android app always counts as touch.
const TOUCH = !!window.AndroidHost || matchMedia('(pointer: coarse)').matches || /[?&]touch/.test(location.search), LITE = TOUCH;
const $ = id => document.getElementById(id);
const boot = async msg => { $('bootMsg').textContent = msg; await new Promise(r => setTimeout(r, 16)); };
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The theme in use. applyTheme() swaps it; everything that draws reads it from here. */
const look = { id: 'launch', T: THEMES.launch }, HOSTILE = { ...THEMES.launch.hostile };
/** Linear colour scaled past 1, so bloom picks it up. */
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

/* ============================================================================
   7. RENDERER, SPACE AND LIGHT
   Table coordinates (x, y, height) map to world (x, height, -y).
   ========================================================================== */
// WebViews before Chrome 99 have no roundRect.
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y);
  this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
};
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;   // keeps printed colours saturated; a filmic curve washes them out

renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 2, 600);
const root = new THREE.Group(); root.position.x = -0.5; scene.add(root);          // centres the cabinet, whose middle is x = 0.5
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const SUN = new THREE.Vector3(9, 17, -9);
const sun = new THREE.DirectionalLight('#ffffff', 1); sun.position.copy(SUN); sun.castShadow = true; sun.shadow.mapSize.setScalar(LITE ? CONFIG.quality.shadowsLite : CONFIG.quality.shadows);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 17, bottom: -14, near: 2, far: 48 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1), fill = new THREE.DirectionalLight('#ffffff', 1); fill.position.set(-3, 9, 14); scene.add(hemi, fill);   // the fill comes from the player's side, so faces and flippers are never in shade
const ballLight = new THREE.PointLight('#ffd9a0', 0, 6, 1.8), flashA = new THREE.PointLight('#fff', 0, 11, 1.6), flashB = new THREE.PointLight('#fff', 0, 11, 1.6), deckLight = new THREE.PointLight('#ffffff', 15, 13, 1.7); deckLight.position.set(0, 4, 8.5); root.add(ballLight, flashA, deckLight); if (!LITE) root.add(flashB);

/** Switch palette and light rig. Call before buildSpace() and buildTable(). */
function applyTheme(id) {
  const T = THEMES[id], Q = T.light; look.id = id; look.T = T; Object.assign(HOSTILE, T.hostile); renderer.toneMappingExposure = Q.exposure;
  sun.color.set(Q.sun[0]); sun.intensity = Q.sun[1]; hemi.color.set(Q.sky); hemi.groundColor.set(Q.ground); hemi.intensity = Q.ambient; fill.color.set(Q.fill[0]); fill.intensity = Q.fill[1]; deckLight.color.set(Q.deck[0]); deckLight.intensity = Q.deck[1]; ballLight.color.set(T.ball); rocks.material.color.set(T.space.rock);
}

const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 dirOf(vec2 uv){float lo=(uv.x-.5)*6.2831853,la=(uv.y-.5)*3.1415927;return vec3(cos(lo)*cos(la),sin(la),sin(lo)*cos(la));}`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
/** Run an expensive fragment shader once into a texture. */
function bake(w, h, frag, uniforms, type = THREE.HalfFloatType) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  quad.material = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;' + NOISE + frag, depthTest: false });
  renderer.setRenderTarget(rt); renderer.render(quad, quadCam); renderer.setRenderTarget(null); quad.material.dispose(); return rt;
}
const pmrem = new THREE.PMREMGenerator(renderer);
const space = { rts: [] };
/** Nebula, gas giant and environment light, all from the seed. */
function buildSpace(seed) {
  for (const r of space.rts) { r.texture.dispose(); r.dispose(); } const rng = makeRng(seed ^ 0x77aa), off = new THREE.Vector3(rng() * 40, rng() * 40, rng() * 40);
  const Z = look.T.space, near = (h, s, l, d) => new THREE.Color().setHSL((h + rng.range(-d, d) + 1) % 1, s, l), warm = near(...Z.warm, 0.03), cool = near(...Z.cool, 0.03);
  const sky = bake(2048, 1024, `uniform vec3 off,warm,cool,sun;void main(){vec3 d=dirOf(vUv);vec3 q=d*1.7+off;float w=fbm(q+fbm(q*1.3)*1.6);float n=fbm(q*1.6+w*2.2);
    float cloud=smoothstep(.38,.78,n),core=smoothstep(.55,.86,n*w*1.9),dust=smoothstep(.45,.7,fbm(q*3.1+3.));
    vec3 c=vec3(.004,.016,.022)+cool*cloud*.62+warm*core*.95;c+=vec3(1.,.82,.55)*pow(core,4.)*.7;c*=mix(1.,.28,dust*.85);
    float s=max(0.,dot(d,normalize(sun)));c+=vec3(1.,.78,.5)*(pow(s,900.)*60.+pow(s,24.)*.6);gl_FragColor=vec4(c,1.);}`, { off: { value: off }, warm: { value: warm }, cool: { value: cool }, sun: { value: SUN } });
  sky.texture.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky.texture; const env = pmrem.fromEquirectangular(sky.texture); scene.environment = env.texture; scene.environmentIntensity = look.T.light.env;
  const [ph, ps] = Z.planet, A = near(ph, ps, 0.56, 0.03), B = near(ph - 0.03, ps, 0.24, 0.03), D = near(ph + 0.04, ps * 0.8, 0.8, 0.03);
  const gas = bake(1024, 512, `uniform vec3 off,A,B,D;void main(){vec3 d=dirOf(vUv);float w=fbm(d*vec3(3.,7.,3.)+off)-.5;float l=d.y*7.5+w*1.5;float b=fbm(vec3(l,off.x,w*1.5));float f=fbm(d*vec3(9.,40.,9.)+off);
    vec3 c=mix(B,A,smoothstep(.3,.62,b));c=mix(c,D,smoothstep(.55,.75,fbm(vec3(l*1.7,off.y,0.)))*.8);c*=.75+.5*f;float e=length((d-normalize(vec3(.5,-.25,.6)))*vec3(1.,2.1,1.));c=mix(c,B*.8,smoothstep(.3,.18,e));c=mix(c,D,smoothstep(.05,0.,abs(e-.3))*.5);gl_FragColor=vec4(c,1.);}`, { off: { value: off }, A: { value: A }, B: { value: B }, D: { value: D } });
  space.rts = [sky, env, gas]; planet.material.map = gas.texture; planet.material.needsUpdate = true; halo.material.uniforms.tint.value.copy(D); ring.material.uniforms.a.value.copy(A); ring.material.uniforms.b.value.copy(D);
}
const planet = new THREE.Mesh(new THREE.SphereGeometry(62, 96, 64), new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.1 })); planet.position.set(-62, -88, -118); planet.rotation.set(0.35, 0, -0.3); scene.add(planet);
const halo = new THREE.Mesh(new THREE.SphereGeometry(65.5, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { tint: { value: new THREE.Color() }, sun: { value: SUN.clone().normalize() } }, vertexShader: 'varying vec3 n,v;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(w.xyz-cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'uniform vec3 tint,sun;varying vec3 n,v;void main(){float f=pow(clamp(dot(n,v)*3.1,0.,1.),2.2);gl_FragColor=vec4(tint*f*(.25+.9*max(0.,dot(-n,-sun)+.35)),1.);}' })); halo.position.copy(planet.position); scene.add(halo);
const ring = new THREE.Mesh(new THREE.RingGeometry(78, 122, 160, 1), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'uniform vec3 a,b;varying vec2 p;void main(){float r=(length(p)-78.)/44.;float d=fbm(vec3(r*26.,2.,0.))*smoothstep(0.,.06,r)*smoothstep(1.,.8,r);gl_FragColor=vec4(mix(a,b,fbm(vec3(r*9.,0.,0.)))*.62,smoothstep(.25,.72,d)*.7);}' })); ring.position.copy(planet.position); ring.rotation.set(-1.18, 0.34, 0); scene.add(ring);
/** Stars stream past under the deck, looped in the vertex shader. */
const stars = (() => { const n = 1700, p = new Float32Array(n * 3), s = new Float32Array(n), r = makeRng(5); for (let i = 0; i < n; i++) { p[i * 3] = r.range(-150, 150); p[i * 3 + 1] = r.range(-150, -14); p[i * 3 + 2] = r.range(0, 260); s[i] = Math.pow(r(), 4) * 2.4 + 0.7; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 } }, vertexShader: 'attribute float s;uniform float t,px;varying float a;void main(){vec3 p=position;p.z=mod(p.z+t,260.)-200.;a=smoothstep(-200.,-150.,p.z)*smoothstep(60.,30.,p.z);vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=s*px*2.1;}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.93,.8)*1.5,smoothstep(.5,.1,d)*a);}' })); m.frustumCulled = false; scene.add(m); return m; })();
const rocks = (() => { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, q = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 1 + 0.22 * Math.sin(q.x * 3.1 + 1) * Math.cos(q.y * 2.7) + 0.13 * Math.sin(q.z * 6 + q.x * 5) - 0.16 * Math.max(0, Math.sin(q.y * 4 + q.z * 3)); q.multiplyScalar(k); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals();
  const n = 34, m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#8a6650', roughness: 0.95, flatShading: true }), n), r = makeRng(9); m.frustumCulled = false; m.userData.d = Array.from({ length: n }, () => { const s = r() < 0.5 ? -1 : 1; return { x: s * r.range(20, 85), y: r.range(-60, -12), z: r.range(-150, 40), s: r.range(0.5, 3.6), a: r.range(0, 6), v: r.range(0.1, 0.6) }; }); scene.add(m); return m; })();

/* ============================================================================
   8. PROCEDURAL TEXTURES. Everything is painted to canvases at load.
   ========================================================================== */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; };
function tex(c, { srgb = true, repeat = 0 } = {}) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; }
/** Tangent-space normals from a greyscale height canvas, by central differences with wrap-around. */
function normalFrom(c, k) { const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, [o, g] = mk(w, h), im = g.createImageData(w, h), at = (x, y) => s[(((y + h) % h) * w + (x + w) % w) * 4] / 255; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k * -1, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; im.data[i] = (dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); return o; }

/** Hull plating by recursive subdivision: colour, height and roughness share the same panels. */
function paintHull(seed) {
  const S = 1024, rng = makeRng(seed ^ 0x4411), [c, g] = mk(S, S), [hc, hg] = mk(S, S), [rc, rg] = mk(S, S); g.fillStyle = '#e8e8ea'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); rg.fillStyle = '#8c8c8c'; rg.fillRect(0, 0, S, S);
  const split = (x, y, w, h, d) => {
    if (d > 0 && (w > 150 || h > 150 || rng() < 0.55) && Math.max(w, h) > 70) { const k = rng.range(0.32, 0.68); if (w > h) { const a = Math.round(w * k / 8) * 8; split(x, y, a, h, d - 1); split(x + a, y, w - a, h, d - 1); } else { const a = Math.round(h * k / 8) * 8; split(x, y, w, a, d - 1); split(x, y + a, w, h - a, d - 1); } return; }
    const v = rng.range(-9, 9), roll = rng(); const m = roll < 0.1 ? 178 : 228; g.fillStyle = `rgb(${m + v | 0},${m + v | 0},${m + 3 + v | 0})`; g.fillRect(x, y, w, h);
    const hv = 128 + rng.range(-16, 16) | 0; hg.fillStyle = `rgb(${hv},${hv},${hv})`; hg.fillRect(x, y, w, h); const rv = 120 + rng.range(-30, 40) | 0; rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(x, y, w, h);
    g.strokeStyle = '#4c4a43aa'; g.lineWidth = 2; g.strokeRect(x, y, w, h); hg.strokeStyle = '#303030'; hg.lineWidth = 4; hg.strokeRect(x, y, w, h);
    if (w > 60 && h > 40) for (const [px, py] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { g.fillStyle = '#6b665a'; g.beginPath(); g.arc(x + px, y + py, 2.2, 0, 7); g.fill(); hg.fillStyle = '#b8b8b8'; hg.beginPath(); hg.arc(x + px, y + py, 3, 0, 7); hg.fill(); }
    if (rng() < 0.16 && w > 50) { const n = rng.int(3, 7); for (let i = 0; i < n; i++) { const yy = y + 14 + i * 7; if (yy > y + h - 12) break; g.fillStyle = '#35423f'; g.fillRect(x + 14, yy, Math.min(60, w - 28), 3); hg.fillStyle = '#202020'; hg.fillRect(x + 14, yy, Math.min(60, w - 28), 4); } }
  }; split(0, 0, S, S, 7);
  for (let i = 0; i < 130; i++) { const x = rng() * S, y = rng() * S, l = rng.range(20, 120), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, '#20202430'); q.addColorStop(1, '#20202400'); g.fillStyle = q; g.fillRect(x, y, rng.range(1, 5), l); }
  return { map: tex(c, { repeat: 1 }), normalMap: tex(normalFrom(hc, 2.4), { srgb: false, repeat: 1 }), roughnessMap: tex(rc, { srgb: false, repeat: 1 }) };
}
/** Bold livery for the wings: theme stripes, blocks and a chequer band. */
function paintLivery(seed) {
  const [c, g] = mk(1024, 1024), rng = makeRng(seed ^ 0x1234), { T } = look, P = T.c; g.fillStyle = P.dark; g.fillRect(0, 0, 1024, 1024); g.fillStyle = P.a; g.fillRect(0, 0, 1024, 250); g.fillStyle = P.pale; g.fillRect(0, 282, 1024, 40); g.fillStyle = P.b; g.fillRect(0, 322, 1024, 70);
  const n = 32, s = 1024 / n; for (let y = 0; y < 4; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? T.ink : P.hi; g.fillRect(x * s, 430 + y * s, s, s); } g.fillStyle = P.mid; g.fillRect(0, 640, 1024, 150); g.fillStyle = P.a; g.fillRect(0, 810, 1024, 30);
  g.strokeStyle = '#00000040'; g.lineWidth = 3; for (let i = 0; i < 44; i++) { const x = Math.round(rng() * 16) * 64, y = Math.round(rng() * 16) * 64; g.strokeRect(x, y, 64 * rng.int(1, 4), 64 * rng.int(1, 3)); } g.fillStyle = T.ink; g.font = `150px "${T.font}"`; g.fillText('TV-' + (seed % 90 + 10), 70, 185); return tex(c, { repeat: 1 });
}

/* ============================================================================
   9. GEOMETRY HELPERS
   ========================================================================== */
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
/** Transform at a table position. ry turns within the table plane, counter-clockwise from +x. */
const at = (x, y, h, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, h), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
/** Extrude a shape drawn in table coordinates, from height h upward. */
const slab = (shape, h, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, h, 0);
const poly = pts => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
/** UVs by dominant face normal, so plating keeps one scale across every hull part. */
function boxUV(g, k) { const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const [a, b] = ay >= ax && ay >= az ? [x, -z] : ax > az ? [z, y] : [x, y]; uv[i * 2] = a * k; uv[i * 2 + 1] = b * k; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
/** Collects static geometry by material and merges it, so hundreds of parts cost one draw call each material. */
class Batch {
  constructor() { this.map = new Map(); }
  add(mat, geo, m) { const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!this.map.has(mat)) this.map.set(mat, []); this.map.get(mat).push(g); return this; }
  box(mat, x, y, h, w, d, ht, ry = 0, rx = 0) { return this.add(mat, new THREE.BoxGeometry(w, ht, d), at(x, y, h + ht / 2, ry, rx)); }
  cyl(mat, x, y, h, r0, r1, ht, seg = 20) { return this.add(mat, new THREE.CylinderGeometry(r1, r0, ht, seg), at(x, y, h + ht / 2)); }
  flush(parent) { for (const [mat, list] of this.map) { const g = mergeGeometries(list); for (const q of list) q.dispose(); if (mat.userData.box) boxUV(g, mat.userData.box); const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent && !mat.isMeshBasicMaterial; m.receiveShadow = !mat.isMeshBasicMaterial; parent.add(m); } this.map.clear(); }
}
/** Painted parts share one material: each part brings its own colour, and `glow` above 0 makes it light up. */
const paintMat = (o = {}) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05, ...o }); m.onBeforeCompile = s => { s.uniforms.lift = { value: look.T.light.lift }; s.fragmentShader = 'uniform float lift;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=glowC+vColor.rgb*lift*step(dot(glowC,vec3(1.)),.001);').replace('#include <color_fragment>', 'vec3 glowC=max(vColor.rgb-1.,0.);diffuseColor.rgb*=dot(glowC,vec3(1.))>.001?min(glowC,vec3(1.))*.35:vColor.rgb;'); }; return m; };
class Paint {
  constructor(mat) { this.mat = mat; this.list = []; }
  /** `hex` can also be a function of the part's own x, y, z, for bands and patches. */
  add(hex, geo, m, glow = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, a = new Float32Array(n * 3); let c = typeof hex === 'string' ? tmpC.set(hex) : null;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    for (let i = 0; i < n; i++) { if (typeof hex === 'function') c = tmpC.set(hex(p.getX(i), p.getY(i), p.getZ(i))); const f = glow ? 1 : 0, k = glow || 1; a[i * 3] = f + c.r * k; a[i * 3 + 1] = f + c.g * k; a[i * 3 + 2] = f + c.b * k; }
    if (m) g.applyMatrix4(m); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.list.push(g); return this;
  }
  box(hex, x, y, h, w, d, ht, ry = 0, glow = 0) { return this.add(hex, new THREE.BoxGeometry(w, ht, d), at(x, y, h + ht / 2, ry), glow); }
  cyl(hex, x, y, h, r0, r1, ht, seg = 18, glow = 0) { return this.add(hex, new THREE.CylinderGeometry(r1, r0, ht, seg), at(x, y, h + ht / 2), glow); }
  ball(hex, x, y, h, r, glow = 0, sy = 1) { return this.add(hex, new THREE.SphereGeometry(r, 18, 12), at(x, y, h, 0, 0, 0, 1, sy, 1), glow); }
  mesh(shadow = true) { const g = mergeGeometries(this.list), m = new THREE.Mesh(g, this.mat); for (const q of this.list) q.dispose(); this.list = []; m.castShadow = m.receiveShadow = shadow; return m; }
}
/** Sweep a 2D profile (across, up, k) along part of a rail; k scales with wide(i), which flares ramp mouths. */
function sweep(S, i0, i1, prof, closed = false, wide = () => 0) {
  const P = [], uv = [], idx = [], m = prof.length; let len = 0;
  for (let i = i0; i <= i1; i++) { const a = S[Math.max(i - 1, 0)], b = S[Math.min(i + 1, S.length - 1)], p = S[i], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, sx = ty / l, sy = -tx / l; if (i > i0) { const q = S[i - 1]; len += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); } const w = wide(i); prof.forEach(([u0, v, f = 0], k) => { const u = u0 + f * w; P.push(p[0] + sx * u, p[2] + v, -(p[1] + sy * u)); uv.push(k / (m - 1), len); }); }
  const n = i1 - i0; for (let i = 0; i < n; i++) for (let k = 0; k < (closed ? m : m - 1); k++) { const a = i * m + k, b = i * m + (k + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const circleProf = (u, v, r, n = 7) => Array.from({ length: n }, (_, i) => [u + Math.cos(i / n * Math.PI * 2) * r, v + Math.sin(i / n * Math.PI * 2) * r]);
/** Tapered flipper outline: two circles joined by their outer tangents. */
function flipperShape(r0, r1, L) { const f = Math.acos((r0 - r1) / L), s = new THREE.Shape(); s.absarc(0, 0, r0, f, Math.PI * 2 - f, false); s.absarc(L, 0, r1, -f, f, false); s.closePath(); return s; }

export { THREE, TOUCH, LITE, $, boot, CALM, look, applyTheme, HOSTILE, hdr, renderer, scene, camera, root, V, SUN, sun, ballLight, flashA, flashB, deckLight, NOISE, buildSpace, planet, ring, stars, rocks, mk, tex, normalFrom, paintHull, paintLivery, paintMat, Paint, tmpM, tmpQ, tmpE, tmpV, tmpS, tmpC, at, slab, poly, Batch, sweep, circleProf, flipperShape };
