import * as THREE from 'three';
import type { QualityPreset } from '../config/quality';
import { createRng, type Rng } from '../core/rng';
import { cloudTexture, repeating } from '../render/clouds';
import { patch } from '../render/shader';
import { LINE_WIDTH, PITCH, pitchLines } from './pitchPlan';
import { createTurfWear, TURF_WEAR, type TurfWear } from './turfWear';

export { LINE_WIDTH, PITCH, pitchLines, POSTS } from './pitchPlan';

export interface Pitch {
  mesh: THREE.Object3D;
  /** 0 dry, 1 soaked with standing water. */
  setWet(v: number): void;
  /** What the match has done to the turf. */
  readonly wear: TurfWear;
  update(t: number): void;
  dispose(): void;
}

/** Texels along each side of the turf texture, and the metres it covers. */
const SIZE = 1024, TILE = 2.6;
/** Where grass gives way to the artificial surround, metres past the lines. */
const APRON = 4.2;

/** Painted lines as shader code, straight from the plan. The pitch is symmetrical, so one quarter is enough. */
function linesCode(): string {
  const f = (v: number) => v.toFixed(3);
  return pitchLines().filter(l => l.at >= 0).map(l => {
    const [d, s] = l.along === 'x' ? ['q.y', 'q.x'] : ['q.x', 'q.y'], e = l.along === 'x' ? ['w.y', 'w.x'] : ['w.x', 'w.y'];
    const dash = l.dash ? ` * tlDash(${s}, ${f(l.dash[0])}, ${f(l.dash[1])}, ${e[1]})` : '';
    return `paint = max(paint, tlStripe(${d} - ${f(l.at)}, ${e[0]}) * tlSpan(${s}, ${f(l.to)}, ${e[1]})${dash});`;
  }).join('\n    ');
}

/** Turf colour at a point. The ground and the blades standing on it share this, so they always match. */
const TURF = /* glsl */`
  uniform sampler2D uTurf, uGround, uWear;
  uniform float uWet;

  /** Share of a pixel \`w\` metres wide that a painted stripe covers. */
  float tlStripe(float d, float w) {
    float h = ${(LINE_WIDTH / 2).toFixed(3)};
    return clamp((d + h) / w + 0.5, 0.0, 1.0) - clamp((d - h) / w + 0.5, 0.0, 1.0);
  }
  float tlSpan(float s, float end, float w) { return clamp((end + ${(LINE_WIDTH / 2).toFixed(3)} - s) / w + 0.5, 0.0, 1.0); }
  /** Dashes centred on every crossing point. Far away they blur to their average. */
  float tlDash(float s, float on, float off, float w) {
    float period = on + off, p = abs(fract(s / period + 0.5) - 0.5) * period;
    return mix(clamp((on * 0.5 - p) / w + 0.5, 0.0, 1.0), on / period, smoothstep(0.3, 1.0, w / period));
  }
  float tlLines(vec2 at, vec2 w) {
    vec2 q = abs(at);
    float paint = 0.0;
    ${linesCode()}
    return paint;
  }
  /** Broad patches: x worn, y how low the ground lies, z colour drift, w torn up in this match. */
  vec4 tlPatches(vec2 at) {
    vec3 a = texture2D(uGround, at / 71.0).rgb, b = texture2D(uGround, at.yx / 23.0 + 0.37).rgb;
    float busy = 0.10 * exp(-dot(at, at) / 160.0) + 0.09 * exp(-pow(abs(abs(at.y) - 47.0) / 4.0, 2.0)) * smoothstep(26.0, 8.0, abs(at.x));
    float worn = smoothstep(0.66, 0.95, a.r * 0.45 + b.r * 0.55 + busy);
    float gone = texture2D(uWear, at / vec2(${TURF_WEAR.width.toFixed(1)}, ${TURF_WEAR.length.toFixed(1)}) + 0.5).r, clod = texture2D(uGround, at / 2.9 + 0.17).g * 0.6 + texture2D(uGround, at.yx / 0.83).r * 0.4;
    float torn = gone > 0.004 ? smoothstep(0.95 - gone * 1.15, 1.2 - gone * 0.95, clod) : 0.0;
    float low = texture2D(uGround, at / vec2(11.0, 7.0) + 0.61).g * 0.62 + a.g * 0.38 + 0.12 * worn + 0.10 * torn;
    return vec4(worn, low, a.b, torn);
  }
  /** +1 or -1 by mowing band, softened to 0 where bands are finer than a pixel. */
  float tlBand(float z, float w) {
    float s = sin(z * 3.14159265 / 5.0);
    return clamp(s / max(w * 0.63, 0.03), -1.0, 1.0);
  }
  /** \`fibre\` is 0 to 1 blade texture, \`eye\` points from the turf to the camera. */
  vec3 tlTurf(vec2 at, vec2 w, float fibre, vec4 patches, vec3 eye) {
    float band = tlBand(at.y, w.y);
    vec3 grass = mix(vec3(0.036, 0.074, 0.018), vec3(0.108, 0.186, 0.050), fibre);
    grass = mix(grass, grass * vec3(1.25, 1.06, 0.85), smoothstep(0.35, 0.75, patches.z) * 0.55);
    // Blades lean away in one band and towards you in the next.
    grass *= 1.0 + band * (0.05 + 0.24 * eye.z);
    grass = mix(grass, vec3(0.115, 0.108, 0.045) * (0.55 + 0.9 * fibre), patches.x * mix(0.6, 0.25, fibre));
    grass = mix(grass, vec3(0.105, 0.070, 0.038) * (0.45 + 0.9 * fibre), patches.w * 0.85);
    float paint = tlLines(at, w) * (1.0 - 0.8 * patches.w);
    grass = mix(grass, vec3(0.62, 0.64, 0.60) * (0.72 + 0.4 * fibre), paint * (0.72 + 0.28 * smoothstep(0.25, 0.6, fibre)));
    vec2 out2 = abs(at) - vec2(${(PITCH.halfWidth + APRON).toFixed(1)}, ${(PITCH.halfLength + PITCH.inGoal + APRON - 0.8).toFixed(1)});
    float apron = clamp(max(out2.x, out2.y) / max(max(w.x, w.y), 0.02) + 0.5, 0.0, 1.0);
    grass = mix(grass, vec3(0.018, 0.050, 0.030) * (0.75 + 0.5 * fibre), apron);
    return grass * mix(1.0, 0.62, uWet);
  }
`;

