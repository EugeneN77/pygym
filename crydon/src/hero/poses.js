import { CONFIG } from '../config.js';
import { TAU, smooth, lerp, clamp } from '../core/rng.js';
import { Rig } from './rig.js';

/**
 * Animation authoring. Poses are written in root space (metres, +Z forward, +X hero's
 * left). A key only lists the channels it changes. Feet are [x, y, z, pitch, yaw, toe]
 * at the ankle and are keyed in clip space: root motion is subtracted while solving, so
 * a planted foot is planted by construction.
 */
const A = 0.095, D = Math.PI / 180;
export const GUARD = {
  hips: [0.0, 0.955, -0.02], hipsRot: [0.05, -0.30, 0], spine: [0.10, 0.10, 0], head: [-0.06, 0.20, 0],
  grip: [-0.10, 0.93, 0.33], blade: [0.10, -0.50, 0.86], two: 1, left: [0.36, 0.92, 0.10], fist: 0.45, space: 0, fk: 0, fkL: [0, 0], fkR: [0, 0],
  elbowR: [-0.75, -0.62, -0.35], elbowL: [0.75, -0.62, -0.30], footL: [0.13, A, 0.20, 0, 0.12, 0], footR: [-0.17, A, -0.21, 0, -0.62, 0],
};
const step = (f, z, extra = {}) => { const g = [...f]; g[2] += z; g[1] += extra.y ?? 0; g[3] += extra.p ?? 0; return g; };
const { footL: L0, footR: R0 } = GUARD;

