import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { KITS } from '../render/kits';
import { patch } from '../render/shader';
import { chooseSeats, type StadiumPlan } from './stadiumPlan';

export interface Crowd {
  mesh: THREE.InstancedMesh;
  /** 0 is seated and quiet, 1 is everyone on their feet. */
  setMood(v: number): void;
  /** Light that reaches the stands. */
  setLight(v: number): void;
  update(t: number): void;
  dispose(): void;
}

/** People on the sheet, each drawn seated and standing. */
const PEOPLE = 16, CELL = { width: 64, height: 128 };
const PLAIN = [0x2d3a55, 0x6a6f78, 0xa8442f, 0xe6e2d6, 0x3e5c49, 0x8b6f47, 0x20242c, 0xc9b28f, 0x5a4470, 0x94a7b8];

export function createCrowd(plan: StadiumPlan, count: number, seed: number): Crowd {
  const seats = chooseSeats(plan, count, seed), n = seats.length / 4, rng = createRng(seed).fork('spectators');
  const sheet = new THREE.CanvasTexture(drawPeople(rng.fork('faces')));
  sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 2;

  const who = new Float32Array(n * 2), m = new THREE.Matrix4(), colour = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const geometry = crossedQuads(), time = { value: 0 }, mood = { value: 0.15 };
  const material = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.45 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: time, uMood: mood });
    shader.vertexShader = patch(shader.vertexShader, {
      '#include <common>': `#include <common>
        uniform float uTime, uMood;
        attribute vec2 who;`,
      '#include <uv_vertex>': `#include <uv_vertex>
        float standing = step(who.x, uMood * 1.1 - 0.05), busy = fract(who.x * 57.0);
        vMapUv = vec2((who.y + uv.x) / ${PEOPLE}.0, (uv.y * 0.98 + 0.01 + standing) / 2.0);`,
      '#include <begin_vertex>': `#include <begin_vertex>
        // Seated people shift about. Standing ones bounce, each in their own time.
        float beat = uTime * mix(1.1, 5.5, standing) + who.x * 40.0;
        transformed.x += sin(beat * 0.7) * 0.035 * uv.y;
        transformed.y += standing * abs(sin(beat)) * 0.16 * uMood * busy;`,
    });
    // Grey parts of the drawing are clothes and take the spectator's own colour.
    shader.fragmentShader = patch(shader.fragmentShader, {
      '#include <color_fragment>': `
        float dyed = 1.0 - smoothstep(0.03, 0.10, max(max(sampledDiffuseColor.r, sampledDiffuseColor.g), sampledDiffuseColor.b) - min(min(sampledDiffuseColor.r, sampledDiffuseColor.g), sampledDiffuseColor.b));
        diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb * 1.6, dyed);
        diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(0.0, 0.5, fract(vMapUv.y * 2.0))); // dark between the rows`,
    });
  };

  const mesh = new THREE.InstancedMesh(geometry, material, n);
  const team = [KITS.RSA, KITS.NZL];
  for (let i = 0; i < n; i++) {
    const [x, y, z, heading] = seats.subarray(i * 4, i * 4 + 4), size = rng.range(0.92, 1.08);
    m.makeRotationAxis(up, -heading).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
    // Home and away supporters sit mostly together, by end.
    if (rng.next() < 0.6) {
      const kit = team[rng.next() < 0.5 + Math.sign(z) * 0.3 ? 0 : 1];
      colour.set(rng.next() < 0.75 ? kit.shirt : kit.accent);
    } else colour.set(rng.pick(PLAIN));
    colour.multiplyScalar(rng.range(0.8, 1.15));
    mesh.setColorAt(i, colour);
    who[i * 2] = rng.next(); who[i * 2 + 1] = rng.int(0, PEOPLE - 1);
  }
  geometry.setAttribute('who', new THREE.InstancedBufferAttribute(who, 2));
  mesh.name = 'crowd'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return {
    mesh,
    setMood(v) { mood.value = v; },
    setLight(v) { material.color.setScalar(v); },
    update(t) { time.value = t; },
    dispose() { geometry.dispose(); material.dispose(); sheet.dispose(); mesh.dispose(); mesh.removeFromParent(); },
  };
}