/** Rings where raindrops land in standing water, as a lean of the surface. */
const RIPPLES = /* glsl */`
  uniform float uTime;
  vec2 tlRipples(vec2 at) {
    vec2 lean = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      vec2 grid = at * (i == 0 ? 3.1 : 4.7) + float(i) * 0.37, cell = floor(grid), p = fract(grid) - 0.5;
      float own = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), age = fract(uTime * 1.3 + own * 7.0), r = length(p);
      lean += p / max(r, 0.02) * sin((r - age * 0.5) * 70.0) * smoothstep(0.09, 0.0, abs(r - age * 0.5)) * (1.0 - age) * 0.16;
    }
    return lean;
  }
`;

export function createPitch(seed: number, quality: QualityPreset): Pitch {
  const rng = createRng(seed).fork('pitch');
  const turf = turfTexture(rng.fork('blades')), ground = cloudTexture(rng.fork('ground'));
  const wear = createTurfWear(), worn = new THREE.DataTexture(wear.data, TURF_WEAR.across, TURF_WEAR.along, THREE.RedFormat, THREE.UnsignedByteType); let seen = wear.version;
  worn.minFilter = worn.magFilter = THREE.LinearFilter; worn.needsUpdate = true;
  const shared = { uTurf: { value: turf }, uGround: { value: ground }, uWear: { value: worn }, uWet: { value: 0 }, uTime: { value: 0 } };
  const group = new THREE.Group();

  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = patch(shader.vertexShader, {
      '#include <common>': '#include <common>\nvarying vec3 vAt;',
      '#include <begin_vertex>': '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;',
    });
    shader.fragmentShader = patch(shader.fragmentShader, {
      '#include <common>': `#include <common>\nvarying vec3 vAt;\n${TURF}${RIPPLES}`,
      '#include <map_fragment>': /* glsl */`
        vec2 tlAt = vAt.xz, tlW = max(fwidth(tlAt), vec2(1e-4));
        vec3 tlEye = normalize(cameraPosition - vAt); vec4 tlPatch = tlPatches(tlAt);
        vec4 near = texture2D(uTurf, tlAt / ${TILE.toFixed(2)}), wide = texture2D(uTurf, vec2(tlAt.y, -tlAt.x) / 7.3 + 0.21);
        float tlFibre = clamp(near.b * 0.72 + wide.b * 0.42 - 0.05, 0.0, 1.0);
        diffuseColor.rgb = tlTurf(tlAt, tlW, tlFibre, tlPatch, tlEye);
        // Water lies in the hollows, and blades stick out of it.
        float tlPool = uWet * smoothstep(0.66, 0.76, tlPatch.y - 0.10 * tlFibre) * (1.0 - 0.5 * smoothstep(0.5, 0.8, tlFibre));
        diffuseColor.rgb *= 1.0 - 0.45 * tlPool;`,
      '#include <roughnessmap_fragment>': 'float roughnessFactor = mix(mix(0.95, 0.5, uWet), 0.06, tlPool * (2.0 - tlPool));',
      '#include <normal_fragment_maps>': /* glsl */`
        vec2 tlTip = (near.rg + wide.rg * 0.6 - 0.8) * mix(1.1, 0.7, uWet) * (1.0 - 0.94 * tlPool);
        if (tlPool > 0.01) tlTip += tlRipples(tlAt) * tlPool * smoothstep(0.05, 0.01, tlW.y);
        normal = normalize((viewMatrix * vec4(tlTip.x, 1.0, tlTip.y, 0.0)).xyz);`,
      // Dry grass is matt from every side. Without this it would shine like a table at low angles.
      '#include <aomap_fragment>': 'reflectedLight.indirectSpecular *= mix(0.12, 1.0, max(uWet * 0.4, tlPool)); reflectedLight.directSpecular *= mix(mix(0.25, 0.14, uWet), 1.0, tlPool * tlPool * tlPool);',
    });
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(116, 168).rotateX(-Math.PI / 2), material);
  plane.name = 'turf'; plane.receiveShadow = true; plane.matrixAutoUpdate = false;
  group.add(plane);
  const blades = quality.grassRadius > 0 ? createBlades(quality.grassRadius, rng.fork('tufts'), shared) : null;
  if (blades) group.add(blades);

  return {
    mesh: group, wear,
    setWet(v) { shared.uWet.value = v; },
    update(t) { shared.uTime.value = t; if (seen !== wear.version) { seen = wear.version; worn.needsUpdate = true; } },
    dispose() {
      plane.geometry.dispose(); material.dispose(); turf.dispose(); ground.dispose(); worn.dispose();
      if (blades) { blades.geometry.dispose(); (blades.material as THREE.Material).dispose(); }
      group.removeFromParent();
    },
  };
}

