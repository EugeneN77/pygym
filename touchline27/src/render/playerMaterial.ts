import * as THREE from 'three';
import { HAIR_PICTURES } from '../anim/playerPack';
import { BONES } from '../anim/skeleton';
import { TONES, tintOf } from '../config/tones';
import { NUMBERS, SHIRT } from './kits';
import { put } from './shader';
import type { PlayerTextures } from './textures';

/** Values every player material shares. */
export interface PlayerUniforms {
  uPose: { value: THREE.DataTexture };
  uLooks: { value: THREE.DataTexture };
  uSkin: { value: THREE.DataArrayTexture };
  uCloth: { value: THREE.Texture };
  uBoots: { value: THREE.Texture };
  /** Ten hairstyles and the scrum cap, as `PlayerTextures` has them. */
  uHair: { value: THREE.DataArrayTexture };
  uFace: { value: THREE.Texture };
  uKit: { value: THREE.DataArrayTexture };
  uNumbers: { value: THREE.Texture };
  uDirt: { value: THREE.Texture };
  uNumberColour: { value: THREE.Color[] };
  uCaps: { value: THREE.Color[] };
  /** Where tape goes on the average body, on its right side: wrist and elbow, then both ends of two finger joints. */
  uTape: { value: THREE.Vector3[] };
  /** 0 fresh, 1 glistening. */
  uSweat: { value: number };
  /** 0 dry, 1 soaked. */
  uWet: { value: number };
}

/** Where socks end that have slipped or been pushed down, metres above the ground on the average body. */
const SOCKS = { half: 0.345, ankle: 0.215 };

/** Texels in one row of a delta texture. */
export const DELTA_WIDTH = 1024;

/** Black, white, red and blue scrum caps. */
const CAPS = [0x23262c, 0xdedfda, 0x9c1f26, 0x1d3f8a];

export function playerUniforms(pose: THREE.DataTexture, looks: THREE.DataTexture, t: PlayerTextures, tape: THREE.Vector3[]): PlayerUniforms {
  return {
    uPose: { value: pose }, uLooks: { value: looks },
    uSkin: { value: t.skin }, uCloth: { value: t.cloth }, uBoots: { value: t.boots }, uHair: { value: t.hair },
    uFace: { value: t.face }, uKit: { value: t.kit }, uNumbers: { value: t.numbers }, uDirt: { value: t.dirt },
    uNumberColour: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uCaps: { value: CAPS.map(c => new THREE.Color(c)) }, uTape: { value: tape },
    uSweat: { value: 0.35 }, uWet: { value: 0 },
  };
}

/**
 * Bends one shared mesh into any player: add the offsets of the build and of the head, then blend up to four bones.
 *
 * `who` holds the player's row in the pose texture and how far a detail change has got:
 * 2 is solid, 0 to 1 is fading in, -1 to -2 is fading out.
 */