/** Two upright squares at right angles, 1 m by 2 m, facing -z. */
function crossedQuads(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), w = 0.5, h = 2, d = 0.35;
  g.setAttribute('position', new THREE.Float32BufferAttribute([w, 0, 0, -w, 0, 0, -w, h, 0, w, h, 0, 0, 0, -d, 0, 0, d, 0, h, d, 0, h, -d], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 8 }, () => [0, 0.75, -0.66]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0.2, 0, 0.8, 0, 0.8, 1, 0.2, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

/** Sixteen people: seated in the bottom row, standing with arms up in the top row. */
function drawPeople(rng: Rng): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = PEOPLE * CELL.width; c.height = CELL.height * 2;
  const pen = c.getContext('2d')!, skins = ['#f0c6a4', '#dba47c', '#a86e48', '#6d4329', '#4a2c1c', '#e8b48c'], hairs = ['#1d1612', '#4a3020', '#8a6238', '#b9a68c', '#2a2220'];
  pen.lineCap = 'round'; pen.lineJoin = 'round';
  for (let i = 0; i < PEOPLE; i++) {
    const skin = rng.pick(skins), hair = rng.pick(hairs), cap = rng.next() < 0.3, long = rng.next() < 0.4, lean = rng.range(-2, 2), arms = rng.int(0, 2);
    for (const standing of [false, true]) {
      pen.save();
      pen.translate(i * CELL.width + 32 + lean, (standing ? CELL.height : CELL.height * 2) - 7); // room below the feet, or they would show above the heads of the row beneath
      const px = (m: number) => m * 64, shoulder = standing ? 1.42 : 0.98, head = shoulder + 0.25;
      const limb = (style: string, width: number, points: [number, number][]) => {
        pen.strokeStyle = style; pen.lineWidth = px(width); pen.beginPath();
        points.forEach(([x, y], k) => (k ? pen.lineTo(px(x), -px(y)) : pen.moveTo(px(x), -px(y)))); pen.stroke();
      };
      const trousers = '#3c4350';
      if (standing) { limb(trousers, 0.17, [[-0.09, 0.85], [-0.1, 0.02]]); limb(trousers, 0.17, [[0.09, 0.85], [0.1, 0.02]]); }
      else { limb(trousers, 0.18, [[-0.1, 0.5], [-0.13, 0.42], [-0.13, 0.05]]); limb(trousers, 0.18, [[0.1, 0.5], [0.13, 0.42], [0.13, 0.05]]); }
      const body = pen.createLinearGradient(-px(0.22), 0, px(0.22), 0);
      body.addColorStop(0, '#8a8a8a'); body.addColorStop(0.4, '#d2d2d2'); body.addColorStop(1, '#7c7c7c');
      pen.fillStyle = body; pen.beginPath(); pen.roundRect(-px(0.21), -px(shoulder + 0.05), px(0.42), px(0.6), 9); pen.fill();
      for (const s of [-1, 1]) {
        const hand: [number, number] = !standing ? [s * 0.1, 0.55] : arms === 0 ? [s * 0.32, shoulder + 0.42] : arms === 1 ? [s * 0.06, shoulder + 0.2] : [s * (s > 0 ? 0.3 : 0.12), shoulder + (s > 0 ? 0.45 : -0.3)];
        const elbow: [number, number] = !standing ? [s * 0.27, 0.68] : [s * 0.33, shoulder + (hand[1] > shoulder ? 0.08 : -0.2)];
        limb('#a9a9a9', 0.115, [[s * 0.18, shoulder - 0.02], elbow]); limb(skin, 0.075, [elbow, hand]);
      }
      limb(skin, 0.1, [[0, shoulder], [0, shoulder + 0.12]]);
      if (long) { pen.fillStyle = hair; pen.beginPath(); pen.ellipse(0, -px(head - 0.04), px(0.135), px(0.19), 0, 0, Math.PI * 2); pen.fill(); }
      pen.fillStyle = skin; pen.beginPath(); pen.ellipse(0, -px(head), px(0.095), px(0.13), 0, 0, Math.PI * 2); pen.fill();
      pen.fillStyle = cap ? '#b9b9b9' : hair; pen.beginPath(); pen.ellipse(0, -px(head + 0.045), px(0.108), px(0.1), 0, Math.PI, Math.PI * 2); pen.fill();
      if (cap) pen.fillRect(-px(0.13), -px(head + 0.06), px(0.26), px(0.025));
      pen.restore();
    }
  }
  return c;
}
