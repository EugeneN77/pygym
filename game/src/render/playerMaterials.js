// One shared shader for skin, shirt, shorts, socks, boots and eyes; one for hair, beards and scrum caps.
import * as THREE from 'three';

const SKIN_VERT = /* glsl */`
in vec4 aBi, aBw; in vec4 iA;
uniform highp sampler2D uBones;
mat4 boneAt(float b) { int x = int(b + .5) * 3, y = int(iA.x + .5);
  vec4 r0 = texelFetch(uBones, ivec2(x, y), 0), r1 = texelFetch(uBones, ivec2(x + 1, y), 0), r2 = texelFetch(uBones, ivec2(x + 2, y), 0);
  return mat4(r0.x, r1.x, r2.x, 0., r0.y, r1.y, r2.y, 0., r0.z, r1.z, r2.z, 0., r0.w, r1.w, r2.w, 1.); }
mat4 skinM() { return boneAt(aBi.x) * aBw.x + boneAt(aBi.y) * aBw.y + boneAt(aBi.z) * aBw.z + boneAt(aBi.w) * aBw.w; }
`;
const HAIR_VERT = SKIN_VERT.replace('in vec4 aBi, aBw; ', 'in float aSpine; ').replace(/mat4 skinM.*\n/, 'mat4 skinM() { return boneAt(5.) * (1. - aSpine) + boneAt(3.) * aSpine; }\n');

const wrapSSS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'vec3 irradiance = dotNL * directLight.color;',
  `float rawNL = dot(geometryNormal, directLight.direction);
	vec3 irradiance = mix(vec3(dotNL), saturate((vec3(rawNL) + vec3(.34, .12, .06)) / vec3(1.34, 1.12, 1.06)), gSSS) * directLight.color;`);
if (!wrapSSS.includes('gSSS')) console.warn('three.js lighting chunk changed: skin scattering disabled');