const SKINNING = /* glsl */`
  uniform highp sampler2D uPose, uDelta, uHeads, uLooks;
  uniform int uVertices, uHeadWidth;
  attribute float part, headAt;
  attribute vec2 kitUv, who;
  attribute vec4 bones, weights;

  vec4 tlLook, tlHair, tlExtra, tlWear, tlGear, tlBody;

  void tlSkin(out vec3 place, out vec3 facing) {
    int row = int(who.x + 0.5);
    tlLook = texelFetch(uLooks, ivec2(0, row), 0);
    tlHair = texelFetch(uLooks, ivec2(1, row), 0);
    tlExtra = texelFetch(uLooks, ivec2(2, row), 0);
    tlWear = texelFetch(uLooks, ivec2(3, row), 0);
    tlGear = texelFetch(uLooks, ivec2(4, row), 0);
    int k = int(tlLook.x + 0.5) * uVertices + gl_VertexID;
    vec4 delta = texelFetch(uDelta, ivec2(k % ${DELTA_WIDTH}, k / ${DELTA_WIDTH}), 0);
    vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
    for (int j = 0; j < 4; j++) {
      float w = weights[j];
      if (w <= 0.0) continue;
      int b = int(bones[j] + 0.5) * 3;
      r0 += w * texelFetch(uPose, ivec2(b, row), 0);
      r1 += w * texelFetch(uPose, ivec2(b + 1, row), 0);
      r2 += w * texelFetch(uPose, ivec2(b + 2, row), 0);
    }
    vec3 bend = vec3(0.0);
    if (headAt < 65534.5) {
      int h = int(tlGear.x + 0.5) * uHeadWidth + int(headAt + 0.5);
      vec4 head = texelFetch(uHeads, ivec2(h % ${DELTA_WIDTH}, h / ${DELTA_WIDTH}), 0);
      delta.xyz += head.xyz; bend = (mod(floor(head.w / vec3(1.0, 256.0, 65536.0)), 256.0) - 128.0) / 100.0;
    }
    vec2 o = vec2(mod(delta.w, 4096.0), floor(delta.w / 4096.0)) / 4095.0 * 2.0 - 1.0;
    vec3 n = vec3(o, 1.0 - abs(o.x) - abs(o.y));
    if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
    n = normalize(n + bend);
    vec4 v = vec4(position + delta.xyz, 1.0);
    if (part > 2.5 && part < 3.5 && tlGear.z > 0.5) {
      // Socks pushed down: what was sock above the fold closes on the leg, and the fold stands off it.
      float up = position.y - (tlGear.z > 1.5 ? ${SOCKS.ankle} : ${SOCKS.half});
      v.xyz += n * (up > 0.0 ? -0.0055 : 0.006 * smoothstep(-0.09, -0.02, up));
    }
    place = vec3(dot(r0, v), dot(r1, v), dot(r2, v));
    tlBody = vec4(position, -n.z);
    facing = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));

    // Shaved heads: fold the hair away to nothing.
    if (part > 4.5 && part < 5.5 && tlHair.w > 0.5 && tlGear.w < 0.5) place = vec3(0.0, -50.0, 0.0);
  }
`;

const VARYINGS = /* glsl */`
  varying vec4 vSurface; // texture position, then kit position
  flat varying float vPart, vFade;
  flat varying vec4 vLook; // build, team, number, skin
  flat varying vec4 vHair; // colour, then 1 if shaved
  flat varying vec4 vExtra; // beard, with 2 more if it only goes round the mouth, then boot colour
  flat varying vec4 vGear; // head, tape, socks, scrum cap
  flat varying vec4 vWear; // dirt in front, behind and on the knees, sweat
  varying vec4 vBody; // place on the body at rest, metres, and how far this spot looks forwards
`;

const FADE = /* glsl */`
  float tlGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vFade < 0.0 ? tlGrain < -vFade - 1.0 : tlGrain >= vFade) discard;
`;

const SURFACE_PARS = /* glsl */`
  uniform highp sampler2DArray uSkin, uKit, uHair;
  // For each skin tone what to multiply the painted skin by, and which of them it is.
  const vec4 tlTones[${TONES.length}] = vec4[](${TONES.map((t, i) => `vec4(${[...tintOf(i), t.layer].map(v => v.toFixed(4)).join()})`).join()});
  vec3 tlSkin(vec2 at, float level) { vec4 tone = tlTones[int(vLook.w + 0.5)]; return min((level < 0.0 ? texture(uSkin, vec3(at, tone.w)) : textureLod(uSkin, vec3(at, tone.w), level)).rgb * tone.rgb, 1.0); }
  uniform sampler2D uCloth, uBoots, uFace, uNumbers, uDirt;
  uniform vec3 uNumberColour[3], uCaps[4], uTape[6];
  uniform float uSweat, uWet, uPicture;
  float tlRough, tlFlesh = 0.0, tlShade = 1.0, tlRaised = 0.0;
  vec3 tlFold = vec3(0.0, 0.0, 1.0);

  /** How much of a printed number covers this spot. p runs 0 to 1 across the number. */
  float tlNumber(vec2 p, float n) {
    if (n < 0.5 || p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0) return 0.0;
    float i = n - 1.0;
    vec2 cell = vec2(mod(i, ${NUMBERS.across}.0), floor(i / ${NUMBERS.across}.0));
    float ink = texture2D(uNumbers, (cell + vec2(p.x, 1.0 - p.y)) / vec2(${NUMBERS.across}.0, ${NUMBERS.down}.0)).r;
    float w = clamp(fwidth(ink), 0.05, 0.5);
    return smoothstep(0.5 - w, 0.5 + w, ink);
  }
  /** 1 on a band round the limb from a to b, between two shares of its length. */
  float tlBand(vec3 p, vec3 a, vec3 b, float from, float to, float reach) {
    vec3 d = b - a; float t = dot(p - a, d) / dot(d, d), w = max(fwidth(t), 0.004);
    return smoothstep(from - w, from + w, t) * smoothstep(to + w, to - w, t) * step(length(p - a - d * t), reach);
  }
  /** Bends the normal by a texture laid along uv. */
  vec3 tlBend(vec3 n, vec3 bend, vec2 uv) {
    vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
    vec2 ux = dFdx(uv), uy = dFdy(uv);
    vec3 a = cross(py, n), b = cross(n, px);
    vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
    float big = max(dot(t, t), dot(s, s));
    return big <= 0.0 ? n : normalize((t * bend.x + s * bend.y) * -inversesqrt(big) * (gl_FrontFacing ? 1.0 : -1.0) + n * bend.z);
  }
  /** Bends the normal over padding of this height, metres. */
  vec3 tlPad(vec3 n, float high) {
    vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), a = cross(py, n), b = cross(n, px); float det = dot(px, a) * (gl_FrontFacing ? 1.0 : -1.0);
    return normalize(abs(det) * n + sign(det) * (dFdx(high) * a + dFdy(high) * b));
  }
`;

