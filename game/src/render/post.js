// The camera: renders the scene in high dynamic range, then adds lens blur behind the play, glare, a film-like tone curve,
// vignette and grain. Also lets the scene render below screen resolution when a phone needs it.
import * as THREE from 'three';

const VERT = 'out vec2 vU; void main() { vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = `uniform highp sampler2D uZ; uniform vec2 uNF; uniform vec4 uFocus;
float dist(vec2 u) { float z = texture(uZ, u).r * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float coc(float d) { return max(smoothstep(uFocus.x, uFocus.y, d), 1. - smoothstep(uFocus.z, uFocus.w, d)); }`;

export class Post {
  constructor(r, { samples = 4 } = {}) {
    this.r = r; const T = THREE.HalfFloatType, o = { type: T, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.c = new THREE.WebGLRenderTarget(4, 4, o); this.d = new THREE.WebGLRenderTarget(4, 4, o);
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const U = this.U = { uT: { value: this.main.texture }, uZ: { value: this.main.depthTexture }, uNF: { value: new THREE.Vector2(.2, 420) }, uFocus: { value: new THREE.Vector4(30, 90, .5, 1) }, uPx: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2() }, uB: { value: this.a.texture }, uG: { value: this.c.texture }, uTime: { value: 0 }, uBlur: { value: 1 }, uSoft: { value: 2 }, uGlare: { value: .05 }, uSat: { value: 1 }, uWarm: { value: new THREE.Color(1, 1, 1) }, uAR: { value: 1 }, toneMappingExposure: { value: 1 } };
    const mat = f => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: 'in vec2 vU; uniform sampler2D uT, uB, uG; uniform vec2 uPx, uDir; uniform float uTime, uSoft, uBlur, uGlare, uSat, uAR; uniform vec3 uWarm;\n' + DEPTH + f, depthTest: false, depthWrite: false, toneMapped: false });
    // quarter size: only what is out of focus, so sharp players leave no halo; alpha counts how much of it there was
    this.down = mat(`void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 u = vU + (vec2(i & 1, i >> 1) - .5) * uPx * 2.; float w = coc(dist(u)) + .0015; s += vec4(min(texture(uT, u).rgb, vec3(14.)) * w, w); } gl_FragColor = s * .25; }`);
    this.blur = mat(`void main() { vec4 s = texture(uB, vU) * .1964; s += (texture(uB, vU + uDir * 1.411) + texture(uB, vU - uDir * 1.411)) * .2969; s += (texture(uB, vU + uDir * 3.294) + texture(uB, vU - uDir * 3.294)) * .0945; s += (texture(uB, vU + uDir * 5.176) + texture(uB, vU - uDir * 5.176)) * .0104; gl_FragColor = s; }`);
    this.bright = mat(`void main() { vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 u = vU + vec2(i % 3 - 1, i / 3 - 1) * uPx * 3.; vec3 c = min(texture(uT, u).rgb, vec3(12.)); s += c * smoothstep(.7, 2.2, max(c.r, max(c.g, c.b))); } gl_FragColor = vec4(s / 9., 1.); }`);
    this.final = mat(`
#include <tonemapping_pars_fragment>
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  float k = coc(dist(vU)) * uBlur; vec3 c = texture(uT, vU).rgb;
  if (k > .01) { vec4 b = texture(uB, vU); vec3 far = b.rgb / max(b.a, 1e-4), s = c * 1.2; float w = 1.2; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + .4; vec2 u = vU + vec2(cos(a), sin(a)) * vec2(uPx.x, uPx.y) * uSoft * k; float q = step(.04, coc(dist(u))); s += texture(uT, u).rgb * q; w += q; } c = mix(c, s / w, smoothstep(0., .3, k)); c = mix(c, far, smoothstep(.45, 1., k)); }
  c += texture(uG, vU).rgb * uGlare;
  vec2 v = (vU - .5) * vec2(min(uAR, 1.4), 1.); c *= 1. - dot(v, v) * .42;                                   // light falls off towards the corners
  c *= uWarm; c = AgXToneMapping(c);
  float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c = pow(max(c, 0.), vec3(1.22)) * 1.24;             // AgX is flat by design: put the contrast back
  c += (vec3(.010, .012, .018)) * (1. - smoothstep(0., .25, l));                                                // blacks are never quite black through a lens
  vec3 o = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 391.) - .5; o += n * mix(.034, .012, sqrt(clamp(l, 0., 1.)));
  gl_FragColor = vec4(o, 1.); }`);
    this.ok = !!r.getContext().getExtension('EXT_color_buffer_float') || !!r.getContext().getExtension('EXT_color_buffer_half_float');
  }
  /** some phones cannot draw to these targets: then the scene goes straight to the screen */
  check() { const g = this.r.getContext(); for (const t of [this.main, this.a]) { if (!this.ok) break; this.r.setRenderTarget(t); this.r.clear(); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) this.ok = false; } this.r.setRenderTarget(null); return this.ok; }
  /** w, h: drawing-buffer pixels of the canvas; scale: share of them the scene is rendered at */
  setSize(w, h, scale) { const W = Math.max(8, Math.round(w * scale)), H = Math.max(8, Math.round(h * scale)); this.main.setSize(W, H); this.w = W; this.h = H; const q = (t, k) => t.setSize(Math.max(4, Math.ceil(W / k)), Math.max(4, Math.ceil(H / k))); const s = Math.max(2, Math.round(H / 200)); q(this.a, s); q(this.b, s); q(this.c, s * 3); q(this.d, s * 3); this.U.uAR.value = w / h; this.U.uSoft.value = Math.max(1.1, H / 420); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam, focus, dt) {
    const U = this.U, r = this.r, a = this.a, b = this.b, c = this.c, d = this.d; U.uTime.value = (U.uTime.value + dt) % 100; U.uNF.value.set(cam.near, cam.far); U.uFocus.value.set(focus[0], focus[1], focus[2], focus[3]); U.uBlur.value = focus[4]; U.toneMappingExposure.value = r.toneMappingExposure; const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.main); r.render(scene, cam); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    U.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.down, a); U.uB.value = a.texture; U.uDir.value.set(1 / a.width, 0); this.pass(this.blur, b); U.uB.value = b.texture; U.uDir.value.set(0, 1 / a.height); this.pass(this.blur, a);
    U.uPx.value.set(1 / c.width * .33, 1 / c.height * .33); this.pass(this.bright, c); U.uB.value = c.texture; U.uDir.value.set(1.6 / c.width, 0); this.pass(this.blur, d); U.uB.value = d.texture; U.uDir.value.set(0, 1.6 / c.height); this.pass(this.blur, c);
    U.uPx.value.set(1 / this.w, 1 / this.h); U.uB.value = a.texture; U.uG.value = c.texture; this.pass(this.final, null); r.shadowMap.autoUpdate = sh; r.toneMapping = tm;
  }
}
