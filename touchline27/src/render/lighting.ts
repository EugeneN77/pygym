import * as THREE from 'three';
import { DAY, LIGHT, SHADOW_SPAN, type Weather } from '../config/light';
import type { QualityPreset } from '../config/quality';
import { dropColour } from './lean';
import type { StadiumPlan } from '../world/stadiumPlan';
import { put } from './shader';
import { sunDirection } from './sun';

/** Meshes on this layer throw the stadium's still shadow, drawn once. */
export const STILL_SHADOWS = 1;
/** Meshes on this layer throw shadows that move with the play, drawn every frame. */
export const MOVING_SHADOWS = 2;

export interface Lighting {
  /** Towards the main light. */
  readonly key: THREE.Vector3;
  /** Keeps sharp shadows around this point. */
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

let patched = false;
/**
 * Lets one light have two shadow maps: a sharp one that follows the play and a coarse one of the whole stadium.
 *
 * three.js gives every light a single map, so a second, black light carries the still one,
 * and here its shadow is applied to the first light instead.
 */
function shareShadows(): void {
  if (patched) return;
  patched = true;
  const chunk = THREE.ShaderChunk as Record<string, string>, call = (i: string) =>
    `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
  const start = chunk.lights_fragment_begin.indexOf('getDirectionalLightInfo');
  const before = chunk.lights_fragment_begin.slice(0, start), after = chunk.lights_fragment_begin.slice(start);
  chunk.lights_fragment_begin = before + put(after, 'RE_Direct( directLight', `#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		directLight.color *= receiveShadow ? ${call('1')} : 1.0;
		#endif
		#if ( UNROLLED_LOOP_INDEX != 1 ) || ( NUM_DIR_LIGHT_SHADOWS < 2 )
		RE_Direct( directLight`).replace(/(RE_Direct\( directLight, geometryPosition[^;]*;)/, '$1\n\t\t#endif');
}

/**
 * Adds sky, main light, rim light and haze, then photographs the surroundings for ambient light and reflections.
 *
 * Call it once the stadium, crowd and pitch are in the scene, and before the players are.
 */
export function createLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer, plan: StadiumPlan, weather: Weather, q: QualityPreset): Lighting {
  shareShadows();
  const look = LIGHT[weather], group = new THREE.Group(), up = look.keyHeight * Math.PI / 180;
  const key = DAY[weather] ? sunDirection(plan, look.keyHeight) : towardsTower(plan.towers[0], up);

  const main = new THREE.DirectionalLight(look.key, look.keyPower);
  shadowMap(renderer, main, q.shadowMap, SHADOW_SPAN / 2, 160);
  main.shadow.radius = q.softShadows ? look.shadowBlur : Math.min(1, look.shadowBlur);
  main.shadow.normalBias = 0.025; main.shadow.bias = -0.0004;
  main.shadow.camera.layers.set(MOVING_SHADOWS);
  group.add(main, main.target);

  // Only the sun is low and far enough for stands to shade the pitch. Floodlights sit above the roof.
  if (weather === 'clear') {
    const still = new THREE.DirectionalLight(0x000000, 1), half = Math.hypot(plan.inner.x, plan.inner.z) + 30;
    shadowMap(renderer, still, Math.min(2048, q.shadowMap), half, half * 2);
    still.position.copy(key).multiplyScalar(half);
    still.shadow.radius = 1.5; still.shadow.normalBias = 0.12; still.shadow.bias = -0.0008;
    still.shadow.camera.layers.set(STILL_SHADOWS);
    still.shadow.autoUpdate = false; still.shadow.needsUpdate = true;
    group.add(still, still.target);
  }
  if (look.rimPower > 0) {
    const rim = new THREE.DirectionalLight(look.rim, look.rimPower);
    rim.position.copy(towardsTower(plan.towers[2], up * 0.75));
    group.add(rim, rim.target);
  }
  const sky = createSky(weather, key);
  group.add(sky);
  scene.add(group);
  scene.fog = new THREE.FogExp2(new THREE.Color(look.haze).multiplyScalar(look.hazePower), Math.sqrt(-Math.log(1 - look.haze100)) / 100);

  // Aim before the photograph, so that the first picture already has stand shade in it.
  const right = new THREE.Vector3(0, 1, 0).cross(key).normalize(), top = key.clone().cross(right), texel = SHADOW_SPAN / q.shadowMap;
  const update = (focus: THREE.Vector3) => {
    // Move in whole texels, or the edges of shadows would crawl.
    const a = Math.round(focus.dot(right) / texel) * texel, b = Math.round(focus.dot(top) / texel) * texel, c = focus.dot(key);
    main.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(top, b).addScaledVector(key, c);
    main.position.copy(main.target.position).addScaledVector(key, 80);
  };
  update(new THREE.Vector3());

  const generator = new THREE.PMREMGenerator(renderer);
  const surroundings = generator.fromScene(scene, 0, 0.5, 1400, { size: 256, position: new THREE.Vector3(0, 2.5, 0) });
  generator.dispose();
  scene.environment = surroundings.texture; scene.environmentIntensity = look.ambient;

  return {
    key, update,
    dispose() {
      group.traverse(o => { if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).dispose(); });
      sky.geometry.dispose(); (sky.material as THREE.Material).dispose();
      surroundings.dispose(); scene.environment = null; scene.fog = null; group.removeFromParent();
    },
  };
}

function towardsTower(t: { x: number; z: number }, up: number): THREE.Vector3 {
  const flat = Math.hypot(t.x, t.z);
  return new THREE.Vector3(t.x / flat * Math.cos(up), Math.sin(up), t.z / flat * Math.cos(up));
}

/** Depth map with 16 bits and next to no colour. three.js would otherwise make one of four times the size. */
function shadowMap(renderer: THREE.WebGLRenderer, light: THREE.DirectionalLight, size: number, half: number, depth: number): void {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  Object.assign(light.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: depth });
  light.shadow.camera.updateProjectionMatrix();
  const map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType });
  map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
  map.depthTexture.compareFunction = THREE.LessEqualCompare;
  map.depthTexture.minFilter = map.depthTexture.magFilter = THREE.LinearFilter;
  dropColour(renderer, map); light.shadow.map = map;
}

/** Sky dome drawn behind everything: colour falling to the horizon, drifting cloud, and the sun. */
function createSky(weather: Weather, sun: THREE.Vector3): THREE.Mesh {
  const look = LIGHT[weather], sunny = weather === 'clear', cloud = { clear: [0xfff0dc, 1.5], overcast: [0xe3e5e4, 1.05], floodlit: [look.horizon, 1.3], rain: [look.horizon, 1.3] }[weather];
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: {
      uZenith: { value: new THREE.Color(look.zenith).multiplyScalar(look.skyPower) }, uHorizon: { value: new THREE.Color(look.horizon).multiplyScalar(look.skyPower) },
      uSun: { value: sun }, uGlow: { value: new THREE.Color(look.key).multiplyScalar(sunny ? 1 : 0) }, uClouds: { value: look.clouds },
      uGround: { value: new THREE.Color(look.haze).multiplyScalar(look.hazePower * 0.62) },
      uCloudLight: { value: new THREE.Color(cloud[0]).multiplyScalar(cloud[1]) },
    },
    vertexShader: /* glsl */`
      varying vec3 vWay;
      void main() {
        vWay = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uGround, uZenith, uHorizon, uSun, uGlow, uCloudLight;
      uniform float uClouds;
      varying vec3 vWay;
      float cell(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 way = normalize(vWay);
        float up = max(way.y, 0.0), near = max(dot(way, uSun), 0.0);
        vec3 c = mix(uHorizon, uZenith, pow(up, 0.45));
        c += uGlow * (0.5 * pow(near, 6.0) * (1.0 - up) + 0.8 * pow(near, 90.0) + 40.0 * smoothstep(0.99985, 0.99995, near));
        vec2 at = way.xz / (up + 0.12) * vec2(0.9, 1.5);
        float puff = 0.0, size = 0.5;
        for (int i = 0; i < 5; i++) { puff += noise(at) * size; at = at * 2.07 + 7.3; size *= 0.5; }
        float cloud = smoothstep(0.75 - uClouds * 0.5, 1.05 - uClouds * 0.4, puff) * smoothstep(0.0, 0.12, up);
        c = mix(c, uCloudLight * (0.55 + 0.45 * smoothstep(0.9, 0.4, puff)) + uGlow * 0.5 * pow(near, 8.0), cloud * 0.8);
        // Low hills and trees far away, sunk in haze.
        float round = atan(way.x, way.z) * 9.0, ridge = 0.012 + 0.03 * noise(vec2(round, 3.0)) + 0.008 * noise(vec2(round * 9.0, 8.0));
        c = mix(uGround, c, smoothstep(ridge - 0.0015, ridge + 0.0015, way.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material);
  mesh.name = 'sky'; mesh.frustumCulled = false; mesh.renderOrder = 10; // after the solid things that hide most of it
  return mesh;
}
