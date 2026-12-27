import * as THREE from 'three';
import { LIGHT, rainfall, type Weather } from '../config/light';
import type { QualityPreset } from '../config/quality';
import { createRng } from '../core/rng';

export interface WeatherEffects {
  update(dt: number, camera: THREE.Camera): void;
  /** How wet pitch and players are, 0 to 1. */
  readonly wet: number;
  dispose(): void;
}

/** Room round the camera that holds the rain, metres. */
const BOX = [34, 14, 34];

/** Falling rain with splashes, light beams under the towers and a glow at each bank of lamps. */
export function createWeather(scene: THREE.Scene, weather: Weather, lamps: readonly THREE.Vector3[], q: QualityPreset): WeatherEffects {
  const look = LIGHT[weather], group = new THREE.Group(), time = { value: 0 }, own: THREE.Mesh[] = [];
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, name: string, order: number) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = name; m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false;
    group.add(m); own.push(m);
  };
  if (weather !== 'clear') {
    if (q.lightShafts) add(beams(lamps), beamMaterial(look.shafts), 'light beams', 30);
    add(glows(lamps), glowMaterial(look.shafts), 'lamp glow', 31);
  }
  if (weather === 'rain') {
    add(quads(rainfall.drops, 'drops'), rainMaterial(time, lamps), 'rain', 33);
    add(quads(rainfall.splashes, 'splashes'), splashMaterial(time), 'splashes', 32);
  }
  scene.add(group);
  return {
    wet: look.wet,
    update(dt) { time.value = (time.value + dt) % 600; },
    dispose() {
      for (const m of own) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      group.removeFromParent();
    },
  };
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;

/** `n` copies of a square with four random numbers each. */
function quads(n: number, label: string): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), rng = createRng(1).fork(label);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('own', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => rng.next()), 4));
  g.instanceCount = n;
  return g;
}

function rainMaterial(time: { value: number }, lamps: readonly THREE.Vector3[]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...additive, side: THREE.DoubleSide, uniforms: { uTime: time, uLamps: { value: lamps } },
    vertexShader: /* glsl */`
      attribute vec4 own;
      uniform float uTime;
      uniform vec3 uLamps[${lamps.length}];
      varying float vLight;
      varying vec2 vAt;
      void main() {
        const vec3 box = vec3(${BOX.map(v => v.toFixed(1)).join(', ')});
        vec3 fall = vec3(${rainfall.wind.toFixed(2)} * (0.7 + 0.6 * own.w), -${rainfall.fall.toFixed(2)} * (0.85 + 0.3 * own.w), 0.4);
        // The box moves with the camera, mostly ahead of it. Drops wrap round, so they fall through the world and not with the lens.
        vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec3 middle = cameraPosition + ahead * box.z * 0.38;
        vec3 drop = own.xyz * box + fall * uTime;
        drop = middle + mod(drop - middle + box * 0.5, box) - box * 0.5;
        vec3 toEye = cameraPosition - drop;
        float away = length(toEye);
        vec3 side = normalize(cross(fall, toEye));
        // Never thinner than a pixel. What it gains in width it loses in brightness.
        // Right in front of the lens a streak would look like a pole, so it fades out there.
        float wide = max(0.0016, away * 0.0006);
        vec3 p = drop + side * position.x * wide + fall * position.y * ${rainfall.smear.toFixed(4)};
        float glint = 0.0;
        for (int i = 0; i < ${lamps.length}; i++) glint += pow(max(dot(normalize(uLamps[i] - drop), -toEye / away), 0.0), 7.0);
        vLight = (0.22 + 1.5 * glint) * (0.0016 / wide) * smoothstep(1.8, 4.5, away) * step(0.0, p.y);
        vAt = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vLight;
      varying vec2 vAt;
      void main() { gl_FragColor = vec4(vec3(0.80, 0.90, 1.0) * vLight * (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.25, vAt.y) * smoothstep(1.0, 0.5, vAt.y), 1.0); }`,
  });
}

function splashMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { uTime: time },
    vertexShader: /* glsl */`
      attribute vec4 own;
      uniform float uTime;
      varying vec2 vAt;
      varying float vAge, vLight, vUp;
      float cell(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        const float span = 26.0;
        float beat = uTime / (0.16 + 0.12 * own.w) + own.z * 10.0, turn = floor(beat);
        vAge = beat - turn;
        // A new spot in the same square for every splash.
        vec2 at = vec2(cell(own.xy + turn * 0.013), cell(own.yx + turn * 0.017)) * span;
        vec3 ahead = -vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]);
        vec2 middle = cameraPosition.xz + normalize(ahead.xz + 1e-4) * span * 0.45;
        at = middle + mod(at - middle + span * 0.5, span) - span * 0.5;
        float away = distance(cameraPosition, vec3(at.x, 0.0, at.y)), size = mix(0.012, 0.055, vAge) * (0.6 + 0.8 * own.w);
        size = max(size, away * 0.0009);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        // Lying flat it is a widening ring, upright it is a few drops thrown up.
        vUp = step(0.5, own.z);
        vec3 p = vec3(at.x, 0.024, at.y) + (vUp > 0.5 ? right * position.x * size * 0.8 + vec3(0.0, position.y * size * 1.3, 0.0)
          : vec3(position.x, 0.0, 1.0 - position.y * 2.0) * size);
        vAt = position.xy; vLight = 0.32 * (1.0 - vAge) * smoothstep(${(26 * 0.95).toFixed(1)}, 6.0, away);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying float vAge, vLight, vUp;
      void main() {
        float shape;
        if (vUp > 0.5) {
          vec2 p = vec2(fract(vAt.x * 2.5 + 0.5) - 0.5, vAt.y - 0.25 - 0.5 * vAge * (1.0 - vAt.x * vAt.x));
          shape = smoothstep(0.2, 0.0, length(p * vec2(0.7, 1.0)));
        } else {
          float r = length(vec2(vAt.x, vAt.y * 2.0 - 1.0));
          shape = smoothstep(0.22, 0.0, abs(r - 0.75)) * 0.7;
        }
        gl_FragColor = vec4(vec3(0.8, 0.9, 1.0) * shape * vLight, 1.0);
      }`,
  });
}

/** One open cone per tower, from the lamps towards the pitch. */
function beams(lamps: readonly THREE.Vector3[]): THREE.BufferGeometry {
  const parts: number[] = [], normals: number[] = [], along: number[] = [], index: number[] = [], sides = 20;
  for (const lamp of lamps) {
    const end = new THREE.Vector3(lamp.x * 0.22, 0, lamp.z * 0.3), axis = end.clone().sub(lamp), length = axis.length();
    axis.normalize();
    const a = new THREE.Vector3(0, 1, 0).cross(axis).normalize(), b = axis.clone().cross(a), first = parts.length / 3;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2, out = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
      for (const [d, r] of [[0, 3], [1, 21]]) {
        parts.push(...lamp.clone().addScaledVector(axis, d * length).addScaledVector(out, r).toArray());
        normals.push(...out.toArray()); along.push(d);
      }
      if (i < sides) { const k = first + i * 2; index.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
}

function beamMaterial(power: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { uPower: { value: power } }, // back faces are culled, so each beam adds up once
    vertexShader: /* glsl */`
      attribute float along;
      varying vec3 vNormal2, vEye;
      varying float vAlong;
      void main() {
        vNormal2 = normal; vEye = cameraPosition - position; vAlong = along;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uPower;
      varying vec3 vNormal2, vEye;
      varying float vAlong;
      void main() {
        float edge = pow(abs(dot(normalize(vNormal2), normalize(vEye))), 2.2);
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * uPower * 0.075 * edge * pow(1.0 - vAlong, 1.7) * (0.96 + 0.08 * grain), 1.0);
      }`,
  });
}

function glows(lamps: readonly THREE.Vector3[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), centre: number[] = [], corner: number[] = [], index: number[] = [];
  lamps.forEach((l, i) => {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { centre.push(l.x, l.y, l.z); corner.push(x, y); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setIndex(index);
  return g;
}

function glowMaterial(power: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { uPower: { value: power } },
    vertexShader: /* glsl */`
      attribute vec2 corner;
      varying vec2 vAt;
      void main() {
        vAt = corner;
        vec4 p = viewMatrix * vec4(position, 1.0);
        p.xy += corner * vec2(19.0, 16.0); p.xyz *= 0.97; // in front of its own mast
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform float uPower;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), glow = pow(max(1.0 - r, 0.0), 3.0) + 0.6 * pow(max(1.0 - length(vAt * vec2(0.9, 14.0)), 0.0), 2.0);
        gl_FragColor = vec4(vec3(0.82, 0.90, 1.0) * glow * 0.35 * (0.6 + 0.4 * uPower), 1.0);
      }`,
  });
}
