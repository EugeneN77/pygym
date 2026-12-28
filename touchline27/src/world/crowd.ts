import * as THREE from 'three';
import { createRng } from '../core/rng';
import { KITS, type Kit } from '../render/kits';
import { patch } from '../render/shader';
import { AT_ONCE, POSES, REACTION_GLSL, REACTIONS, SHEET, type Feeling, type ReactionKind } from './reactions';
import { chooseSeats, type StadiumPlan } from './stadiumPlan';

type Team = 0 | 1;
export interface Crowd {
  group: THREE.Group;
  /** Everybody in the stands, and the flags that some of them hold. */
  mesh: THREE.InstancedMesh; flags: THREE.InstancedMesh;
  /** What goes on now: x, z and the second it started. */
  readonly reactions: readonly THREE.Vector4[];
  /** Dresses the supporters: the user's nation, for team 0, and the other one. */
  setSides(us: keyof typeof KITS, them: keyof typeof KITS): void;
  /** Something for `team` happens at a place on the pitch, now or in so many seconds. */
  react(kind: ReactionKind, x: number, z: number, team: Team, wait?: number): void;
  /** Share of the people who are on their feet while nothing special goes on, 0 to 1. */
  setMood(v: number): void;
  /** Light that reaches the stands. */
  setLight(v: number): void;
  update(t: number): void;
  dispose(): void;
}

const PLAIN = [0x2d3a55, 0x6a6f78, 0xa8442f, 0xe6e2d6, 0x3e5c49, 0x8b6f47, 0x20242c, 0xc9b28f, 0x5a4470, 0x94a7b8];
/** Share of the people who have come for one of the teams, share of those who are for the user's, and how far that differs between the two ends. */
const SUPPORT = { any: 0.68, ours: 0.68, ends: 0.27 };
/** One flag for so many people. */
const FLAG_FOR = 95;
const pose = (id: (typeof POSES)[number]): string => `${POSES.indexOf(id)}.0`;

