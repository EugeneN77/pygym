import * as THREE from 'three';
import { BALL, ballRadius } from '../core/ball';
import { lawsOf } from '../sim/flow';
import type { MatchState, SimEvent } from '../sim/types';

const LONG = 40, ROUND = 32;
/** Panel white, the two print colours and the thread. */
const PAINT = { panel: '#f2f1ea', first: '#12305e', second: '#d6ff3f', thread: '#8d8a80' };

export interface Ball {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** World position, and a quaternion x, y, z, w. */
  place(position: ArrayLike<number>, rotation: ArrayLike<number>): void;
  setWet(wet: number): void;
  dispose(): void;
}

/** Four panels sewn together, in one draw call. The seams and the print are drawn by the shader, so they stay sharp up close. */
export function createBall(): Ball {
  const wet = { value: 0 }, geometry = shape(), material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 });
  const colour = (c: string) => ({ value: new THREE.Color(c) });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uWet: wet, uPanel: colour(PAINT.panel), uFirst: colour(PAINT.first), uSecond: colour(PAINT.second), uThread: colour(PAINT.thread) });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vBall;
        uniform float uWet;
        uniform vec3 uPanel, uFirst, uSecond, uThread;
        float tlWhere(float d, float width) { float soft = max(fwidth(d), 0.0002); return 1.0 - smoothstep(width - soft, width + soft, d); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float tlRound = length(vBall.xz), tlTurn = atan(vBall.z, vBall.x) / 1.5707963;
        float tlPanel = floor(tlTurn), tlSeam = min(fract(tlTurn), 1.0 - fract(tlTurn)) * 1.5707963 * tlRound; // metres from the nearest seam
        float tlY = abs(vBall.y), tlUp = vBall.y / ${(BALL.length / 2).toFixed(4)};
        // A band that sweeps round each half, with a thin bright line beside it.
        float tlSweep = tlY - 0.075 - 0.016 * sin(tlTurn * 6.28318 * 0.5 + (vBall.y > 0.0 ? 0.0 : 3.1416));
        vec3 tlPaint = mix(uPanel, uFirst, tlWhere(abs(tlSweep), 0.013));
        tlPaint = mix(tlPaint, uSecond, tlWhere(abs(tlSweep - 0.021), 0.0032));
        tlPaint = mix(tlPaint, uFirst, tlWhere(tlRound, 0.021));
        // Stitches along the seams, and the shade of the groove they lie in.
        float tlStitch = step(0.45, fract(vBall.y * 130.0)) * tlWhere(abs(tlSeam - 0.0032), 0.0011);
        tlPaint *= 1.0 - 0.45 * tlWhere(tlSeam, 0.0014) - 0.12 * (1.0 - smoothstep(0.0, 0.009, tlSeam));
        tlPaint = mix(tlPaint, uThread, 0.7 * tlStitch * (1.0 - smoothstep(0.0004, 0.0012, fwidth(tlSeam))));
        diffuseColor.rgb = tlPaint * (1.0 - 0.1 * uWet) * (1.0 - 0.04 * abs(tlUp));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.24, uWet);');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return {
    mesh,
    place(position, rotation) { mesh.position.fromArray(position); mesh.quaternion.fromArray(rotation as number[]); },
    setWet(v) { wet.value = v; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}

export interface Tee { readonly mesh: THREE.Mesh; update(state: MatchState, events: readonly SimEvent[]): void; dispose(): void }
/** What a ball stands on for a kick at goal. It lies there until everybody has been moved on to whatever comes next. */
export function createTee(): Tee {
  // A cup on a wide foot, metres from the middle and up.
  const rings = [[0.001, 0.02], [0.022, 0.05], [0.034, 0.066], [0.040, 0.064], [0.034, 0.03], [0.062, 0.006], [0.062, 0]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
  const geometry = new THREE.LatheGeometry(rings, 20), material = new THREE.MeshStandardMaterial({ color: PAINT.second, roughness: 0.55 }), mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; mesh.name = 'tee';
  return {
    mesh,
    update(state, events) {
      const { shot } = state; if (shot && lawsOf(state).tee) { mesh.position.set(shot.x, 0, shot.z); mesh.visible = true; } else if (!shot && events.some(moved)) mesh.visible = false;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
const moved = (e: SimEvent): boolean => e.type === 'setPiece';

function shape(): THREE.BufferGeometry {
  // Rings closer together towards the points, where the ball curves most.
  const rings = Array.from({ length: LONG + 1 }, (_, i) => { const y = -Math.cos(Math.PI * i / LONG) * BALL.length / 2; return new THREE.Vector2(ballRadius(y), y); });
  return new THREE.LatheGeometry(rings, ROUND);
}
