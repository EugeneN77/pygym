import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Uniforms shared by reference between every world material, the water, the weather and
 * the volumetric pass: update once per frame and everything stays in agreement.
 */
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector4(1, 0, 0, 0) },        // xz direction, strength, gust 0..1
  uRain: { value: CONFIG.weather.rain },
  uWater: { value: 0 },                                   // flood surface height
  uCaustics: { value: CONFIG.water.caustics },
  uNoise: { value: null },
  uSkyVol: { value: null },                               // baked sky-visibility volume
  uVolMin: { value: new THREE.Vector3() }, uVolSize: { value: new THREE.Vector3(1, 1, 1) },
  uRainMap: { value: null }, uRainMat: { value: new THREE.Matrix4() },   // top-down depth map
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3(1, 1, 1) },
  uAmbient: { value: CONFIG.light.ambientIntensity },
  uRainDepth: { value: null },                            // same map without comparison, for landing heights
  uL: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },   // pooled fires: xyz, relative power
  uLC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
};

export const WORLD_GLSL = /* glsl */`
uniform float uTime; uniform vec4 uWind; uniform float uRain; uniform float uWater; uniform float uCaustics;
uniform sampler2D uNoise; uniform highp sampler3D uSkyVol; uniform vec3 uVolMin; uniform vec3 uVolSize;
uniform highp sampler2DShadow uRainMap; uniform mat4 uRainMat; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uAmbient;
// fraction of the sky dome reachable from a point (heightfield horizon test, baked)
float skyVis(vec3 p, vec3 n){ vec3 q=(p+n*1.1-uVolMin)/uVolSize; float v=texture(uSkyVol,clamp(q.xzy,.001,.999)).r;   // volume is stored x,z,height
  vec2 e=smoothstep(vec2(.5),vec2(.44),abs(q.xz-.5)); return mix(.72,v,e.x*e.y); }
// 1 where rain can fall on the point, 0 under vaults and canopy
float exposure(vec3 p){ vec4 q=uRainMat*vec4(p,1.); if(any(greaterThan(abs(q.xy-.5),vec2(.499)))) return 1.; return texture(uRainMap,vec3(q.xy,q.z-.0012)); }
// two drifting copies of a cellular web; their minimum gives the pinched caustic lines
float caustic(vec2 p){ float a=texture(uNoise,p*.16+uTime*vec2(.013,.009)).b, b=texture(uNoise,p*.19-uTime*vec2(.011,.014)+.37).b; return min(a,b)*3.2; }
`;

// The sun has two shadow maps: [0] static world, baked once, and [1] a tight hero map
// updated every frame. Multiplying them lets one light use both.
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace(
  /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/,
  /* glsl */`
  float gSun = 1.0;
  #if NUM_DIR_LIGHTS > 0 && defined( RE_Direct )
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      if ( receiveShadow ) {
        gSun  = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
        gSun *= getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
      }
    #endif
    directLight.color *= gSun;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #ifdef FOLIAGE // light bleeding through leaves towards the eye
      float trans = pow( saturate( dot( -directLight.direction, geometryViewDir ) ), 3.0 ) * 0.9 + 0.22;
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.15, 1.2, 0.55 ) * trans * saturate( 0.6 - dot( geometryNormal, directLight.direction ) * 0.6 );
    #endif
  #endif`);

/**
 * World material = MeshStandardMaterial + environment response.
 * flags: WIND (aSway attribute), FOLIAGE, MOSS (0..1), WET, GROUND, STAIN, SKIN (no moss/variation)
 */