const SURFACE = /* glsl */`
  int tlPart = int(vPart + 0.5);
  vec2 tlUv = vSurface.xy, tlKit = vSurface.zw;
  float tlSweat = max(uSweat, vWear.w);
  // Seen from the front or the back, as mud lands there. Both sides have a pattern of their own.
  vec4 tlGrime = texture2D(uDirt, vBody.xy * vec2(1.1, 0.9) + (vBody.w > 0.0 ? 0.0 : 0.43) + vLook.z * 0.17);
  if (tlPart == 0) {
    vec3 skin = tlSkin(tlUv, -1.0), grows = texture2D(uFace, tlUv).rgb;
    skin = mix(skin, vHair.rgb * 0.7, grows.r * 0.82);
    float beard = vExtra.x > 1.5 ? (vExtra.x - 2.0) * mix(0.3, 1.0, smoothstep(0.037, 0.028, abs(vBody.x))) : vExtra.x;
    skin = mix(skin, skin * 0.35 + vHair.rgb * 0.25, grows.g * beard);
    skin = mix(skin, skin * 0.28 + vHair.rgb * 0.45 + 0.01, grows.b * (vHair.w > 0.5 ? 0.35 : 1.0));
    diffuseColor.rgb = skin * (1.0 - 0.12 * uWet);
    tlRough = mix(0.55, 0.35, max(tlSweat, uWet)); tlFlesh = 1.0;
    if (vGear.y > 0.5) {
      // Tape on the wrists, both thighs, one knee and two fingers.
      int bits = int(vGear.y + 0.5); vec3 p = vec3(abs(vBody.x), vBody.yz); float tape = 0.0, side = mod(vLook.z, 2.0) * 2.0 - 1.0, w = max(fwidth(vBody.y), 0.001);
      if ((bits & 1) != 0) tape = tlBand(p, uTape[0], uTape[1], 0.05, 0.27, 0.07);
      if ((bits & 2) != 0) tape = max(tape, smoothstep(0.685 - w, 0.685 + w, p.y) * smoothstep(0.765 + w, 0.765 - w, p.y) * step(p.x, 0.32));
      if ((bits & 4) != 0 && vBody.x * side > 0.0) tape = max(tape, smoothstep(0.505 - w, 0.505 + w, p.y) * smoothstep(0.655 + w, 0.655 - w, p.y) * step(p.x, 0.32));
      if ((bits & 8) != 0 && vBody.x * side > 0.0) tape = max(tape, max(tlBand(p, uTape[2], uTape[3], 0.2, 0.85, 0.02), tlBand(p, uTape[4], uTape[5], 0.2, 0.85, 0.02)));
      float weave = 0.9 + 0.1 * sin(vBody.y * 900.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.72, 0.70, 0.66), vec3(0.05), step(2.5, mod(vLook.z, 4.0))) * weave, tape); tlRough = mix(tlRough, 0.85, tape); tlFlesh *= 1.0 - tape;
    }
  }
  else if (tlPart == 5) {
    vec2 strand = texture(uHair, vec3(tlUv, uPicture)).rg;
    if (strand.g < 0.4) discard;
    bool cap = vGear.w > 0.5;
    if (cap && uPicture > ${HAIR_PICTURES - 1.5}) tlRaised = strand.r * 0.012;
    diffuseColor.rgb = (cap ? uCaps[int(vGear.w - 0.5)] : vHair.rgb) * (0.35 + 1.6 * strand.r * strand.r);
    tlRough = mix(cap ? 0.8 : 0.6, 0.35, uWet);
  }
  else if (tlPart == 4) {
    float grey = texture2D(uBoots, tlUv).r;
    diffuseColor.rgb = mix(vec3(0.03), vExtra.yzw, smoothstep(0.2, 0.75, grey)) * (0.55 + 0.6 * grey);
    tlRough = 0.4;
  }
  else if (tlPart == 6) {
    // Iris and pupil, with the white shaded by the lids.
    float r = length(tlUv - 0.5) * 2.0;
    vec3 iris = mix(vec3(0.09, 0.045, 0.02), vec3(0.12, 0.16, 0.17), step(0.5, fract(vLook.z * 0.37)) * step(4.5, vLook.w));
    vec3 eye = mix(iris * (0.7 + r), vec3(0.42, 0.40, 0.38), smoothstep(0.40, 0.46, r));
    diffuseColor.rgb = mix(vec3(0.004), eye, smoothstep(0.15, 0.2, r));
    tlRough = 0.12; tlShade = 0.55;
  }
  else {
    vec3 cloth = texture(uKit, vec3(tlKit.x, 1.0 - tlKit.y, vLook.y)).rgb;
    // The big number on the back, in metres on the average player.
    if (tlPart == 1) {
      vec2 m = vec2((tlKit.x - 0.75) / ${SHIRT.across.toFixed(5)}, (tlKit.y - ${SHIRT.row.toFixed(2)}) / ${SHIRT.up.toFixed(5)} + ${SHIRT.bottom.toFixed(3)});
      cloth = mix(cloth, uNumberColour[int(vLook.y + 0.5)], tlNumber(vec2(m.x / 0.24 + 0.5, (m.y - 1.18) / 0.33), vLook.z));
    }
    if (tlPart == 3 && vGear.z > 0.5) {
      // Pushed down: bare leg above a thick fold.
      float top = vGear.z > 1.5 ? ${SOCKS.ankle} : ${SOCKS.half}, w = max(fwidth(vBody.y), 0.002), above = smoothstep(top - w, top + w, vBody.y);
      vec3 leg = tlSkin(vec2(0.5), 9.0);
      cloth *= 1.0 - 0.45 * exp(-pow((vBody.y - top + 0.035) / 0.006, 2.0)) - 0.35 * exp(-pow((vBody.y - top + 0.062) / 0.008, 2.0));
      cloth = mix(cloth, leg * (1.0 - 0.4 * exp((top - vBody.y) / 0.012)), above); tlFlesh = above;
    }
    if (tlPart != 3) {
      vec3 fold = texture2D(uCloth, tlUv).rgb;
      tlFold.xy = (fold.rg * 2.0 - 1.0) * vec2(1.0, -1.0) * 0.8;
      tlFold.z = sqrt(max(0.1, 1.0 - dot(tlFold.xy, tlFold.xy)));
      tlShade = fold.b;
    }
    // Cloth goes dark where it sticks: down the chest and the spine, and under the arms.
    float damp = 0.0;
    if (tlPart == 1 && vWear.w > 0.3) {
      vec2 spine = vec2(vBody.x / 0.11, (vBody.y - 1.32) / 0.2), pit = vec2((abs(vBody.x) - 0.19) / 0.07, (vBody.y - 1.3) / 0.13);
      damp = smoothstep(0.25, 0.75, (exp(-dot(spine, spine)) + exp(-dot(pit, pit))) * (0.5 + tlGrime.b) * smoothstep(0.3, 1.0, vWear.w));
    }
    damp = max(damp, uWet);
    diffuseColor.rgb = cloth * mix(1.0, 0.75, damp);
    tlRough = mix(0.85, 0.45, damp);
  }
  if (tlPart != 6 && vWear.x + vWear.y + vWear.z > 0.005) {
    // Belly, chest, thighs and forearms get most of it, the face next to none. Boots and socks have some of everything.
    float ahead = smoothstep(-0.25, 0.35, vBody.w), high = 1.0 - 0.75 * smoothstep(1.45, 1.62, vBody.y), feet = smoothstep(0.42, 0.05, vBody.y);
    vec2 knee = vec2((abs(vBody.x) - 0.17) / 0.09, (vBody.y - 0.5) / 0.1);
    float dirt = mix(vWear.y, vWear.x, ahead) * high * (1.0 - 0.6 * feet);
    dirt = max(dirt, min(1.0, vWear.z * 1.5) * ahead * exp(-dot(knee, knee))); dirt = max(dirt, 0.8 * feet * max(vWear.z, 0.6 * max(vWear.x, vWear.y)));
    float smear = texture2D(uDirt, vBody.xy * vec2(6.0, 2.3) + 0.31).r, much = tlGrime.r * 0.62 + smear * 0.38;
    float cover = smoothstep(0.86 - 0.8 * dirt, 1.08 - 0.62 * dirt, much) * step(0.01, dirt) * (0.5 + 0.25 * dirt);
    // Grass and earth from a dry pitch, mud from a wet one.
    vec3 stain = mix(mix(vec3(0.060, 0.078, 0.022), vec3(0.150, 0.105, 0.058), smoothstep(0.35, 0.65, tlGrime.g)), vec3(0.082, 0.052, 0.028), uWet);
    diffuseColor.rgb = mix(diffuseColor.rgb, stain * (0.7 + 0.6 * smear), cover);
    tlRough = mix(tlRough, mix(0.95, 0.4, uWet), cover); tlFlesh *= 1.0 - cover;
  }
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.35;
`;