/** Keyed clips: { dur, root: [[t, metres]], events: {name: t}, keys: [[t, {channels}], ...] } */
const KEYED = {
  attack1: { dur: 1.02, root: [[0, 0], [0.24, 0.05], [0.46, 0.72], [1.02, 0.78]], events: { swing: 0.33, hit: 0.41, combo: 0.52, free: 0.74 }, keys: [
    [0, {}],
    [0.12, { hips: [-0.03, 0.945, -0.05], hipsRot: [0.03, -0.52, 0.01], spine: [0.03, -0.30, -0.04], head: [0, 0.60, 0], grip: [-0.32, 1.19, 0.20], blade: [-0.62, 0.36, 0.48] }],
    [0.25, { hips: [-0.05, 0.94, -0.08], hipsRot: [0.02, -0.72, 0.03], spine: [-0.04, -0.72, -0.08], head: [0, 0.95, 0], grip: [-0.44, 1.40, -0.02], blade: [-0.36, 0.62, -0.70] }],
    [0.30, { hips: [-0.03, 0.92, -0.02], hipsRot: [0.06, -0.55, 0], spine: [0.02, -0.55, -0.05], head: [0, 0.85, 0], grip: [-0.47, 1.34, 0.16], blade: [-0.80, 0.42, -0.42], footL: L0, footR: R0 }],
    [0.38, { hips: [0.02, 0.88, 0.06], hipsRot: [0.14, 0.10, 0], spine: [0.20, 0.12, 0.05], head: [-0.1, -0.05, 0], grip: [-0.10, 1.16, 0.56], blade: [-0.42, -0.02, 0.91], footR: step(R0, 0.62, { y: 0.09, p: -0.1 }) }],
    [0.45, { hips: [0.05, 0.86, 0.08], hipsRot: [0.18, 0.46, 0], spine: [0.24, 0.52, 0.06], head: [-0.1, -0.55, 0], grip: [0.26, 1.00, 0.46], blade: [0.72, -0.26, 0.64], footR: [-0.15, A, 0.74, 0, -0.15, 0] }],
    [0.60, { hips: [0.06, 0.87, 0.06], hipsRot: [0.16, 0.62, 0], spine: [0.18, 0.66, 0.05], head: [-0.06, -0.85, 0], grip: [0.40, 0.97, 0.18], blade: [0.72, -0.34, -0.60], footL: L0, footR: [-0.15, A, 0.74, 0, -0.15, 0] }],
    [0.80, { hips: [0.03, 0.92, 0], hipsRot: [0.10, 0.12, 0], spine: [0.14, 0.30, 0], head: [-0.06, -0.2, 0], grip: [0.16, 0.94, 0.36], blade: [0.52, -0.50, 0.55], footL: step(L0, 0.60, { y: 0.07 }), footR: [-0.16, A, 0.70, 0, -0.35, 0] }],
    [1.02, { footL: step(L0, 0.78), footR: step(R0, 0.78) }] ] },
  attack2: { dur: 1.06, root: [[0, 0], [0.20, 0.03], [0.44, 0.66], [1.06, 0.72]], events: { swing: 0.30, hit: 0.38, combo: 0.52, free: 0.76 }, keys: [
    [0, {}],
    [0.11, { hips: [0.03, 0.94, -0.03], hipsRot: [0.05, 0.12, -0.01], spine: [0.07, 0.46, 0.04], head: [-0.03, -0.38, 0], grip: [0.18, 1.08, 0.30], blade: [0.80, 0.02, 0.42] }],
    [0.22, { hips: [0.05, 0.93, -0.03], hipsRot: [0.06, 0.55, -0.02], spine: [0.04, 0.80, 0.08], head: [0, -0.95, 0], grip: [0.40, 1.24, 0.12], blade: [0.52, 0.30, -0.80] }],
    [0.28, { hips: [0.05, 0.90, 0.0], hipsRot: [0.10, 0.45, 0], spine: [0.10, 0.66, 0.06], head: [0, -0.8, 0], grip: [0.40, 1.14, 0.28], blade: [0.88, 0.04, -0.46], footL: L0, footR: R0 }],
    [0.36, { hips: [0.0, 0.87, 0.07], hipsRot: [0.16, -0.10, 0], spine: [0.18, -0.05, -0.02], head: [-0.05, 0.1, 0], grip: [0.02, 1.10, 0.58], blade: [0.22, 0.02, 0.97], footL: step(L0, 0.58, { y: 0.09 }) }],
    [0.44, { hips: [-0.04, 0.88, 0.07], hipsRot: [0.13, -0.60, 0], spine: [0.10, -0.52, -0.05], head: [-0.05, 0.75, 0], grip: [-0.36, 1.24, 0.42], blade: [-0.82, 0.24, 0.52], footL: [0.14, A, 0.86, 0, 0.1, 0] }],
    [0.60, { hips: [-0.05, 0.90, 0.03], hipsRot: [0.08, -0.78, 0], spine: [0.02, -0.66, -0.06], head: [-0.02, 1.0, 0], grip: [-0.50, 1.34, 0.12], blade: [-0.72, 0.42, -0.55], footL: [0.14, A, 0.86, 0, 0.1, 0], footR: R0 }],
    [0.82, { hips: [0, 0.93, 0], hipsRot: [0.06, -0.42, 0], spine: [0.08, -0.16, 0], head: [-0.05, 0.45, 0], grip: [-0.30, 1.06, 0.32], blade: [-0.34, 0.05, 0.94], footR: step(R0, 0.55, { y: 0.07 }), footL: [0.14, A, 0.90, 0, 0.1, 0] }],
    [1.06, { footL: step(L0, 0.72), footR: step(R0, 0.72) }] ] },
  attack3: { dur: 1.55, root: [[0, 0], [0.34, 0.08], [0.62, 1.02], [1.55, 1.10]], events: { swing: 0.52, hit: 0.63, slam: 0.64, free: 1.12 }, keys: [
    [0, {}],
    [0.22, { hips: [0, 0.90, -0.05], hipsRot: [0.08, -0.25, 0], spine: [0.02, -0.12, 0], head: [-0.1, 0.25, 0], grip: [-0.16, 1.42, 0.30], blade: [-0.05, 0.90, 0.30] }],
    [0.44, { hips: [0, 0.98, -0.04], hipsRot: [-0.10, -0.10, 0], spine: [-0.36, 0, 0], head: [0.20, 0.08, 0], grip: [-0.05, 1.93, 0.02], blade: [0.02, 0.22, -0.97], elbowR: [-0.8, 0.2, 0.5], elbowL: [0.8, 0.2, 0.5], footL: L0, footR: step(R0, 0.15, { y: 0.04 }) }],
    [0.54, { hips: [0, 0.94, 0.08], hipsRot: [0.12, 0.02, 0], spine: [0.02, 0.02, 0], head: [0.05, 0, 0], grip: [-0.02, 1.76, 0.46], blade: [0, 0.92, 0.36], elbowR: [-0.8, -0.1, 0.3], elbowL: [0.8, -0.1, 0.3], footR: step(R0, 0.90, { y: 0.10 }), footL: L0 }],
    [0.62, { hips: [0, 0.78, 0.10], hipsRot: [0.34, 0.06, 0], spine: [0.62, 0.02, 0], head: [-0.45, 0, 0], grip: [0.0, 0.86, 0.72], blade: [0, -0.34, 0.94], footR: [-0.17, A, 1.18, 0, -0.12, 0], footL: L0 }],
    [0.70, { hips: [0, 0.74, 0.09], hipsRot: [0.38, 0.06, 0], spine: [0.70, 0.02, 0], head: [-0.55, 0, 0], grip: [0.0, 0.76, 0.70], blade: [0, -0.40, 0.92], footL: [0.14, A + 0.03, 0.24, 0.35, 0.1, 0.35], footR: [-0.17, A, 1.18, 0, -0.12, 0] }],
    [0.98, { hips: [0, 0.77, 0.07], hipsRot: [0.34, 0.03, 0], spine: [0.60, 0.02, 0], head: [-0.45, 0, 0], grip: [-0.02, 0.77, 0.68], blade: [0, -0.40, 0.92], footL: [0.14, A + 0.03, 0.26, 0.35, 0.1, 0.35], footR: [-0.17, A, 1.18, 0, -0.12, 0] }],
    [1.28, { hips: [0, 0.90, 0.01], hipsRot: [0.12, -0.12, 0], spine: [0.24, 0.05, 0], head: [-0.15, 0.1, 0], grip: [-0.08, 0.92, 0.44], blade: [0.06, -0.38, 0.92], footL: step(L0, 0.92, { y: 0.08 }), footR: [-0.17, A, 1.12, 0, -0.35, 0] }],
    [1.55, { footL: step(L0, 1.10), footR: step(R0, 1.10) }] ] },
  block: { dur: 1.6, loop: true, keys: [0, 0.8, 1.6].map((t) => [t, { hips: [0, 0.885 - (t === 0.8 ? 0.008 : 0), -0.04], hipsRot: [0.10, -0.38, 0], spine: [0.16, 0.12, 0], head: [-0.10, 0.28, 0], grip: [-0.27, 1.36 + (t === 0.8 ? 0.012 : 0), 0.40], blade: [0.93, 0.30, 0.16], elbowR: [-0.9, -0.3, -0.1], elbowL: [0.8, -0.65, 0.1], footL: [0.15, A, 0.28, 0, 0.12, 0], footR: [-0.20, A, -0.30, 0, -0.65, 0] }]) },
  hit: { dur: 0.62, root: [[0, 0], [0.18, -0.34], [0.62, -0.38]], events: { free: 0.45 }, keys: [
    [0, {}], [0.10, { hips: [0.02, 0.90, -0.13], hipsRot: [-0.14, -0.22, 0.06], spine: [-0.38, 0.06, 0.16], head: [-0.25, 0.05, 0.12], grip: [-0.14, 0.98, 0.20], blade: [-0.14, -0.22, 0.96], footL: L0, footR: step(R0, -0.22, { y: 0.06 }) }],
    [0.26, { hips: [0.02, 0.89, -0.06], hipsRot: [0.06, -0.20, 0.03], spine: [0.06, 0.12, 0.06], head: [0.10, 0.06, 0.05], grip: [-0.12, 0.94, 0.30], blade: [-0.06, -0.34, 0.94], footR: step(R0, -0.38), footL: step(L0, -0.10, { y: 0.05 }) }], [0.62, { footL: step(L0, -0.38), footR: step(R0, -0.38) }] ] },
  death: { dur: 2.7, hold: true, root: [[0, 0], [2.7, 0]], events: { knees: 0.80, fall: 1.62 }, keys: [
    [0, {}], [0.22, { hips: [0.02, 0.90, -0.10], hipsRot: [-0.12, -0.1, 0.05], spine: [-0.38, 0.30, 0.12], head: [-0.32, 0, 0.15], grip: [-0.34, 1.0, 0.26], blade: [-0.4, 0.05, 0.9], two: 0.6, footL: L0, footR: step(R0, -0.10) }],
    [0.55, { hips: [0, 0.74, -0.02], hipsRot: [0.06, -0.05, 0], spine: [0.22, 0.12, 0.05], head: [0.35, 0, 0], grip: [-0.42, 0.72, 0.24], blade: [-0.30, -0.42, 0.84], two: 0, left: [0.24, 1.10, 0.26], fist: 0.7, footL: [0.13, A + 0.02, -0.02, 0.4, 0.1, 0.4], footR: [-0.15, A + 0.02, -0.26, 0.5, -0.2, 0.5] }],
    [0.80, { hips: [0, 0.515, -0.04], hipsRot: [0.02, 0, 0], spine: [0.34, 0.06, 0], head: [0.45, 0, 0], grip: [-0.44, 0.42, 0.26], blade: [-0.30, -0.24, 0.92], two: 0, left: [0.20, 0.86, 0.30], footL: [0.14, 0.12, -0.46, 1.35, 0.05, 0.2], footR: [-0.14, 0.12, -0.46, 1.35, -0.05, 0.2] }],
    [1.25, { hips: [0, 0.505, -0.03], hipsRot: [0.10, 0, 0.02], spine: [0.42, 0.10, 0.06], head: [0.55, 0.1, 0.1], grip: [-0.45, 0.36, 0.28], blade: [-0.30, -0.22, 0.93], two: 0, left: [0.24, 0.62, 0.30], footL: [0.14, 0.12, -0.46, 1.4, 0.05, 0.1], footR: [-0.14, 0.12, -0.46, 1.4, -0.05, 0.1] }],
    [1.62, { hips: [0.02, 0.235, 0.06], hipsRot: [1.20, 0.12, 0.10], spine: [0.18, 0.12, 0.10], head: [0.10, 0.4, 0.1], grip: [-0.52, 0.13, 0.62], blade: [-0.42, -0.04, 0.91], two: 0, left: [0.44, 0.16, 0.66], fist: 0.4, elbowR: [-0.9, 0.2, -0.3], elbowL: [0.9, 0.2, -0.3], footL: [0.15, 0.11, -0.66, 1.5, 0.1, 0], footR: [-0.15, 0.11, -0.64, 1.5, -0.1, 0] }],
    [1.80, { hips: [0.02, 0.20, 0.05], hipsRot: [1.42, 0.10, 0.08], spine: [0.03, 0.10, 0.06], head: [-0.05, 0.6, 0.1], grip: [-0.54, 0.09, 0.60], blade: [-0.44, 0.0, 0.90], two: 0, left: [0.46, 0.10, 0.64], fist: 0.3, elbowR: [-0.9, 0.2, -0.3], elbowL: [0.9, 0.2, -0.3], footL: [0.16, 0.10, -0.70, 1.55, 0.15, 0], footR: [-0.16, 0.10, -0.68, 1.55, -0.12, 0] }],
    [2.7, { hips: [0.02, 0.19, 0.05], hipsRot: [1.45, 0.10, 0.08], spine: [0.0, 0.10, 0.06], head: [-0.05, 0.65, 0.1], grip: [-0.54, 0.09, 0.60], blade: [-0.44, 0.0, 0.90], two: 0, left: [0.46, 0.10, 0.64], fist: 0.25, elbowR: [-0.9, 0.2, -0.3], elbowL: [0.9, 0.2, -0.3], footL: [0.16, 0.10, -0.70, 1.55, 0.15, 0], footR: [-0.16, 0.10, -0.68, 1.55, -0.12, 0] }] ] },
  victory: { dur: 4.2, hold: true, events: { free: 1.2 }, keys: [
    [0, {}], [0.35, { hips: [0, 0.92, 0], hipsRot: [0.10, -0.2, 0], spine: [0.20, -0.1, 0], head: [0.25, 0.1, 0], grip: [-0.30, 1.0, 0.36], blade: [-0.10, 0.45, 0.88], two: 0.2, left: [0.34, 0.95, 0.12], fist: 0.7 }],
    [0.95, { hips: [0, 0.985, 0.01], hipsRot: [-0.05, -0.12, 0], spine: [-0.24, -0.12, 0.08], head: [-0.32, 0.1, 0], grip: [-0.32, 2.00, 0.10], blade: [-0.08, 0.99, 0.10], two: 0, left: [0.50, 0.98, -0.04], fist: 0.95, elbowR: [-0.9, 0.0, 0.3], footL: [0.15, A, 0.12, 0, 0.18, 0], footR: [-0.16, A, -0.12, 0, -0.4, 0] }],
    [2.15, { hips: [0, 0.985, 0.01], hipsRot: [-0.05, -0.12, 0], spine: [-0.26, -0.12, 0.08], head: [-0.34, 0.1, 0], grip: [-0.32, 2.02, 0.10], blade: [-0.06, 0.99, 0.08], two: 0, left: [0.50, 0.99, -0.05], fist: 0.95, elbowR: [-0.9, 0.0, 0.3], footL: [0.15, A, 0.12, 0, 0.18, 0], footR: [-0.16, A, -0.12, 0, -0.4, 0] }],
    [2.46, { hips: [0, 0.975, 0], hipsRot: [0, -0.06, 0], spine: [-0.10, -0.06, 0.04], head: [-0.10, 0.05, 0], grip: [-0.26, 1.74, 0.34], blade: [-0.80, 0.16, 0.55], two: 0, left: [0.36, 1.10, 0.18], fist: 0.8, elbowR: [-0.9, 0.0, 0.2], footL: [0.15, A, 0.10, 0, 0.22, 0], footR: [-0.155, A, -0.08, 0, -0.35, 0] }],
    [2.75, { hips: [0, 0.96, 0], hipsRot: [0.04, 0, 0], spine: [0.06, 0, 0], head: [0.10, 0, 0], grip: [-0.10, 1.50, 0.40], blade: [0, -0.80, 0.55], two: 0, left: [0.19, 1.34, 0.32], elbowR: [-0.9, -0.1, 0.1], elbowL: [0.9, -0.1, 0.1], footL: [0.15, A, 0.08, 0, 0.25, 0], footR: [-0.15, A, -0.02, 0, -0.3, 0] }],
    [3.10, { hips: [0, 0.965, -0.01], hipsRot: [0.05, 0, 0], spine: [0.12, 0, 0], head: [0.30, 0, 0], grip: [-0.01, 1.27, 0.40], blade: [0, -1, 0.03], two: 1, elbowR: [-0.95, -0.2, 0.05], elbowL: [0.95, -0.2, 0.05], footL: [0.15, A, 0.05, 0, 0.25, 0], footR: [-0.15, A, 0.0, 0, -0.25, 0] }],
    [4.2, { hips: [0, 0.965, -0.01], hipsRot: [0.05, 0, 0], spine: [0.14, 0, 0], head: [0.36, 0, 0], grip: [-0.01, 1.27, 0.40], blade: [0, -1, 0.03], two: 1, elbowR: [-0.95, -0.2, 0.05], elbowL: [0.95, -0.2, 0.05], footL: [0.15, A, 0.05, 0, 0.25, 0], footR: [-0.15, A, 0.0, 0, -0.25, 0] }] ] },
  kindle: { dur: 1.9, events: { touch: 0.85, free: 1.5 }, keys: [
    [0, {}], [0.45, { hips: [0, 0.90, 0.02], hipsRot: [0.14, -0.35, 0], spine: [0.20, -0.16, 0], head: [0.10, 0.3, 0], grip: [-0.40, 0.86, 0.08], blade: [-0.22, -0.36, 0.90], two: 0, left: [0.24, 1.18, 0.40], fist: 0.3 }],
    [0.85, { hips: [0.02, 0.87, 0.10], hipsRot: [0.22, -0.45, 0], spine: [0.28, -0.22, 0], head: [0.05, 0.45, 0], grip: [-0.42, 0.84, 0.02], blade: [-0.24, -0.34, 0.90], two: 0, left: [0.14, 1.38, 0.62], fist: 0.08 }],
    [1.25, { hips: [0.02, 0.88, 0.08], hipsRot: [0.18, -0.40, 0], spine: [0.20, -0.18, 0], head: [-0.05, 0.4, 0], grip: [-0.42, 0.85, 0.03], blade: [-0.24, -0.34, 0.90], two: 0, left: [0.16, 1.42, 0.56], fist: 0.12 }], [1.9, {}] ] },
  // Feet are in clip space, so while the FK tuck hides them (fk = 1) they jump to the landing spot.
  // Roll: the body turns a full 2 pi about its own hips; legs switch to an FK tuck and the
  // sword is carried in chest space, laid sideways so it clears the ground.
  roll: { dur: 0.80, root: [[0, 0], [0.12, 0.55], [0.55, 3.55], [0.80, 4.05]], events: { free: 0.62 }, keys: [
    [0, { fk: 0 }], [0.10, { hips: [0, 0.70, 0.10], hipsRot: [0.80, 0, 0], spine: [0.55, 0, 0], head: [0.5, 0, 0], grip: [-0.20, -0.24, 0.36], blade: [-0.36, -0.46, 0.81], space: 1, two: 1, left: [0.26, 0.0, 0.40], fist: 0.6, fk: 0.55, fkL: [1.5, 1.2], fkR: [0.9, 1.1] }],
    [0.22, { hips: [0, 0.42, 0.05], hipsRot: [2.20, 0, 0], spine: [0.95, 0, 0], head: [0.75, 0, 0], grip: [-0.30, -0.12, 0.34], blade: [-0.97, 0.0, 0.22], space: 1, two: 1, left: [0.26, -0.12, 0.40], fist: 0.7, fk: 1, fkL: [2.1, 2.2], fkR: [1.9, 2.1], footL: L0, footR: R0 }],
    [0.36, { hips: [0, 0.38, 0], hipsRot: [4.05, 0, 0], spine: [1.0, 0, 0], head: [0.75, 0, 0], grip: [-0.30, -0.14, 0.34], blade: [-0.98, 0.05, 0.16], space: 1, two: 1, left: [0.26, -0.14, 0.40], fist: 0.7, fk: 1, fkL: [2.15, 2.25], fkR: [2.1, 2.2], footL: step(L0, 4.05), footR: step(R0, 4.05) }],
    [0.50, { hips: [0, 0.50, -0.02], hipsRot: [5.65, 0, 0], spine: [0.75, 0, 0], head: [0.3, 0, 0], grip: [-0.30, -0.12, 0.36], blade: [-0.94, -0.12, 0.30], space: 1, two: 1, left: [0.28, -0.1, 0.40], fist: 0.6, fk: 0.75, fkL: [1.8, 1.9], fkR: [1.3, 1.8], footL: step(L0, 4.05, { y: 0.05 }), footR: step(R0, 4.05, { y: 0.10 }) }],
    [0.64, { hips: [0, 0.78, 0], hipsRot: [6.45, -0.1, 0], spine: [0.40, 0, 0], head: [-0.1, 0, 0], grip: [-0.22, -0.30, 0.36], blade: [-0.40, -0.42, 0.81], space: 1, two: 1, left: [0.30, 0.95, 0.30], fk: 0.0, footL: step(L0, 4.05), footR: step(R0, 4.05) }], [0.80, { hipsRot: [TAU + 0.05, -0.30, 0], fk: 0, footL: step(L0, 4.05), footR: step(R0, 4.05) }] ] },
};