export function worldMaterial({ uvs = 1, ...params }, flags = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params });
  m.defines = { ...m.defines, WORLD: '', UVS: uvs.toFixed(3) };
  for (const [k, v] of Object.entries(flags)) if (v !== false) m.defines[k] = v === true ? '' : Number(v).toFixed(3);
  if (params.metalnessMap) m.metalness = 1;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWNrm; uniform float uTime; uniform vec4 uWind;
        #ifdef WIND
          attribute float aSway;
        #endif
        #ifdef PLATED
          attribute vec2 aMat; varying vec2 vMat;
        #endif
        #ifdef CAPE
          attribute float aHem; varying float vHem;
        #endif`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv *= UVS;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv *= UVS;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv *= UVS;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv *= UVS;
        #endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #ifdef VARY // shift the texture per instance so repeated stones do not match
          { vec2 vo = fract( instanceMatrix[3].xz * vec2( 3.71, 5.13 ) ); vMapUv += vo; vNormalMapUv += vo; vRoughnessMapUv += vo; }
        #endif`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        #ifdef PLATED
          vMat = aMat;
        #endif
        #ifdef CAPE
          vHem = aHem;
        #endif
        mat4 wM = modelMatrix;
        #ifdef USE_INSTANCING
          wM = modelMatrix * instanceMatrix;
        #endif
        #ifdef WIND
          { vec3 o = ( wM * vec4( transformed, 1.0 ) ).xyz; float ph = dot( o.xz, vec2( 0.09, 0.07 ) );
            float sw = sin( uTime * 1.15 + ph ) * 0.5 + 0.5 + uWind.w * 1.2, fl = sin( uTime * 5.3 + o.x * 2.1 + o.y * 1.7 + o.z ) * 0.16;
            vec3 push = vec3( uWind.x, -0.12, uWind.y ) * ( sw + fl ) * uWind.z * 0.045 * aSway;
            transformed += ( vec4( push, 0.0 ) * wM ).xyz / max( dot( wM[0].xyz, wM[0].xyz ), 1e-4 ); }
        #endif
        vWPos = ( wM * vec4( transformed, 1.0 ) ).xyz; vWNrm = mat3( wM ) * objectNormal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWNrm;
        #ifdef PLATED
          varying vec2 vMat;
        #endif
        #ifdef CAPE
          varying float vHem;
        #endif
        ${WORLD_GLSL}`)
      .replace('#include <alphatest_fragment>', `
        #ifdef FOLIAGE // compensate for coverage lost in lower mips
          { vec2 d = fwidth( vMapUv ) * 1024.0; diffuseColor.a *= 1.0 + 0.22 * max( 0.0, log2( max( d.x, d.y ) ) ); }
        #endif
        #ifdef CAPE // moth-eaten hem and a few burn holes
          { float r = texture( uNoise, vMapUv * vec2( 0.38, 0.13 ) ).g * 0.62 + texture( uNoise, vMapUv * 0.2 ).r * 0.5; if ( vHem > 0.70 + 0.34 * r || r * smoothstep( 0.25, 0.9, vHem ) > 0.735 ) discard; }
        #endif
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        #ifdef FOLIAGE // cards carry canopy-shaped normals: never flip them on back faces
          normal = normalize( vNormal );
          #ifdef USE_NORMALMAP_TANGENTSPACE
            tbn[2] = normal;
          #endif
        #endif`)
      .replace('#include <lights_physical_fragment>', `
        vec3 wN = normalize( vWNrm );
        #if defined( DOUBLE_SIDED ) && ! defined( FOLIAGE )
          wN *= faceDirection;
        #endif
        #ifdef PLATED
          if ( vMat.y > 1.9 ) totalEmissiveRadiance += vec3( 7.0, 2.3, 0.45 );       // furnace light behind the visor
          metalnessFactor *= vMat.x; roughnessFactor = clamp( roughnessFactor * vMat.y, 0.12, 1.0 );
        #endif
        float sky = skyVis( vWPos, wN ), wetness = 0.0;
        #ifndef SKIN
          vec4 mac = texture( uNoise, vWPos.xz * 0.021 + vWPos.y * 0.017 );
          diffuseColor.rgb *= 0.74 + 0.52 * mac.r;
          #ifdef STAIN // rain-streaks run down sheer walls
            float str = texture( uNoise, vec2( ( vWPos.x + vWPos.z ) * 0.11, vWPos.y * 0.012 ) ).g;
            diffuseColor.rgb *= mix( 1.0, 0.42, smoothstep( 0.5, 0.72, str ) * ( 1.0 - abs( wN.y ) ) );
          #endif
          #ifdef MOSS // settles on ledges, in damp shade and near the flood line
            float mn = texture( uNoise, vWPos.xz * 0.13 + vWPos.y * 0.09 ).r + 0.35 * texture( uNoise, vWPos.xy * 0.41 + vWPos.z * 0.37 ).g;
            float mo = smoothstep( 0.92 - MOSS * 0.62, 1.12 - MOSS * 0.45, mn * 0.62 + saturate( wN.y ) * 0.55 + 0.22 * smoothstep( 5.0, 0.0, vWPos.y - uWater ) );
            vec3 mossC = mix( vec3( 0.035, 0.052, 0.014 ), vec3( 0.105, 0.135, 0.030 ), mac.g );
            diffuseColor.rgb = mix( diffuseColor.rgb, mossC, mo * 0.9 ); roughnessFactor = mix( roughnessFactor, 0.97, mo );
          #endif
        #endif
        #ifdef WET
          wetness = exposure( vWPos + wN * 0.12 ) * uRain;
          float under = smoothstep( 0.12, -0.03, vWPos.y - uWater ); wetness = max( wetness, under );
          float porous = 1.0 - metalnessFactor;
          diffuseColor.rgb *= mix( 1.0, 0.56, wetness * porous );
          #ifdef FOLIAGE
            roughnessFactor *= mix( 1.0, 0.85, wetness );
          #else
            roughnessFactor *= mix( 1.0, 0.45, wetness );
          #endif
          #ifdef GROUND // rain pools in the hollows of flat ground
            float pud = smoothstep( 0.54, 0.40, texture( uNoise, vWPos.xz * 0.055 ).r ) * smoothstep( 0.9, 0.99, wN.y ) * max( wetness, 0.55 * uRain );
            roughnessFactor = mix( roughnessFactor, 0.05, pud ); diffuseColor.rgb *= 1.0 - 0.5 * pud;
            normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( wN, 0.0 ) ).xyz ), pud * 0.92 ) );
          #endif
        #endif
        #include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float amb = mix( 0.42, 1.0, sky );
        reflectedLight.indirectDiffuse *= amb; reflectedLight.indirectSpecular *= mix( 0.10, 1.0, sky );
        #ifndef FOLIAGE
        { // caustics: refracted light on the submerged floor, reflected light on masonry just above
          float dep = uWater - vWPos.y; float below = smoothstep( -0.02, 0.12, dep ) * saturate( wN.y + 0.3 );
          float above = smoothstep( 3.2, 0.0, -dep ) * step( dep, 0.0 ) * ( 1.0 - abs( wN.y ) ) * 0.022 * sky * step( -4.0, vWPos.z ) * step( abs( vWPos.x ), 34.0 );
          if ( below + above > 0.004 ) { vec2 cp = below > above ? vWPos.xz + uSunDir.xz * dep : vec2( vWPos.x + vWPos.z, vWPos.y * 1.3 );
            reflectedLight.directDiffuse += caustic( cp ) * uCaustics * uSunCol * diffuseColor.rgb * ( below * ( gSun * 0.55 + 0.05 ) + above ); }
        }
        #endif`);
  };
  return m;
}

