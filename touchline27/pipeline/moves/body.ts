/** The reference player as the pipeline and the tests see it: skeleton, skin and limbs. */
import { qApply, qMul, type Floats } from '../../src/core/math';
import type { Posed } from '../../src/anim/bodyShape';
import type { PlayerPack } from '../../src/anim/playerPack';
import { armLimbs, LEG_LIMBS, type Limb } from '../../src/anim/reach';
import { BONE, BONES } from '../../src/anim/skeleton';
import type { Rig } from '../retarget';

/** Motion is fitted to this build (eight/centre); the animator rescales it for the others. */
export const MOTION_BUILD = 3;
const N = BONES.length;

/** World rotations (71 × 4) and positions (71 × 3). */
export interface Shape { q: Float64Array; p: Float64Array }
/** `trunk` is the part of `rest` that is neither head nor limbs. `support` is all that a body can lie, kneel or stand on: everything but `arms`, which begin halfway down the upper arm, and hands. */
export type Part = 'hands' | 'arms' | 'feet' | 'rest' | 'trunk' | 'support';

interface Skin { bone: Uint8Array; at: Float32Array; weight: Float32Array; count: number }

export class RigBody {
  readonly rig: Rig;
  readonly arms: [Limb, Limb];
  readonly legs = LEG_LIMBS;
  readonly legLength: number;
  readonly armLength: number;
  /** Height of the ball of the foot when standing flat. */
  readonly ground: number;
  private readonly skin: Record<Part, Skin>;

  constructor(pack: PlayerPack, build = MOTION_BUILD) {
    const bind = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++)
      bind[i * 3 + c] = pack.bindLocal[(build * N + i) * 3 + c] + (BONES[i].parent < 0 ? 0 : bind[BONES[i].parent * 3 + c]);
    this.rig = { bind };
    this.arms = armLimbs(bind);
    const long = (a: string, b: string) => Math.hypot(...[0, 1, 2].map(c => bind[BONE[a] * 3 + c] - bind[BONE[b] * 3 + c]));
    this.legLength = long('thighL', 'calfL') + long('calfL', 'footL');
    this.armLength = long('upperArmL', 'foreArmL') + long('foreArmL', 'handL');
    this.ground = bind[BONE.toeL * 3 + 1];
    this.skin = {
      hands: skinOf(pack, build, bind, 0, n => /^(hand|thumb|index|middle|ring|little)/.test(n)),
      arms: skinOf(pack, build, bind, 1, (n, at) => /^foreArm/.test(n) || (/^upperArm/.test(n) && !shoulder(bind, n, at))),
      feet: skinOf(pack, build, bind, 1, n => /^(foot|toe)/.test(n)),
      trunk: skinOf(pack, build, bind, 1, n => /^(pelvis|spine|clavicle)/.test(n)),
      support: skinOf(pack, build, bind, 1, (n, at) => /^(pelvis|spine|clavicle|neck|head|jaw|thigh|calf|foot|toe)/.test(n) || (/^upperArm/.test(n) && shoulder(bind, n, at))),
      rest: skinOf(pack, build, bind, 1, n => !/^(hand|foot|toe|hem|shorts|ballSocket)/.test(n)),
    };
  }

  /** Local rotations to world. `root` is the pelvis position. */
  stand(rot: Floats, root: ArrayLike<number>): Shape {
    const q = new Float64Array(N * 4), p = new Float64Array(N * 3);
    q[3] = 1;
    for (let i = 1; i < N; i++) {
      const { parent } = BONES[i];
      qMul(q, i * 4, q, parent * 4, rot, i * 4);
      if (i === BONE.pelvis) { p[3] = root[0]; p[4] = root[1]; p[5] = root[2]; } else this.hang(q, p, i);
    }
    return { q, p };
  }

  /** Puts a joint where its parent carries it. */
  hang(q: Floats, p: Floats, i: number): void {
    const { parent } = BONES[i], { bind } = this.rig;
    qApply(p, i * 3, q, parent * 4, bind[i * 3] - bind[parent * 3], bind[i * 3 + 1] - bind[parent * 3 + 1], bind[i * 3 + 2] - bind[parent * 3 + 2]);
    for (let c = 0; c < 3; c++) p[i * 3 + c] += p[parent * 3 + c];
  }

  /** Where the skin is, three numbers a point. */
  points({ q, p }: Shape, part: Part): Float64Array {
    const { bone, at, weight, count } = this.skin[part], out = new Float64Array(count * 3), v = new Float64Array(3);
    for (let i = 0; i < count; i++) for (let k = i * 4; k < i * 4 + 4; k++) {
      if (weight[k] === 0) continue;
      qApply(v, 0, q, bone[k] * 4, at[k * 3], at[k * 3 + 1], at[k * 3 + 2]);
      for (let c = 0; c < 3; c++) out[i * 3 + c] += weight[k] * (p[bone[k] * 3 + c] + v[c]);
    }
    return out;
  }

  /** Height of the lowest bit of skin. With `side`, only that arm, hand or foot. */
  lowest({ q, p }: Shape, part: Part, side?: 'L' | 'R'): number {
    const { bone, at, weight, count } = this.skin[part];
    let low = Infinity;
    for (let v = 0; v < count; v++) {
      if (side && !BONES[bone[v * 4]].name.endsWith(side)) continue;
      let y = 0;
      for (let k = 0; k < 4; k++) {
        const w = weight[v * 4 + k];
        if (w === 0) continue;
        const b = bone[v * 4 + k], x = at[(v * 4 + k) * 3], h = at[(v * 4 + k) * 3 + 1], z = at[(v * 4 + k) * 3 + 2];
        const qx = q[b * 4], qy = q[b * 4 + 1], qz = q[b * 4 + 2], qw = q[b * 4 + 3];
        y += w * (p[b * 3 + 1] + 2 * (qx * qy + qw * qz) * x + (1 - 2 * (qx * qx + qz * qz)) * h + 2 * (qy * qz - qw * qx) * z);
      }
      if (y < low) low = y;
    }
    return low;
  }
}