/** Locomotion cycles are functions of phase; stance feet travel at exactly -speed. */
function gait(phi, o) {
  const T = o.T, v = o.speed, st = o.stance, half = (v * T * st) / 2;
  const foot = (p, x, s) => { p = ((p % 1) + 1) % 1; if (p < st) { const u = p / st, off = smooth(0.62, 1, u); return [x * s, A + off * o.heel, half - 2 * half * u + o.bias, lerp(-o.strike * (1 - smooth(0, 0.16, u)), o.push, off), s * o.out, off * o.push * 0.9]; }
    const u = (p - st) / (1 - st), e = u * u * (3 - 2 * u); return [x * s, A + Math.sin(Math.PI * Math.pow(u, 0.8)) * o.lift + o.heel * (1 - smooth(0, 0.3, u)), -half + 2 * half * e + o.bias, lerp(o.push * (1 - u * 0.2), -o.strike, smooth(0.25, 0.95, u)), s * o.out, (1 - smooth(0, 0.4, u)) * o.push * 0.9]; };
  const c = Math.cos(phi * TAU), s = Math.sin(phi * TAU), c2 = Math.cos(phi * TAU * 2 + o.bobPh);
  return { ...GUARD, hips: [s * o.sway, o.height + c2 * o.bob, o.bias * 0.3], hipsRot: [o.lean * 0.45, -c * o.twist, s * o.tilt], spine: [o.lean * 0.6 + c2 * 0.015, c * o.twist * 1.9 + (o.spineYaw ?? 0), -s * o.tilt * 1.2], head: [-o.lean * 0.85, -c * o.twist * 0.8 - (o.spineYaw ?? 0) * 0.7, 0], footL: foot(phi, o.width, 1), footR: foot(phi + 0.5, o.width, -1),
    two: 0, left: [0.34 + 0.03 * o.arm, o.handY + Math.abs(c) * 0.05 * o.arm + (o.arm > 0.4 ? -c * 0.12 : 0), 0.06 - c * o.arm], fist: 0.6, grip: [o.grip[0], o.grip[1] + c2 * o.bob * 1.6, o.grip[2] + c * o.arm * 0.34], blade: [o.blade[0], o.blade[1] + c2 * 0.02, o.blade[2] + c * 0.03], elbowR: [-0.55, -0.35, -0.85], elbowL: [0.45, -0.3, -0.95] };
}
const C = CONFIG.controls;
const PROC = {
  idle: { dur: 4.6, loop: true, fn: (p) => { const b = Math.sin(p * TAU), b2 = Math.sin(p * TAU + 0.9), k = Math.sin(p * TAU * 2 + 1); return { ...GUARD, hips: [0.010 * Math.sin(p * TAU + 2), 0.955 + 0.006 * b, -0.02], spine: [0.10 + 0.022 * b, 0.10, 0.006 * k], head: [-0.06 - 0.014 * b2, 0.20 + 0.03 * Math.sin(p * TAU + 4), 0], grip: [-0.10, 0.93 + 0.012 * b2, 0.33], blade: [0.10 + 0.012 * k, -0.50 + 0.010 * b2, 0.86] }; } },
  walk: { dur: 1.12, loop: true, speed: C.walkSpeed, fn: (p) => gait(p, { T: 1.12, speed: C.walkSpeed, stance: 0.62, height: 0.965, bob: 0.018, bobPh: 0.6, sway: 0.022, lean: 0.10, twist: 0.10, tilt: 0.035, lift: 0.10, heel: 0.075, strike: 0.26, push: 0.62, out: 0.10, width: 0.115, bias: 0.02, arm: 0.17, handY: 0.90, grip: [-0.37, 0.86, 0.06], blade: [-0.16, -0.42, 0.89] }) },
  run: { dur: 0.68, loop: true, speed: C.runSpeed, fn: (p) => gait(p, { T: 0.68, speed: C.runSpeed, stance: 0.33, height: 0.925, bob: 0.036, bobPh: 2.2, sway: 0.014, lean: 0.36, twist: 0.20, tilt: 0.04, lift: 0.30, heel: 0.09, strike: 0.14, push: 0.85, out: 0.05, width: 0.09, bias: -0.06, arm: 0.30, handY: 1.08, spineYaw: -0.12, grip: [-0.45, 0.97, -0.04], blade: [-0.80, -0.36, -0.30] }) },
};