/** Light creeps a little way round skin, and reddens as it does. */
const FLESH = /* glsl */`
  void tlDirect(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
    RE_Direct_Physical(light, p, n, v, cn, m, r);
    if (tlFlesh > 0.0) {
      float d = dot(n, light.direction), wrapped = saturate((d + 0.25) / 1.25) - saturate(d);
      r.directDiffuse += max(wrapped, 0.0) * light.color * m.diffuseContribution * vec3(1.0, 0.32, 0.2) * RECIPROCAL_PI;
    }
  }
  #undef RE_Direct
  #define RE_Direct tlDirect
`;

export interface LevelUniforms { uDelta: { value: THREE.DataTexture }; uVertices: { value: number }; uHeads: { value: THREE.DataTexture }; /** Vertices that differ from head to head. */ uHeadWidth: { value: number }; /** Layer of `uHair`. */ uPicture: { value: number } }

export function createPlayerMaterial(shared: PlayerUniforms, level: LevelUniforms): { surface: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const surface = new THREE.MeshStandardMaterial({ metalness: 0, side: THREE.DoubleSide });
  surface.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, level);
    let v = put(shader.vertexShader, '#include <common>', `#include <common>\n${SKINNING}${VARYINGS}`);
    v = put(v, '#include <beginnormal_vertex>', /* glsl */`
      vec3 tlPlace, objectNormal;
      tlSkin(tlPlace, objectNormal);
      vSurface = vec4(uv.x, 1.0 - uv.y, kitUv); vPart = part; vFade = who.y; vLook = tlLook; vHair = tlHair; vExtra = tlExtra; vWear = tlWear; vGear = tlGear; vBody = tlBody;`);
    shader.vertexShader = put(v, '#include <begin_vertex>', 'vec3 transformed = tlPlace;');
    let f = put(shader.fragmentShader, '#include <common>', `#include <common>\n${VARYINGS}${SURFACE_PARS}`);
    f = put(f, '#include <map_fragment>', FADE + SURFACE);
    f = put(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = tlRough;');
    f = put(f, '#include <normal_fragment_maps>', 'normal = tlPad(tlBend(normal, tlFold, tlUv), tlRaised);');
    f = put(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${FLESH}`);
    f = put(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tlShade; reflectedLight.indirectSpecular *= tlShade; reflectedLight.directDiffuse *= mix(1.0, tlShade, 0.5);');
    shader.fragmentShader = f;
  };
  surface.customProgramCacheKey = () => 'player';

  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uPose: shared.uPose, uLooks: shared.uLooks }, level);
    const v = put(shader.vertexShader, '#include <common>', `#include <common>\n${SKINNING}`);
    shader.vertexShader = put(v, '#include <begin_vertex>', /* glsl */`
      vec3 transformed, tlFacing;
      tlSkin(transformed, tlFacing);
      if (who.y < 0.0) transformed = vec3(0.0, -50.0, 0.0);`);
  };
  depth.customProgramCacheKey = () => 'player depth';
  return { surface, depth };
}

/** Texels in one row of the pose texture. */
export const POSE_WIDTH = BONES.length * 3;