export function playerMaterials(assets, noise, bones, quality) {
  const common = { uBones: { value: bones }, uNoise: { value: noise } };
  const body = (kit, overlay, numbers) => {
    const m = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, envMapIntensity: 1 });
    const c = h => ({ value: new THREE.Color(h) });
    const u = { ...common, uSkins: { value: assets.skinTex }, uKit: { value: overlay }, uNum: { value: numbers }, uMain: c(kit.main), uSecond: c(kit.second || kit.main), uTrim: c(kit.trim), uNumCol: c(kit.num),
      uShorts: c(kit.shorts), uSocks: c(kit.socks), uSockTop: c(kit.sockTop), uHoops: { value: kit.style === 'hoops' ? 1 : 0 } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${SKIN_VERT}
in vec4 aAux, aMask; in vec3 aRest; in vec4 iTint, iBoot, iHair;
out vec4 vAux; out vec4 vMask; out vec3 vRest; out vec2 vSkinUv; flat out vec4 fA, fTint, fBoot, fHair; mat4 gSkin;`)
        .replace('#include <beginnormal_vertex>', 'gSkin = skinM(); vec3 objectNormal = mat3(gSkin) * normal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = (gSkin * vec4(position, 1.)).xyz; vAux = vec4(aAux.xyz, normal.z); vMask = aMask; vRest = aRest; vSkinUv = uv; fA = iA; fTint = iTint; fBoot = iBoot; fHair = iHair;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler2DArray uSkins; uniform sampler2D uKit, uNum, uNoise; uniform vec3 uMain, uSecond, uTrim, uNumCol, uShorts, uSocks, uSockTop; uniform float uHoops;
in vec4 vAux; in vec4 vMask; in vec3 vRest; in vec2 vSkinUv; flat in vec4 fA, fTint, fBoot, fHair;
float gRough, gSSS, gBump; vec2 gBumpUv;
vec3 bump(vec3 n, vec3 p, vec2 q, float k) {
  vec2 dx = dFdx(q), dy = dFdy(q); float h = texture(uNoise, q).r;
  float hx = (texture(uNoise, q + dx).r - h) * k, hy = (texture(uNoise, q + dy).r - h) * k;
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1);
  return normalize(abs(d) * n - sign(d) * (hx * r1 + hy * r2)); }`)
        .replace('#include <map_fragment>', /* glsl */`
int part = int(vAux.x + .5); float t = vAux.y / 127., back = step(vAux.w, 0.); gRough = .82; gSSS = 0.; gBump = 0.; gBumpUv = vRest.xy * vec2(1.5, 2.1) + back * .37 + fBoot.w;
vec3 col = uMain; vec4 nz = texture(uNoise, vRest.xy * 3. + fBoot.w);
if (part == 0) {
  vec3 sk = texture(uSkins, vec3(vSkinUv.x, 1. - vSkinUv.y, fA.y)).rgb * fTint.rgb;
  vec4 st = texture(uNoise, vSkinUv * 26.); float strand = .55 + .45 * st.b;
  float scalp = vMask.x * fHair.w; sk = mix(sk, fHair.rgb * .55 + sk * .12, scalp * strand * .85);
  float ba = fA.w == 1. ? .24 : fA.w == 2. ? .42 : fA.w == 3. ? .6 : fA.w == 4. ? .62 * smoothstep(1.565, 1.579, vRest.y) : 0.;
  sk = mix(sk, fHair.rgb * .5 + sk * .15, smoothstep(.05, .95, vMask.y) * ba * strand);
  sk *= mix(vec3(1.), vec3(1.05, .82, .8), vMask.z * .5);
  sk *= .93 + .14 * nz.g; col = sk; gSSS = 1. - scalp; gRough = mix(.58, .40, smoothstep(.45, .7, nz.g)) + scalp * .25; }
else if (part == 1) {
  float sleeve = step(1., t);
  vec3 b = uMain;
  if (uHoops > .5) { float h = sleeve > .5 ? (t - 1.) * 2.05 + .1 : (vRest.y - .9) / .098; float w = fwidth(h); b = mix(uMain, uSecond, smoothstep(.5 - w, .5 + w, abs(fract(h * .5) * 2. - 1.))); }
  vec2 q = vec2(back > .5 ? .5 - vRest.x : .5 + vRest.x, clamp((vRest.y - .78) / 1., 0., 1.));
  vec4 k = texture(uKit, vec2((clamp(q.x, .002, .998) + back) * .5, q.y)); b = k.rgb + b * (1. - k.a);
  vec2 d = vec2((.165 - vRest.x) / .33, (vRest.y - 1.065) / .33);
  if (back > .5 && sleeve < .5 && all(greaterThan(d, vec2(.005))) && all(lessThan(d, vec2(.995)))) {
    vec2 cell = vec2(mod(fA.z, 4.), 3. - floor(fA.z / 4.)); float a = textureGrad(uNum, (cell + d) / 4., dFdx(d) / 4., dFdy(d) / 4.).r;
    if (uHoops > .5) b = mix(b, uSecond, .0); b = mix(b, uNumCol, smoothstep(.3, .7, a)); }
  b = mix(b, uTrim, step(.965, t) * (1. - sleeve) * step(abs(vRest.x), .105)); b = mix(b, uTrim, step(1.925, t));
  col = b * (.95 + .1 * nz.g); gBump = mix(.0035, .0075, smoothstep(1.32, 1.05, vRest.y)) * (1. - sleeve * .4); gRough = .74; }
else if (part == 2) { col = uShorts * (.95 + .1 * nz.g); float sd = abs(vRest.x) - .172 - t * .036; col = mix(col, uTrim, smoothstep(0., .006, sd) * step(abs(vAux.w), .45) * .9); gBump = .007; gRough = .76; gBumpUv = vRest.xy * vec2(3.1, 1.7) + fBoot.w; }
else if (part == 3) { float r = .95 + .07 * step(.5, fract(vRest.x * 160.)); col = mix(uSocks, uSockTop, step(t, .1) + step(abs(t - .19), .022)) * r; gBump = .004; gRough = .88; }
else if (part == 4) { col = fBoot.rgb; float sole = step(t, .16); col = mix(col, vec3(.05), sole); float str = step(abs(fract((vRest.z + t * .05) * 40.) - .5), .15) * step(.25, t) * step(t, .55) * step(abs(vRest.z - .02 + t * .05), .036) * step(abs(vAux.w), .75); col = mix(col, dot(fBoot.rgb, vec3(.33)) > .4 ? vec3(.04) : vec3(.9), str); gRough = .38; }
else { vec2 e = vec2((fTint.w + clamp(vSkinUv.x, .01, .99)) / 8., (880. + (1. - clamp(vSkinUv.y, .01, .99)) * 128.) / 1024.); col = texture(uSkins, vec3(e, 0.)).rgb * .85; gRough = .12; }
diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', quality.fabric ? 'if (gBump > 0.) normal = bump(normal, -vViewPosition, gBumpUv, gBump);' : '')
        .replace('#include <lights_physical_pars_fragment>', wrapSSS)
        .replace('#include <aomap_fragment>', `{ float ao = mix(1., vAux.z / 255., .9); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= mix(1., ao, .35);
  if (part == 1 || part == 2) reflectedLight.directDiffuse += diffuseColor.rgb * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.) * .06; }`);
    };
    m.customProgramCacheKey = () => 'player-body' + quality.fabric;
    return m;
  };

  const hair = new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: !!quality.msaa });
  hair.onBeforeCompile = s => {
    Object.assign(s.uniforms, common, { uHairTex: { value: assets.hairTex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${HAIR_VERT}
in vec4 aKind, iHair, iBoot; out vec2 vHuv; out vec4 vKind; out vec3 vHp; flat out vec4 fHair, fCap; flat out float fB; mat4 gSkin;`)
      .replace('#include <beginnormal_vertex>', 'gSkin = skinM(); vec3 objectNormal = mat3(gSkin) * normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (gSkin * vec4(position, 1.)).xyz; vHuv = uv; vKind = aKind; vHp = position; fHair = iHair; fCap = iBoot; fB = iA.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uHairTex, uNoise; in vec2 vHuv; in vec4 vKind; in vec3 vHp; flat in vec4 fHair, fCap; flat in float fB; float gRough;`)
      .replace('#include <map_fragment>', /* glsl */`
int kind = int(vKind.x + .5); gRough = .5; float al = 1.;
if (kind == 0) { vec4 h = texture(uHairTex, vec2(vHuv.x, 1. - vHuv.y)); al = h.a * 1.25; diffuseColor.rgb = fHair.rgb * (.35 + 1.45 * h.r * h.r * 1.6); }
else if (kind == 1) { vec2 q = vHuv * 21. * vKind.w; vec4 n = texture(uNoise, q); float s = mix(n.b, n.a, .35), clump = texture(uNoise, q * .23).g;
  float dens = smoothstep(.05, .95, vKind.z); al = (s * .8 + clump * .5) * mix(.35, 1., dens) + dens * .45 - .42 - vKind.y * .72; al = smoothstep(.0, .3, al) * step(.02, vKind.z);
  diffuseColor.rgb = fHair.rgb * (.38 + .75 * vKind.y) * (.7 + .6 * s); gRough = .72; }
else { vec2 g = vHuv * vec2(8., 4.4); g.x += step(1., mod(g.y, 2.)) * .5; vec2 f = (fract(g) - .5) * 2.; float pad = 1. - smoothstep(.45, 1., pow(pow(abs(f.x), 3.) + pow(abs(f.y), 3.), .333)); diffuseColor.rgb = fCap.rgb * mix(.32, 1.05, pad); gRough = .62; }
diffuseColor.a = al;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (kind != 2) normal *= faceDirection;')
      .replace('#include <aomap_fragment>', 'if (kind == 1) { float a = .35 + .65 * vKind.y; reflectedLight.indirectDiffuse *= a; }');
  };
  hair.customProgramCacheKey = () => 'player-hair';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => { Object.assign(s.uniforms, common); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_VERT).replace('#include <begin_vertex>', 'vec3 transformed = (skinM() * vec4(position, 1.)).xyz;'); };
  depth.customProgramCacheKey = () => 'player-depth';
  return { body, hair, depth };
}