// Monotone-ish cubic (Catmull-Rom with non-uniform knots) through keyed channels
function curve(ks, t, get) {
  let i = 0; while (i < ks.length - 2 && t > ks[i + 1][0]) i++; const [t1, a] = ks[i], [t2, b] = ks[i + 1], u = clamp((t - t1) / (t2 - t1)), p1 = get(a), p2 = get(b), p0 = i > 0 ? get(ks[i - 1][1]) : p1, p3 = i < ks.length - 2 ? get(ks[i + 2][1]) : p2, h = t2 - t1, h0 = i > 0 ? t2 - ks[i - 1][0] : h, h1 = i < ks.length - 2 ? ks[i + 2][0] - t1 : h;
  const one = (q0, q1, q2, q3) => { let m1 = i > 0 ? ((q2 - q0) / h0) * h : 0, m2 = i < ks.length - 2 ? ((q3 - q1) / h1) * h : 0; if ((q2 - q1) * (q1 - q0) <= 0) m1 = 0; if ((q3 - q2) * (q2 - q1) <= 0) m2 = 0; const L = 3 * Math.abs(q2 - q1); m1 = clamp(m1, -L, L); m2 = clamp(m2, -L, L); const v = u * u, w = v * u; return (2 * w - 3 * v + 1) * q1 + (w - 2 * v + u) * m1 + (-2 * w + 3 * v) * q2 + (w - v) * m2; };
  return Array.isArray(p1) ? p1.map((_, k) => one(p0[k], p1[k], p2[k], p3[k])) : one(p0, p1, p2, p3);
}
const at = (table, t) => { if (!table) return 0; const ks = table.map(([a, b]) => [a, { v: b }]); return curve(ks, t, (o) => o.v); };