/** Tufts per square metre. */
const DENSITY = 26;

/** Real blades in a square that follows the camera. Positions wrap, so the grass never slides along with it. */
function createBlades(radius: number, rng: Rng, shared: Record<string, { value: unknown }>): THREE.Mesh {
  const tile = radius * 2, side = Math.floor(tile * Math.sqrt(DENSITY)), count = side * side;
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at[i * 3] = ((i % side) + rng.range(0.05, 0.95)) / side * tile; at[i * 3 + 1] = (Math.floor(i / side) + rng.range(0.05, 0.95)) / side * tile;
    at[i * 3 + 2] = rng.next();
  }
  // Three single-triangle blades fanned about the root: across, height, turn.
  const g = new THREE.InstancedBufferGeometry(), shape: number[] = [];
  for (let b = 0; b < 3; b++) for (const [x, y] of [[-1, 0], [1, 0], [0, 1]]) shape.push(x, y, b);
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3));
  g.setAttribute('tuft', new THREE.InstancedBufferAttribute(at, 3));
  g.instanceCount = count;

  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, { uRadius: { value: radius } });
    shader.vertexShader = patch(shader.vertexShader, {
      '#include <common>': `#include <common>
        uniform float uRadius, uTime;
        attribute vec3 tuft;
        varying vec3 vBlade;
        ${TURF}`,
      '#include <begin_vertex>': /* glsl */`
        float tile = uRadius * 2.0, own = tuft.z;
        vec2 root = tuft.xy + floor((cameraPosition.xz - tuft.xy) / tile + 0.5) * tile;
        float away = distance(cameraPosition, vec3(root.x, 0.0, root.y));
        vec2 inside = step(abs(root), vec2(${(PITCH.halfWidth + APRON - 0.1).toFixed(1)}, ${(PITCH.halfLength + PITCH.inGoal + APRON - 0.9).toFixed(1)}));
        vec4 patches = tlPatches(root);
        float size = smoothstep(uRadius, uRadius * 0.6, away) * inside.x * inside.y * (1.0 - 0.75 * patches.x) * (1.0 - 0.9 * patches.w);
        float turn = own * 40.0 + position.z * 2.1, tall = mix(0.022, 0.044, fract(own * 17.0 + position.z * 0.37)) * size;
        vec2 dir = vec2(cos(turn), sin(turn));
        // Blades widen a little with distance so that they never fall between pixels.
        float broad = max(0.0032, away * 0.00055) * size;
        float lean = 0.35 + 0.5 * fract(own * 31.0) + 0.12 * sin(uTime * 1.7 + root.x * 0.6 + own * 6.0);
        vec3 transformed = vec3(root.x, 0.0, root.y);
        transformed.xz += dir * position.x * broad + (vec2(-dir.y, dir.x) * lean * 0.5 + vec2(0.0, -tlBand(root.y, 0.1) * 0.35)) * tall * position.y;
        transformed.xz += vec2(-dir.y, dir.x) * 0.02 * (position.z - 1.0) * size;
        transformed.y = tall * position.y * (1.0 - 0.25 * uWet);
        vec3 eye = normalize(cameraPosition - transformed);
        vBlade = tlTurf(root, vec2(0.02), 0.42 + 0.4 * own, patches, eye) * mix(0.75, 1.3, position.y);`,
    });
    shader.fragmentShader = patch(shader.fragmentShader, {
      '#include <common>': '#include <common>\nvarying vec3 vBlade;',
      '#include <map_fragment>': 'diffuseColor.rgb = vBlade;',
      // Light every blade like the ground beneath it.
      '#include <normal_fragment_begin>': 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    });
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'blades'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Thousands of brush strokes, tiling without a seam. Red and green lean the surface, blue is brightness. */
function turfTexture(rng: Rng): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.fillStyle = 'rgb(52,52,52)'; pen.fillRect(0, 0, SIZE, SIZE);
  pen.lineCap = 'round';
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 5200; i++) {
    const x = rng.next() * SIZE, y = rng.next() * SIZE, a = rng.range(0, Math.PI * 2), l = rng.range(10, 24), v = Math.round(rng.range(45, 100) + layer * 52);
    pen.strokeStyle = `rgba(${v},${v},${v},0.85)`; pen.lineWidth = rng.range(1.4, 3);
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    pen.beginPath();
    for (const ox of [0, x + dx > SIZE ? -SIZE : x + dx < 0 ? SIZE : 0]) for (const oy of [0, y + dy > SIZE ? -SIZE : y + dy < 0 ? SIZE : 0]) {
      pen.moveTo(x + ox, y + oy); pen.lineTo(x + ox + dx, y + oy + dy);
    }
    pen.stroke();
  }
  const pixels = pen.getImageData(0, 0, SIZE, SIZE).data, out = new Uint8Array(SIZE * SIZE * 4), mask = SIZE - 1;
  const h = (x: number, y: number) => pixels[((y & mask) * SIZE + (x & mask)) * 4];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const o = (y * SIZE + x) * 4;
    out[o] = 128 + Math.max(-127, Math.min(127, (h(x - 1, y) - h(x + 1, y)) * 0.55));
    out[o + 1] = 128 + Math.max(-127, Math.min(127, (h(x, y - 1) - h(x, y + 1)) * 0.55));
    out[o + 2] = h(x, y); out[o + 3] = 255;
  }
  return repeating(out, SIZE);
}