/** Whether a spot on the upper arm is on its shoulder half. */
function shoulder(bind: Float32Array, bone: string, at: ArrayLike<number>): boolean {
  const s = bone.endsWith('L') ? 'L' : 'R', top = BONE[`upperArm${s}`] * 3, elbow = BONE[`foreArm${s}`] * 3, from = [0, 1, 2].map(c => bind[top + c]), arm = [0, 1, 2].map(c => bind[elbow + c] - from[c]);
  return arm.reduce((sum, x, c) => sum + x * (at[c] - from[c]), 0) < 0.5 * arm.reduce((sum, x) => sum + x * x, 0);
}

/** Vertices whose strongest bone passes the test, each kept relative to the bones that move it. */
function skinOf(pack: PlayerPack, build: number, bind: Float32Array, level: 0 | 1, wanted: (bone: string, at: ArrayLike<number>) => boolean): Skin {
  const l = pack.levels[level], keep: number[] = [];
  const at = (v: number) => [0, 1, 2].map(c => l.position[v * 3 + c] + l.delta[(build * l.vertices + v) * 4 + c]);
  for (let v = 0; v < l.vertices; v++) if (wanted(BONES[strongest(l.skinIndex, l.skinWeight, v)].name, at(v))) keep.push(v);
  const n = keep.length, skin: Skin = { bone: new Uint8Array(n * 4), at: new Float32Array(n * 12), weight: new Float32Array(n * 4), count: n };
  keep.forEach((v, i) => {
    const order = [0, 1, 2, 3].sort((a, b) => l.skinWeight[v * 4 + b] - l.skinWeight[v * 4 + a]);
    order.forEach((k, to) => {
      const b = l.skinIndex[v * 4 + k];
      skin.bone[i * 4 + to] = b; skin.weight[i * 4 + to] = l.skinWeight[v * 4 + k] / 255;
      for (let c = 0; c < 3; c++) skin.at[(i * 4 + to) * 3 + c] = l.position[v * 3 + c] + l.delta[(build * l.vertices + v) * 4 + c] - bind[b * 3 + c];
    });
  });
  return skin;
}
function strongest(index: Uint8Array, weight: Uint8Array, v: number): number {
  let best = 0;
  for (let k = 1; k < 4; k++) if (weight[v * 4 + k] > weight[v * 4 + best]) best = k;
  return index[v * 4 + best];
}

/** Finds the skin of both boots of a player in the last pose, three numbers a point, for checks on kicks. */
export function bootsOf(players: PlayerPack): (posed: Posed, agent: number) => Float64Array {
  const bodies = players.builds.map((_, b) => new RigBody(players, b)), o = new Float64Array(7);
  return (posed, agent) => {
    const q = new Float64Array(BONES.length * 4), p = new Float64Array(BONES.length * 3);
    for (let i = 0; i < BONES.length; i++) { posed.bone(agent, i, o); p.set(o.subarray(0, 3), i * 3); q.set(o.subarray(3), i * 4); }
    return bodies[posed.build(agent)].points({ q, p }, 'feet');
  };
}