/** `sheet` is assets/crowd.webp, not flipped. */
export function createCrowd(plan: StadiumPlan, count: number, seed: number, sheet: THREE.Texture): Crowd {
  const seats = chooseSeats(plan, count, seed), n = seats.length / 4, rng = createRng(seed).fork('spectators');
  const where = Array.from({ length: AT_ONCE }, () => new THREE.Vector4(0, 0, -999, 0)), curves = where.map(() => new THREE.Vector4(1, 0, 1, 0)), feels = Array.from({ length: AT_ONCE * 3 }, () => new THREE.Vector4());
  const shared = { uTime: { value: 0 }, uMood: { value: 0.15 }, uWhere: { value: where }, uCurve: { value: curves }, uFeel: { value: feels } };

  const people = upright(), material = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.4, alphaToCoverage: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = patch(shader.vertexShader, {
      '#include <common>': `#include <common>
        ${REACTION_GLSL}
        attribute vec4 who;
        varying float vHigh;`,
      '#include <uv_vertex>': `#include <uv_vertex>
        vec3 seat = instanceMatrix[3].xyz; float up, sink; vec2 how;
        react(seat.xz, who, up, how, sink);
        float over = up - who.x * 0.98 - 0.01, stands = step(0.0, over), tempo = mix(0.82, 1.2, fract(who.x * 31.0)), beat = uTime * tempo + who.w * 9.0;
        float leaps = stands * step(fract(who.w * 17.3), how.x), claps = stands * (1.0 - leaps) * step(fract(who.w * 41.7), how.y), waves = stands * step(0.0, how.y) * (1.0 - leaps) * (1.0 - claps);
        float row = stands < 0.5 ? (fract(who.w * 29.1) < sink ? ${pose('sink')} : ${pose('sit')}) : leaps > 0.5 ? ${pose('leap')}
          : claps > 0.5 ? ${pose('clapOpen')} + step(0.5, fract(beat * 2.6)) : waves > 0.5 ? ${pose('waveLeft')} + step(0.5, fract(beat * 1.1)) : ${pose('stand')};
        vHigh = uv.y;
        vMapUv = vec2((who.y + mix(0.006, 0.994, uv.x)) / ${SHEET.people}.0, (row + mix(0.997, 0.003, uv.y)) / ${POSES.length}.0);`,
      '#include <begin_vertex>': `#include <begin_vertex>
        // People turn with whoever watches them, up to a point, so that nobody is seen edge on.
        vec3 eye = (cameraPosition - seat) * mat3(instanceMatrix); float turn = clamp(atan(eye.x, -eye.z), -0.95, 0.95) * 0.85;
        transformed.xz = vec2(transformed.x * cos(turn), transformed.x * sin(turn));
        // Whoever sits shifts about. Whoever leaps does so in their own time, and nobody is on their feet at once.
        transformed.x += sin(uTime * 0.7 * tempo + who.w * 40.0) * mix(0.03, 0.05, stands) * uv.y;
        transformed.y += leaps * abs(sin(beat * 4.4)) * 0.3 + claps * abs(sin(beat * 4.1)) * 0.03 - stands * 0.4 * (1.0 - smoothstep(0.0, 0.05, over));`,
    });
    // Grey clothes take the spectator's own colour.
    shader.fragmentShader = patch(shader.fragmentShader, {
      '#include <common>': `#include <common>
        varying float vHigh;`,
      '#include <color_fragment>': `
        float dyed = 1.0 - smoothstep(0.02, 0.055, max(max(sampledDiffuseColor.r, sampledDiffuseColor.g), sampledDiffuseColor.b) - min(min(sampledDiffuseColor.r, sampledDiffuseColor.g), sampledDiffuseColor.b));
        dyed *= smoothstep(0.02, 0.06, sampledDiffuseColor.g);
        diffuseColor.rgb *= mix(vec3(1.35), vColor.rgb * 2.3, dyed);
        diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(0.05, 0.42, vHigh)); // dark between the rows`,
    });
  };

  const mesh = new THREE.InstancedMesh(people, material, n), who = new Float32Array(n * 4), shade = new Float32Array(n), m = new THREE.Matrix4(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), colour = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, y, z, heading] = seats.subarray(i * 4, i * 4 + 4), k = rng.range(0.92, 1.06);
    m.makeRotationAxis(up, -heading).scale(size.setScalar(k)).setPosition(x, y, z); mesh.setMatrixAt(i, m);
    // Supporters sit mostly together: the visitors by the north end.
    const ours = SUPPORT.ours + Math.sign(z) * SUPPORT.ends, side = rng.next() >= SUPPORT.any ? 2 : rng.next() < ours ? 0 : 1;
    who.set([rng.next(), rng.int(0, SHEET.people - 1), side, rng.next()], i * 4); shade[i] = rng.range(0.75, 1.15);
  }
  people.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4));
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);

  const holders: number[] = []; for (let i = 0; i < n && holders.length < n / FLAG_FOR; i++) if (who[i * 4 + 2] < 2) holders.push(i);
  const cloth = flag(), dye = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), flags = new THREE.InstancedMesh(cloth, dye, holders.length), held = new Float32Array(holders.length * 4), second = new THREE.InstancedBufferAttribute(new Float32Array(holders.length * 3), 3);
  dye.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = patch(shader.vertexShader, {
      '#include <common>': `#include <common>
        ${REACTION_GLSL}
        attribute vec4 who; attribute vec3 second;
        varying vec3 vSecond; varying vec3 vSpot;`,
      '#include <begin_vertex>': `#include <begin_vertex>
        vec3 seat = instanceMatrix[3].xyz; float up, sink; vec2 how;
        react(seat.xz, who, up, how, sink);
        // Out along the cloth it follows the hand later and further. Without anything to cheer the flag leans on the shoulder and stirs.
        float cheer = step(0.0, how.x) * smoothstep(0.1, 0.7, up), rate = mix(0.8, 4.6, cheer), out_ = uv.x, beat = uTime * mix(0.85, 1.15, who.x) * rate + who.w * 6.28;
        float swing = sin(beat) * mix(0.12, 0.62, cheer) + mix(0.5, 0.0, cheer), ripple = sin(uTime * 6.0 + who.w * 40.0 - out_ * 7.0) * 0.09 * out_ * mix(0.6, 1.0, cheer);
        transformed.z += ripple; transformed.y -= out_ * out_ * 0.35 * (1.0 - cheer);
        transformed.xy = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * transformed.xy;
        transformed.y += mix(0.95, 1.75, cheer);
        vSecond = second; vSpot = vec3(uv, step(uv.x, -0.5));`,
    });
    shader.fragmentShader = patch(shader.fragmentShader, {
      '#include <common>': `#include <common>
        varying vec3 vSecond; varying vec3 vSpot;`,
      '#include <color_fragment>': `
        diffuseColor.rgb *= vSpot.z > 0.5 ? vec3(0.25) : mix(vColor.rgb, vSecond, step(0.5, vSpot.y));`,
    });
  };
  holders.forEach((i, k) => { mesh.getMatrixAt(i, m); flags.setMatrixAt(k, m); held.set(who.subarray(i * 4, i * 4 + 4), k * 4); });
  cloth.setAttribute('who', new THREE.InstancedBufferAttribute(held, 4)); cloth.setAttribute('second', second);
  flags.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(holders.length * 3), 3);

  const group = new THREE.Group(); group.name = 'spectators'; mesh.name = 'crowd'; flags.name = 'flags';
  for (const o of [mesh, flags]) { o.frustumCulled = false; o.matrixAutoUpdate = false; group.add(o); }
  let next = 0;
  const feel = (to: THREE.Vector4, { up: u, leap, clap, sink }: Feeling): void => { to.set(u, leap, clap, sink); };
  const crowd: Crowd = {
    group, mesh, flags, reactions: where,
    setSides(us, them) {
      const kits: Kit[] = [KITS[us], KITS[them]], pick = createRng(seed).fork('clothes');
      for (let i = 0; i < n; i++) { const side = who[i * 4 + 2]; if (side < 2) colour.set(pick.next() < 0.75 ? kits[side].shirt : kits[side].accent); else colour.set(pick.pick(PLAIN)); mesh.setColorAt(i, colour.multiplyScalar(shade[i])); }
      for (let k = 0; k < holders.length; k++) { const kit = kits[held[k * 4 + 2]]; flags.setColorAt(k, colour.set(kit.shirt)); colour.set(kit.accent).toArray(second.array, k * 3); }
      mesh.instanceColor!.needsUpdate = flags.instanceColor!.needsUpdate = second.needsUpdate = true;
    },
    react(kind, x, z, team, wait = 0) {
      const { rise, hold, fall, reach, for: own, against, others } = REACTIONS[kind];
      where[next].set(x, z, shared.uTime.value + wait, 0); curves[next].set(rise, hold, fall, reach);
      feel(feels[next * 3 + team], own); feel(feels[next * 3 + 1 - team], against); feel(feels[next * 3 + 2], others); next = (next + 1) % AT_ONCE;
    },
    setMood(v) { shared.uMood.value = v; },
    setLight(v) { material.color.setScalar(v); dye.color.setScalar(v); },
    update(t) { shared.uTime.value = t; },
    dispose() { for (const part of [people, material, cloth, dye, mesh, flags]) part.dispose(); group.removeFromParent(); },
  };
  crowd.setSides('RSA', 'NZL');
  return crowd;
}

/** One person: an upright square facing -z, with their right hand at the left of the picture. */
function upright(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), w = SHEET.width / 2, h = SHEET.height;
  g.setAttribute('position', new THREE.Float32BufferAttribute([w, 0, 0, -w, 0, 0, -w, h, 0, w, h, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [0, 0.75, -0.66]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** A flag of 1.25 by 0.8 m on a stick, held at its lower end. The stick has -1 for u. */
function flag(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), across = 8, position: number[] = [-0.014, 0, 0, 0.014, 0, 0, 0.014, 1.35, 0, -0.014, 1.35, 0], uv = [-1, 0, -1, 0, -1, 1, -1, 1], index = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i <= across; i++) for (const v of [0, 0.5, 1]) { position.push(-i / across * 1.25, 0.53 + v * 0.8, 0); uv.push(i / across, v); }
  for (let i = 0; i < across; i++) for (let j = 0; j < 2; j++) { const a = 4 + i * 3 + j, b = a + 3; index.push(a, b, b + 1, a, b + 1, a + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: position.length / 3 }, () => [0, 0.75, -0.66]).flat(), 3)); g.setIndex(index);
  return g;
}
