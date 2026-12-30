import * as THREE from '../vendor/three.bundle.js';
import { CONFIG, makeRng, lerp } from './core.js';
const { mergeGeometries } = THREE;

/** Phones and tablets get lighter materials, smaller shadows and a lower resolution cap. */
// A phone with a mouse or stylus attached can report a fine pointer, so the Android app always counts as touch.
const TOUCH = !!window.AndroidHost || matchMedia('(pointer: coarse)').matches || /[?&]touch/.test(location.search), LITE = TOUCH;
const $ = id => document.getElementById(id);
const boot = async msg => { $('bootMsg').textContent = msg; await new Promise(r => setTimeout(r, 16)); };
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COL = { ink: '#0b2730', deep: '#0a2128', petrol: '#17505d', cream: '#f3e4c6', orange: '#f0532b', mustard: '#f4b63a', rust: '#9c3a22', hostile: '#ff3c98', ice: '#7fe0e6' };
const HOSTILE = { scout: '#ff4b9b', gunner: '#ffc4de', diver: '#ff2b52', tank: '#a236a0' };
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = CONFIG.light.exposure;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 2, 600);
const root = new THREE.Group(); root.position.x = -0.5; scene.add(root);          // centres the cabinet, whose middle is x = 0.5
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const SUN = new THREE.Vector3(9, 17, -9);
const sun = new THREE.DirectionalLight('#ffe2b8', CONFIG.light.sun); sun.position.copy(SUN); sun.castShadow = true; sun.shadow.mapSize.setScalar(LITE ? CONFIG.quality.shadowsLite : CONFIG.quality.shadows);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 17, bottom: -14, near: 2, far: 48 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight('#a7e4ea', '#5a2a1c', CONFIG.light.ambient));
const ballLight = new THREE.PointLight('#ffd9a0', 0, 6, 1.8), flashA = new THREE.PointLight('#fff', 0, 11, 1.6), flashB = new THREE.PointLight('#fff', 0, 11, 1.6), deckLight = new THREE.PointLight('#ffb070', 15, 13, 1.7); deckLight.position.set(0, 4, 8.5); root.add(ballLight, flashA, deckLight); if (!LITE) root.add(flashB);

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
  for (const r of space.rts) r.dispose(); const rng = makeRng(seed ^ 0x77aa), off = new THREE.Vector3(rng() * 40, rng() * 40, rng() * 40);
  const warm = new THREE.Color().setHSL(rng.range(0.01, 0.075), 0.78, 0.5), cool = new THREE.Color().setHSL(rng.range(0.49, 0.54), 0.62, 0.24);
  const sky = bake(2048, 1024, `uniform vec3 off,warm,cool,sun;void main(){vec3 d=dirOf(vUv);vec3 q=d*1.7+off;float w=fbm(q+fbm(q*1.3)*1.6);float n=fbm(q*1.6+w*2.2);
    float cloud=smoothstep(.38,.78,n),core=smoothstep(.55,.86,n*w*1.9),dust=smoothstep(.45,.7,fbm(q*3.1+3.));
    vec3 c=vec3(.004,.016,.022)+cool*cloud*.62+warm*core*.95;c+=vec3(1.,.82,.55)*pow(core,4.)*.7;c*=mix(1.,.28,dust*.85);
    float s=max(0.,dot(d,normalize(sun)));c+=vec3(1.,.78,.5)*(pow(s,900.)*60.+pow(s,24.)*.6);gl_FragColor=vec4(c,1.);}`, { off: { value: off }, warm: { value: warm }, cool: { value: cool }, sun: { value: SUN } });
  sky.texture.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky.texture; const env = pmrem.fromEquirectangular(sky.texture); scene.environment = env.texture; scene.environmentIntensity = CONFIG.light.env;
  const hue = rng.range(0.03, 0.1), A = new THREE.Color().setHSL(hue, 0.7, 0.62), B = new THREE.Color().setHSL(hue - 0.03, 0.72, 0.3), D = new THREE.Color().setHSL(hue + 0.03, 0.5, 0.82);
  const gas = bake(1024, 512, `uniform vec3 off,A,B,D;void main(){vec3 d=dirOf(vUv);float w=fbm(d*vec3(3.,7.,3.)+off)-.5;float l=d.y*7.5+w*1.5;float b=fbm(vec3(l,off.x,w*1.5));float f=fbm(d*vec3(9.,40.,9.)+off);
    vec3 c=mix(B,A,smoothstep(.3,.62,b));c=mix(c,D,smoothstep(.55,.75,fbm(vec3(l*1.7,off.y,0.)))*.8);c*=.75+.5*f;float e=length((d-normalize(vec3(.5,-.25,.6)))*vec3(1.,2.1,1.));c=mix(c,B*.8,smoothstep(.3,.18,e));c=mix(c,D,smoothstep(.05,0.,abs(e-.3))*.5);gl_FragColor=vec4(c,1.);}`, { off: { value: off }, A: { value: A }, B: { value: B }, D: { value: D } });
  space.rts = [sky, env, gas]; planet.material.map = gas.texture; planet.material.needsUpdate = true; halo.material.uniforms.tint.value.copy(D);
}
const planet = new THREE.Mesh(new THREE.SphereGeometry(62, 96, 64), new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.1 })); planet.position.set(-62, -88, -118); planet.rotation.set(0.35, 0, -0.3); scene.add(planet);
const halo = new THREE.Mesh(new THREE.SphereGeometry(65.5, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { tint: { value: new THREE.Color() }, sun: { value: SUN.clone().normalize() } }, vertexShader: 'varying vec3 n,v;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(w.xyz-cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'uniform vec3 tint,sun;varying vec3 n,v;void main(){float f=pow(clamp(dot(n,v)*3.1,0.,1.),2.2);gl_FragColor=vec4(tint*f*(.25+.9*max(0.,dot(-n,-sun)+.35)),1.);}' })); halo.position.copy(planet.position); scene.add(halo);
const ring = new THREE.Mesh(new THREE.RingGeometry(78, 122, 160, 1), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying vec2 p;void main(){float r=(length(p)-78.)/44.;float d=fbm(vec3(r*26.,2.,0.))*smoothstep(0.,.06,r)*smoothstep(1.,.8,r);gl_FragColor=vec4(mix(vec3(.85,.55,.34),vec3(1.,.86,.66),fbm(vec3(r*9.,0.,0.)))*.62,smoothstep(.25,.72,d)*.7);}' })); ring.position.copy(planet.position); ring.rotation.set(-1.18, 0.34, 0); scene.add(ring);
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
  const S = 1024, rng = makeRng(seed ^ 0x4411), [c, g] = mk(S, S), [hc, hg] = mk(S, S), [rc, rg] = mk(S, S); g.fillStyle = '#eadbbd'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); rg.fillStyle = '#8c8c8c'; rg.fillRect(0, 0, S, S);
  const split = (x, y, w, h, d) => {
    if (d > 0 && (w > 150 || h > 150 || rng() < 0.55) && Math.max(w, h) > 70) { const k = rng.range(0.32, 0.68); if (w > h) { const a = Math.round(w * k / 8) * 8; split(x, y, a, h, d - 1); split(x + a, y, w - a, h, d - 1); } else { const a = Math.round(h * k / 8) * 8; split(x, y, w, a, d - 1); split(x, y + a, w, h - a, d - 1); } return; }
    const v = rng.range(-9, 9), roll = rng(); g.fillStyle = roll < 0.045 ? '#e9582f' : roll < 0.08 ? '#eeb244' : roll < 0.12 ? '#275f6b' : `rgb(${232 + v | 0},${217 + v | 0},${188 + v | 0})`; g.fillRect(x, y, w, h);
    const hv = 128 + rng.range(-16, 16) | 0; hg.fillStyle = `rgb(${hv},${hv},${hv})`; hg.fillRect(x, y, w, h); const rv = 120 + rng.range(-30, 40) | 0; rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(x, y, w, h);
    g.strokeStyle = '#4c4a43aa'; g.lineWidth = 2; g.strokeRect(x, y, w, h); hg.strokeStyle = '#303030'; hg.lineWidth = 4; hg.strokeRect(x, y, w, h);
    if (w > 60 && h > 40) for (const [px, py] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { g.fillStyle = '#6b665a'; g.beginPath(); g.arc(x + px, y + py, 2.2, 0, 7); g.fill(); hg.fillStyle = '#b8b8b8'; hg.beginPath(); hg.arc(x + px, y + py, 3, 0, 7); hg.fill(); }
    if (rng() < 0.16 && w > 50) { const n = rng.int(3, 7); for (let i = 0; i < n; i++) { const yy = y + 14 + i * 7; if (yy > y + h - 12) break; g.fillStyle = '#35423f'; g.fillRect(x + 14, yy, Math.min(60, w - 28), 3); hg.fillStyle = '#202020'; hg.fillRect(x + 14, yy, Math.min(60, w - 28), 4); } }
  }; split(0, 0, S, S, 7);
  for (let i = 0; i < 130; i++) { const x = rng() * S, y = rng() * S, l = rng.range(20, 120), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, '#5a402a30'); q.addColorStop(1, '#5a402a00'); g.fillStyle = q; g.fillRect(x, y, rng.range(1, 5), l); }
  return { map: tex(c, { repeat: 1 }), normalMap: tex(normalFrom(hc, 2.4), { srgb: false, repeat: 1 }), roughnessMap: tex(rc, { srgb: false, repeat: 1 }) };
}
/** Bold livery for the wings: stripes, blocks and a chequer band. */
function paintLivery(seed) {
  const [c, g] = mk(1024, 1024), rng = makeRng(seed ^ 0x1234); g.fillStyle = COL.cream; g.fillRect(0, 0, 1024, 1024); g.fillStyle = COL.orange; g.fillRect(0, 0, 1024, 250); g.fillStyle = COL.mustard; g.fillRect(0, 282, 1024, 70);
  const n = 32, s = 1024 / n; for (let y = 0; y < 4; y++) for (let x = 0; x < n; x++) if ((x + y) % 2) { g.fillStyle = COL.ink; g.fillRect(x * s, 430 + y * s, s, s); } g.fillStyle = '#1d5a67'; g.fillRect(0, 640, 1024, 150);
  g.strokeStyle = '#00000038'; g.lineWidth = 3; for (let i = 0; i < 44; i++) { const x = Math.round(rng() * 16) * 64, y = Math.round(rng() * 16) * 64; g.strokeRect(x, y, 64 * rng.int(1, 4), 64 * rng.int(1, 3)); } g.fillStyle = COL.cream; g.font = '150px Michroma'; g.fillText('TV-' + (seed % 90 + 10), 70, 185); return tex(c, { repeat: 1 });
}
const lampSpots = [];     // filled by layoutLamps, used by both the painter and the lights
/** The playfield mural. A ringed giant sits under the battle zone, sunburst at the flippers, racing stripes around the orbit. */
function paintPlayfield(seed, L) {
  const W = 1536, H = 3072, u = W / 11, X = x => (x + 5) * u, Y = y => (11 - y) * u, rng = makeRng(seed ^ 0x9a17), [c, g] = mk(W, H), TAU = Math.PI * 2;
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0c3b47'); sky.addColorStop(0.42, '#11505c'); sky.addColorStop(0.75, '#0b3540'); sky.addColorStop(1, '#0a2a33'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // Gas clouds: many soft discs along a drifting curve.
  g.globalCompositeOperation = 'screen'; const ph = rng() * 6; for (let i = 0; i < 120; i++) { const t = i / 120, x = X(0.5 + Math.sin(t * 5 + ph) * 3.4 + rng.range(-1.6, 1.6)), y = t * H * 0.72 + rng.range(-120, 120), r = rng.range(90, 420), q = g.createRadialGradient(x, y, 0, x, y, r), col = rng() < 0.55 ? '226,92,48' : rng() < 0.5 ? '240,170,70' : '40,150,160'; q.addColorStop(0, `rgba(${col},.13)`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,240,210,${rng.range(0.2, 0.9)})`; const r = Math.pow(rng(), 5) * 4 + 0.8; g.beginPath(); g.arc(rng() * W, rng() * H, r, 0, TAU); g.fill(); }
  for (let i = 0; i < 16; i++) { const x = rng() * W, y = rng() * H * 0.8, r = rng.range(14, 34); g.fillStyle = '#fff3d6'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? r * 0.12 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
  // Sunburst.
  g.save(); const bx = X(0), by = Y(-11.6), rays = 26; for (let i = 0; i < rays; i++) { const a0 = Math.PI + i / rays * Math.PI, a1 = a0 + Math.PI / rays * 0.55, q = g.createRadialGradient(bx, by, u, bx, by, u * 7.6), col = i % 2 ? '240,83,43' : '244,182,58'; q.addColorStop(0, `rgba(${col},.95)`); q.addColorStop(0.55, `rgba(${col},.5)`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(bx, by); g.arc(bx, by, u * 7.6, a0, a1); g.fill(); } g.restore();
  // Ringed giant.
  const px = X(0), py = Y(-0.75), R = u * 2.75, tilt = rng.range(-0.42, -0.22) * (rng() < 0.5 ? -1 : 1), bands = ['#e9c994', '#cf7f45', '#a9472b', '#e0a554', '#7d3323', '#f0dcb2'];
  const ringArc = (a0, a1) => { for (let i = 0; i < 9; i++) { g.strokeStyle = ['#f3e4c6', '#e39a55', '#f3e4c6', '#b45a34', '#f0c983'][i % 5]; g.globalAlpha = 0.8 - Math.abs(i - 4) * 0.09; g.lineWidth = u * (i % 3 === 1 ? 0.05 : 0.11); g.beginPath(); g.ellipse(px, py, R * (1.28 + i * 0.062), R * (0.27 + i * 0.0145), tilt, a0, a1); g.stroke(); } g.globalAlpha = 1; };
  ringArc(Math.PI, TAU); g.save(); g.beginPath(); g.arc(px, py, R, 0, TAU); g.clip(); g.translate(px, py); g.rotate(tilt); let y = -R; while (y < R) { const h = rng.range(0.05, 0.2) * R; g.fillStyle = rng.pick(bands); g.beginPath(); g.moveTo(-R, y); const f = rng.range(2, 5), am = rng.range(2, 14), p0 = rng() * 6; for (let x = -R; x <= R; x += 12) g.lineTo(x, y + Math.sin(x / R * f + p0) * am); g.lineTo(R, R + 20); g.lineTo(-R, R + 20); g.fill(); y += h; }
  const sx = rng.range(-0.3, 0.3) * R, sy = rng.range(0.2, 0.4) * R; for (let k = 5; k > 0; k--) { g.fillStyle = k % 2 ? '#8b3420' : '#efc88f'; g.beginPath(); g.ellipse(sx, sy, R * 0.055 * k, R * 0.028 * k, 0, 0, TAU); g.fill(); } g.rotate(-tilt);
  const sh = g.createRadialGradient(-R * 0.45, -R * 0.5, R * 0.2, 0, 0, R * 1.05); sh.addColorStop(0, 'rgba(10,40,48,.12)'); sh.addColorStop(0.55, 'rgba(10,36,44,.42)'); sh.addColorStop(1, 'rgba(4,18,24,.94)'); g.fillStyle = sh; g.fillRect(-R, -R, R * 2, R * 2); g.restore(); g.strokeStyle = '#08222a'; g.lineWidth = 6; g.beginPath(); g.arc(px, py, R, 0, TAU); g.stroke(); ringArc(0, Math.PI);
  g.fillStyle = 'rgba(8,34,42,.34)'; g.beginPath(); g.arc(px, py, R * 1.9, 0, TAU); g.fill();   // hold the mural back so hostiles and lamps read
  // Racing stripes: up the left orbit, over the arc and down the right.
  const stripe = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w * u; g.beginPath(); g.moveTo(X(0.5 - r), Y(-3.2)); g.lineTo(X(0.5 - r), Y(5.5)); g.arc(X(0.5), Y(5.5), r * u, Math.PI, TAU * 0.93); g.stroke(); g.beginPath(); g.moveTo(X(4.98 - (5.45 - r)), Y(-3.2)); g.lineTo(X(4.98 - (5.45 - r)), Y(4.6)); g.stroke(); };
  stripe(5.24, 0.2, COL.orange); stripe(4.98, 0.16, COL.mustard); stripe(4.76, 0.1, COL.cream);
  g.fillStyle = COL.orange; g.fillRect(X(5.16), Y(5.2), u * 0.84, u * 15.2); g.fillStyle = COL.cream; for (let k = 0; k < 15; k++) { const yy = Y(4.4 - k); g.beginPath(); g.moveTo(X(5.2), yy + u * 0.42); g.lineTo(X(5.58), yy); g.lineTo(X(5.96), yy + u * 0.42); g.lineTo(X(5.96), yy + u * 0.66); g.lineTo(X(5.58), yy + u * 0.24); g.lineTo(X(5.2), yy + u * 0.66); g.fill(); }
  // Gravity well: rings and infalling spirals.
  const wx = X(L.well.x), wy = Y(L.well.y); g.strokeStyle = '#d9f6f2'; for (let k = 1; k <= 9; k++) { g.globalAlpha = 0.62 - k * 0.055; g.lineWidth = 3; g.beginPath(); g.arc(wx, wy, u * (0.55 + k * k * 0.018 + k * 0.05), 0, TAU); g.stroke(); } for (let k = 0; k < 20; k++) { g.globalAlpha = 0.33; g.beginPath(); for (let t = 0; t <= 1; t += 0.05) { const r = u * lerp(0.6, 2.1, t), a = k / 20 * TAU + (1 - t) * 1.5; g.lineTo(wx + Math.cos(a) * r, wy + Math.sin(a) * r); } g.stroke(); } g.globalAlpha = 1;
  // Reactor pads under the bumpers.
  for (const b of L.bumpers) { const x = X(b.x), yy = Y(b.y); g.fillStyle = COL.ink; g.beginPath(); g.arc(x, yy, u * 0.94, 0, TAU); g.fill(); for (let k = 0; k < 24; k++) { g.fillStyle = k % 2 ? COL.mustard : COL.orange; g.beginPath(); g.moveTo(x, yy); g.arc(x, yy, u * 0.88, k / 24 * TAU, (k + 0.62) / 24 * TAU); g.fill(); } g.fillStyle = COL.ink; g.beginPath(); g.arc(x, yy, u * 0.7, 0, TAU); g.fill(); }
  // Lettering.
  const label = (s, x, yy, px2, rot = 0, col = COL.cream, al = 'center') => { g.save(); g.translate(X(x), Y(yy)); g.rotate(rot); g.font = px2 + 'px Michroma, sans-serif'; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = px2 * 0.3; g.strokeStyle = COL.ink; g.strokeText(s, 0, 0); g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); };
  const logo = (s, yy, px2) => { g.save(); g.translate(X(0), Y(yy)); g.font = px2 + 'px Michroma, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (const [w, col, dy] of [[52, COL.ink, 10], [34, COL.orange, 8], [18, COL.ink, 0]]) { g.lineWidth = w; g.strokeStyle = col; g.strokeText(s, 0, dy); } const q = g.createLinearGradient(0, -px2 * 0.4, 0, px2 * 0.4); q.addColorStop(0, '#fff6df'); q.addColorStop(0.5, '#f3dba6'); q.addColorStop(0.52, '#f4b63a'); q.addColorStop(1, '#f0812f'); g.fillStyle = q; g.fillText(s, 0, 0); g.restore(); };
  logo('TILT', -4.72, 148); logo('VECTOR', -5.62, 118);
  label('Warp', -2.05, 0.35, 34); label('Warp', 2.05, 0.35, 34); label('Wave', 0, -2.42, 26); label('Nova', 0, -3.4, 26); label('Bonus', 0, -6.35, 24); label('Relays', -3.62, -0.62, 28, 1.35); label('Generators', 3.62, -0.62, 28, -1.35); label('Kickback', -4.55, -8.35, 22, -Math.PI / 2); label('Shoot again', 0, -8.05, 24);
  for (const s of lampSpots) { g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(-(s.rot || 0)); g.fillStyle = COL.ink; g.strokeStyle = COL.cream; g.lineWidth = 5; g.beginPath(); if (s.k === 'arrow') { g.moveTo(0, -0.33 * u); g.lineTo(0.29 * u, 0.25 * u); g.lineTo(-0.29 * u, 0.25 * u); g.closePath(); } else if (s.k === 'bar') g.roundRect(-0.52 * u, -0.17 * u, 1.04 * u, 0.34 * u, 20); else g.arc(0, 0, 0.25 * u, 0, TAU); g.fill(); g.stroke(); g.restore(); }
  // Print grain, so flat colour does not look like flat colour.
  g.globalAlpha = 0.05; for (let i = 0; i < 26000; i++) { g.fillStyle = rng() < 0.5 ? '#000' : '#fff'; g.fillRect(rng() * W, rng() * H, 2.5, 2.5); } g.globalAlpha = 1;
  return tex(c);
}
function layoutLamps(L) {
  lampSpots.length = 0; const add = (id, k, x, y, col, rot = 0) => lampSpots.push({ id, k, x, y, col, rot });
  L.lanes.forEach(([x, y], i) => add('lane' + i, 'dot', x, y, '#ffd27a')); for (const s of [-1, 1]) { const q = s < 0 ? 'L' : 'R'; add('orbit' + q, 'arrow', 4.44 * s, 2.0, '#ffe7b0'); add('ramp' + q, 'arrow', 2.27 * s, 1.62, '#ff6a35', -0.09 * s); add('ramp2' + q, 'arrow', 2.2 * s, 0.98, '#ff6a35', -0.09 * s); }
  add('well', 'arrow', 0, 2.25, '#7ff2f2'); add('well2', 'arrow', 0, 1.6, '#7ff2f2'); L.drops.forEach((d, i) => add('drop' + i, 'dot', d.cx + d.nx * 0.55, d.cy + d.ny * 0.55, '#ffb52e')); L.arms.forEach((d, i) => add('arm' + i, 'dot', d.cx + d.nx * 0.55, d.cy + d.ny * 0.55, '#ffb52e'));
  [-0.75, 0, 0.75].forEach((x, i) => add('warp' + i, 'dot', x, -3.82 - Math.abs(x) * 0.12, '#ff6a35')); [-1.2, -0.6, 0, 0.6, 1.2].forEach((x, i) => add('mult' + (i + 2), 'dot', x, -6.75 - (1.2 - Math.abs(x)) * 0.16, '#ffe7b0')); add('save', 'bar', 0, -7.62, '#ff4a2a'); add('kick', 'dot', -4.6, -7.15, '#7ff2f2');
  [-1.05, -0.35, 0.35].forEach((x, i) => add('w' + i, 'dot', x, -2.86, '#ff9ac6')); add('w3', 'dot', 1.05, -2.86, '#ff2f86');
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

export { THREE, TOUCH, LITE, $, boot, CALM, COL, HOSTILE, hdr, renderer, scene, camera, root, V, SUN, sun, ballLight, flashA, flashB, deckLight, NOISE, buildSpace, planet, ring, stars, rocks, mk, tex, normalFrom, paintHull, paintLivery, paintPlayfield, layoutLamps, lampSpots, tmpM, tmpQ, tmpE, tmpV, tmpS, tmpC, at, slab, poly, Batch, sweep, circleProf, flipperShape };