/** Shared material instances. Reusing them is what keeps the draw-call count low. */
export function buildMaterials(tex) {
  const set = (t, rep = 1, extra = {}) => {
    // `uvs` (tiles per metre) is applied in the vertex shader: render-target textures cannot be cloned
    return { map: tex[t].map, normalMap: tex[t].normalMap, roughnessMap: tex[t].orm, vertexColors: true, uvs: rep, ...extra };
  };
  const leaf = { map: tex.leaves.map, normalMap: tex.leaves.normalMap, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42 };
  return {
    wall: worldMaterial({ ...set('ashlar', 0.31), normalScale: new THREE.Vector2(1.15, 1.15) }, { MOSS: 0.44, WET: true, STAIN: true }),
    floor: worldMaterial({ ...set('ashlar', 0.4) }, { MOSS: -0.22, WET: true, GROUND: true }),
    trim: worldMaterial({ ...set('rock', 0.5), normalScale: new THREE.Vector2(1.2, 1.2) }, { MOSS: 0.40, WET: true, STAIN: true }),
    statue: worldMaterial({ ...set('rock', 0.45), normalScale: new THREE.Vector2(1.1, 1.1) }, { MOSS: 0.50, WET: true, STAIN: true }),
    rubble: worldMaterial({ ...set('rock', 0.7) }, { MOSS: 0.50, WET: true, VARY: true }),
    cobble: worldMaterial({ ...set('rock', 0.42) }, { MOSS: 0.14, WET: true, VARY: true }),
    ground: worldMaterial({ ...set('ground', 0.28), normalScale: new THREE.Vector2(1.4, 1.4) }, { MOSS: 0.22, WET: true, GROUND: true }),
    bark: worldMaterial({ ...set('bark') , normalScale: new THREE.Vector2(1.5, 1.5) }, { MOSS: 0.42, WET: true }),
    rust: worldMaterial({ ...set('rust', 0.6), metalnessMap: tex.rust.orm }, { MOSS: 0.34, WET: true }),
    leaf: worldMaterial(leaf, { WIND: true, FOLIAGE: true, WET: true }),
    ivy: worldMaterial({ ...leaf, polygonOffset: true, polygonOffsetFactor: -1 }, { WIND: true, FOLIAGE: true, WET: true }),
    steel: worldMaterial({ ...set('plate', 1.0), metalnessMap: tex.plate.orm, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 1.5 }, { SKIN: true, WET: true, PLATED: true }),
    cape: worldMaterial({ ...set('cloth', 2.6), side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.45, 0.45) }, { SKIN: true, WET: true, CAPE: true }),
    cloth: worldMaterial({ ...set('cloth', 1.0), side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.8, 0.8) }, { SKIN: true, WET: true }),
  };
}
