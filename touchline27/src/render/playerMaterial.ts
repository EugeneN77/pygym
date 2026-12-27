import * as THREE from 'three';
import { BONES } from '../anim/skeleton';
import type { PlayerTextures } from './textures';

/** Values every player material shares. */
export interface PlayerUniforms {
  uPose: { value: THREE.DataTexture };
  uLooks: { value: THREE.DataTexture };
  uSkin: { value: THREE.DataArrayTexture };
  uCloth: { value: THREE.Texture };
  uBoots: { value: THREE.Texture };
  uHair: { value: THREE.Texture };
}

/** Texels in one row of a delta texture. */
export const DELTA_WIDTH = 1024;

export function playerUniforms(pose: THREE.DataTexture, looks: THREE.DataTexture, t: PlayerTextures): PlayerUniforms {
  return {
    uPose: { value: pose }, uLooks: { value: looks },
    uSkin: { value: t.skin }, uCloth: { value: t.cloth }, uBoots: { value: t.boots }, uHair: { value: t.hair },
  };
}

/**
 * Bends one shared mesh into any player: add the build's offset, then blend up to four bones.
 *
 * `who` holds the player's row in the pose texture and how far a detail change has got:
 * 2 is solid, 0 to 1 is fading in, -1 to -2 is fading out.
 */
const SKINNING = /* glsl */`
  uniform highp sampler2D uPose, uDelta, uLooks;
  uniform int uVertices;
  attribute float part;
  attribute vec2 kitUv, who;
  attribute vec4 bones, weights;

  vec4 tlLook, tlHair;

  void tlSkin(out vec3 place, out vec3 facing) {
    int row = int(who.x + 0.5);
    tlLook = texelFetch(uLooks, ivec2(0, row), 0);
    tlHair = texelFetch(uLooks, ivec2(1, row), 0);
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
    vec4 v = vec4(position + delta.xyz, 1.0);
    place = vec3(dot(r0, v), dot(r1, v), dot(r2, v));

    vec2 o = vec2(mod(delta.w, 4096.0), floor(delta.w / 4096.0)) / 4095.0 * 2.0 - 1.0;
    vec3 n = vec3(o, 1.0 - abs(o.x) - abs(o.y));
    if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
    facing = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));

    // Shaved heads: fold the hair away to nothing.
    if (part > 4.5 && part < 5.5 && tlHair.w > 0.5) place = vec3(0.0, -50.0, 0.0);
  }
`;

const VARYINGS = /* glsl */`
  varying vec4 vSurface; // texture position, then kit position
  flat varying float vPart, vFade;
  flat varying vec4 vLook; // build, team, number, skin
  flat varying vec3 vHair;
`;

const FADE = /* glsl */`
  float tlGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vFade < 0.0 ? tlGrain < -vFade - 1.0 : tlGrain >= vFade) discard;
`;

const SURFACE = /* glsl */`
  int tlPart = int(vPart + 0.5);
  vec2 tlUv = vSurface.xy;
  if (tlPart == 0) diffuseColor.rgb = texture(uSkin, vec3(tlUv, vLook.w)).rgb;
  else if (tlPart == 5) {
    vec4 strand = texture2D(uHair, tlUv);
    if (strand.a < 0.4) discard;
    diffuseColor.rgb = vHair * (0.35 + 1.3 * strand.g);
  }
  else if (tlPart == 4) diffuseColor.rgb = texture2D(uBoots, tlUv).rgb * 0.5;
  else if (tlPart == 6) diffuseColor.rgb = vec3(0.8);
  else if (tlPart == 2) diffuseColor.rgb = vLook.y < 0.5 ? vec3(0.8) : vec3(0.02);
  else diffuseColor.rgb = vLook.y < 0.5 ? vec3(0.004, 0.19, 0.044) : vec3(0.008);
`;

export interface LevelUniforms { uDelta: { value: THREE.DataTexture }; uVertices: { value: number } }

/** Before the first use, `source` must contain `find`: a silent miss would draw every player in a heap. */
function put(source: string, find: string, text: string): string {
  if (!source.includes(find)) throw new Error(`Shader has no ${find}`);
  return source.replace(find, text);
}

export function createPlayerMaterial(shared: PlayerUniforms, level: LevelUniforms): { surface: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const surface = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  surface.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, level);
    let v = put(shader.vertexShader, '#include <common>', `#include <common>\n${SKINNING}${VARYINGS}`);
    v = put(v, '#include <beginnormal_vertex>', /* glsl */`
      vec3 tlPlace, objectNormal;
      tlSkin(tlPlace, objectNormal);
      vSurface = vec4(uv.x, 1.0 - uv.y, kitUv); vPart = part; vFade = who.y; vLook = tlLook; vHair = tlHair.rgb;`);
    shader.vertexShader = put(v, '#include <begin_vertex>', 'vec3 transformed = tlPlace;');
    let f = put(shader.fragmentShader, '#include <common>', /* glsl */`#include <common>
      uniform highp sampler2DArray uSkin;
      uniform sampler2D uCloth, uBoots, uHair;
      ${VARYINGS}`);
    f = put(f, '#include <map_fragment>', FADE + SURFACE);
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