/** Solve and sample every clip into flat arrays: frames x bones quaternions + hip position. */
export function bakeClips(sk) {
  const rig = new Rig(sk), rate = CONFIG.animation.bakeRate, clips = {}, n = sk.n, k = CONFIG.hero.height / 1.96, ls = CONFIG.hero.legLength;
  const fit = (P) => { const s = (v) => v.map((x) => x * k), f = (v) => [v[0] * k, v[1] * k, v[2] * k, v[3], v[4], v[5]]; P.hips = [P.hips[0] * k, P.hips[1] * k + (ls - 1) * 0.92 * k, P.hips[2] * k]; P.grip = s(P.grip); P.left = s(P.left); P.footL = f(P.footL); P.footR = f(P.footR); if (!P.space && ls !== 1) { P.grip[1] += (ls - 1) * 0.92 * k; P.left[1] += (ls - 1) * 0.92 * k; } return P; };
  const bake = (name, dur, fn, meta) => {
    const F = Math.max(2, Math.round(dur * rate) + 1), q = new Float32Array(F * n * 4), p = new Float32Array(F * 3), root = new Float32Array(F); rig.twist = {};
    for (let f = 0; f < F; f++) { const t = (f / (F - 1)) * dur; root[f] = at(meta.root, t) * k; rig.solve(fit(fn(t))); p.set([rig.hip.x, rig.hip.y, rig.hip.z], f * 3);
      for (let b = 0; b < n; b++) { const Q = rig.lq[b], o = (f * n + b) * 4; let s = 1; if (f) { const r = o - n * 4; if (q[r] * Q.x + q[r + 1] * Q.y + q[r + 2] * Q.z + q[r + 3] * Q.w < 0) s = -1; } q[o] = Q.x * s; q[o + 1] = Q.y * s; q[o + 2] = Q.z * s; q[o + 3] = Q.w * s; } }
    clips[name] = { name, dur, frames: F, q, p, root, loop: !!meta.loop, hold: !!meta.hold, speed: meta.speed ?? 0, events: meta.events ?? {}, advance: root[F - 1] };
  };
  for (const [name, c] of Object.entries(PROC)) bake(name, c.dur, (t) => c.fn(t / c.dur), c);
  for (const [name, c] of Object.entries(KEYED)) {
    const keys = c.keys.map(([t, o]) => [t, { ...GUARD, ...o }]);
    bake(name, c.dur, (t) => { const P = {}, r = at(c.root, t); for (const ch of Object.keys(GUARD)) P[ch] = curve(keys, t, (o) => o[ch]); P.footL[2] -= r; P.footR[2] -= r; for (const f of [P.footL, P.footR]) f[1] = Math.max(f[1], P.fk > 0.5 ? -1 : 0.08); return P; }, c);
  }
  return clips;
}
