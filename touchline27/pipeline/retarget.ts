/** Moves motion capture onto the game skeleton. */
import { BONE, BONES } from '../src/anim/skeleton';
import { jointPositions, qaxis, qbetween, qinv, qmul, qrotate, qslerp, type Bvh, type Quat, type Vec3 } from './bvh';

const IDENTITY: Quat = [0, 0, 0, 1];
const HALF_TURN: Quat = [0, 1, 0, 0]; // source skeletons face +Z, ours faces -Z

export interface Rig { bind: Float32Array } // joint positions in the bind pose, xyz per bone

export interface Motion {
  fps: number;
  /** Local rotations: frames × 71. */
  rot: Quat[][];
  /** Pelvis position in metres, travel included. */
  root: Vec3[];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const joint = (rig: Rig, name: string): Vec3 => [...rig.bind.subarray(BONE[name] * 3, BONE[name] * 3 + 3)] as Vec3;
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const length = (v: Vec3) => Math.hypot(...v);

/** Which source joint turns each bone. Two names and a weight mean a blend of both. */
const SPINE: Record<string, [string, string, number]> = {
  pelvis: ['Hips', 'Hips', 0], spine1: ['Hips', 'LowerBack', 0.6], spine2: ['LowerBack', 'Spine', 0.4],
  spine3: ['Spine', 'Spine1', 0.3], spine4: ['Spine1', 'Spine1', 0],
  neck1: ['Neck', 'Neck', 0], neck2: ['Neck1', 'Neck1', 0], head: ['Head', 'Head', 0],
};
/** Bone, the bone at its far end, source joint, source joint at the far end. */
const LIMBS: [string, string, string, string][] = [
  ['thigh', 'calf', 'UpLeg', 'Leg'], ['calf', 'foot', 'Leg', 'Foot'],
  ['upperArm', 'foreArm', 'Arm', 'ForeArm'], ['foreArm', 'hand', 'ForeArm', 'Hand'], ['hand', 'middle1', 'Hand', 'HandIndex1'],
];

/** What the 100STYLE recordings call the joints that CMU's names mean. */
const STYLE_NAMES: Record<string, string> = {
  LowerBack: 'Chest', Spine: 'Chest2', Spine1: 'Chest4', Neck1: 'Neck',
  ...Object.fromEntries(['Left', 'Right'].flatMap(s => [
    ['Shoulder', 'Collar'], ['Arm', 'Shoulder'], ['ForeArm', 'Elbow'], ['Hand', 'Wrist'],
    ['UpLeg', 'Hip'], ['Leg', 'Knee'], ['Foot', 'Ankle'], ['ToeBase', 'Toe'],
  ].map(([cmu, style]) => [s + cmu, s + style]))),
};

/** Yaw that turns a ground direction to face -Z. */
function faceForward(x: number, z: number): Quat {
  return qaxis([0, 1, 0], Math.PI - Math.atan2(x, z));
}

/**
 * A T-pose ties the two skeletons together: every bone turns by as much as its source joint has
 * turned since then. CMU files hold it in frame 0, 100STYLE files when every joint is at zero.
 */
export function retarget(bvh: Bvh, rig: Rig, from: number, to: number, facing: 'travel' | 'hips', restPose: 'firstFrame' | 'zero' = 'firstFrame'): Motion {
  const id = (cmu: string) => {
    const name = restPose === 'zero' ? STYLE_NAMES[cmu] ?? cmu : cmu, i = bvh.joints.findIndex(j => j.name === name);
    if (i < 0) throw new Error(`source has no joint ${name}`);
    return i;
  };
  const rest = restPose === 'zero' ? bvh.joints.map(() => IDENTITY) : bvh.rotations(0), restAt = jointPositions(bvh, 0, rest);
  const side = { L: 'Left', R: 'Right' } as const;

  const align = new Map<string, Quat>();
  for (const s of ['L', 'R'] as const) {
    for (const [bone, end, source, sourceEnd] of LIMBS) {
      // 100STYLE has no joint beyond the wrist: its hands point along the forearm.
      const [near, far] = restPose === 'zero' && bone === 'hand' ? ['ForeArm', 'Hand'] : [source, sourceEnd];
      const dir = qrotate(HALF_TURN, sub(restAt[id(side[s] + far)], restAt[id(side[s] + near)]));
      align.set(bone + s, qbetween(sub(joint(rig, end + s), joint(rig, bone + s)), dir));
    }
    // Feet are flat in both poses, so only their toe-out differs.
    const toe = sub(joint(rig, `toe${s}`), joint(rig, `foot${s}`));
    const level = qaxis([0, 1, 0], Math.atan2(toe[0], -toe[2]));
    align.set(`foot${s}`, level); align.set(`toe${s}`, level);
  }

  const leg = (a: Vec3, b: Vec3, c: Vec3) => length(sub(a, b)) + length(sub(b, c));
  // Metres per file unit, stretched from the actor's legs to ours.
  const scale = leg(joint(rig, 'thighL'), joint(rig, 'calfL'), joint(rig, 'footL'))
    / leg(restAt[id('LeftUpLeg')], restAt[id('LeftLeg')], restAt[id('LeftFoot')]);
  const midHip = sub(mid(joint(rig, 'thighL'), joint(rig, 'thighR')), joint(rig, 'pelvis'));

  let yaw: Quat;
  if (facing === 'travel') {
    const d = sub(bvh.root(to), bvh.root(from));
    yaw = faceForward(d[0], d[2]);
  } else {
    const f = qrotate(bvh.rotations(Math.round((from + to) / 2))[0], [0, 0, 1]);
    yaw = faceForward(f[0], f[2]);
  }

  const motion: Motion = { fps: bvh.fps, rot: [], root: [] };
  for (let f = from; f <= to; f++) {
    const now = bvh.rotations(f), at = jointPositions(bvh, f, now);
    const turned = (name: string): Quat => {
      const i = id(name);
      return qmul(qmul(yaw, qmul(now[i], qinv(rest[i]))), qinv(HALF_TURN));
    };
    const world: Quat[] = [];
    BONES.forEach((b, i) => {
      const s = b.name.endsWith('L') ? 'L' : 'R', bare = b.name.slice(0, -1);
      const limb = LIMBS.find(l => l[0] === bare);
      if (b.name in SPINE) {
        const [p, q, t] = SPINE[b.name];
        world[i] = qslerp(turned(p), turned(q), t);
      } else if (limb) world[i] = qmul(turned(side[s] + limb[2]), align.get(b.name)!);
      else if (bare === 'clavicle') world[i] = turned(`${side[s]}Shoulder`);
      else if (bare === 'foot') world[i] = qmul(turned(`${side[s]}Foot`), align.get(b.name)!);
      else if (bare === 'toe') world[i] = qmul(turned(`${side[s]}ToeBase`), align.get(b.name)!);
      else world[i] = b.parent < 0 ? IDENTITY : world[b.parent]; // fingers, jaw, twist and kit bones ride along
    });
    motion.rot.push(BONES.map((b, i) => (b.parent < 0 ? IDENTITY : qmul(qinv(world[b.parent]), world[i]))));
    const hip = qrotate(yaw, mid(at[id('LeftUpLeg')], at[id('RightUpLeg')]));
    const carry = qrotate(world[BONE.pelvis], midHip);
    motion.root.push([0, 1, 2].map(k => hip[k] * scale - carry[k]) as Vec3);
  }
  return motion;
}

export interface FingerBend { bone: number; axis: Vec3; angle: number }

/** How each finger joint folds towards the palm, and how far for a loose fist, in radians. In bone order. */
export function fingerBends(rig: Rig): FingerBend[] {
  const bend: Record<string, [number, number, number]> = {
    thumb: [8, 18, 18], index: [42, 58, 34], middle: [50, 62, 36], ring: [54, 64, 36], little: [56, 64, 36],
  };
  const out: FingerBend[] = [];
  for (const s of ['L', 'R']) {
    const hand = joint(rig, `hand${s}`), a = sub(joint(rig, `index1${s}`), hand), b = sub(joint(rig, `little1${s}`), hand);
    const flip = s === 'L' ? -1 : 1;
    const palm: Vec3 = [flip * (a[1] * b[2] - a[2] * b[1]), flip * (a[2] * b[0] - a[0] * b[2]), flip * (a[0] * b[1] - a[1] * b[0])];
    for (const [finger, degrees] of Object.entries(bend)) {
      const u = sub(joint(rig, `${finger}2${s}`), joint(rig, `${finger}1${s}`));
      const n: Vec3 = [u[1] * palm[2] - u[2] * palm[1], u[2] * palm[0] - u[0] * palm[2], u[0] * palm[1] - u[1] * palm[0]];
      const len = length(n), axis: Vec3 = [n[0] / len, n[1] / len, n[2] / len];
      degrees.forEach((d, k) => out.push({ bone: BONE[`${finger}${k + 1}${s}`], axis, angle: d * Math.PI / 180 }));
    }
  }
  return out;
}

/** Curls the fingers towards the palm. `amount` 0 is flat, 1 is a loose fist. */
export function curlFingers(motion: Motion, rig: Rig, amount: number): void {
  for (const { bone, axis, angle } of fingerBends(rig)) {
    const q = qaxis(axis, angle * amount);
    for (const frame of motion.rot) frame[bone] = q;
  }
}

/** World position of one bone for a pelvis position and local rotations. */
export function placeBone(rig: Rig, rot: Quat[], root: Vec3, bone: number): Vec3 {
  let p: Vec3 = [0, 0, 0];
  for (let i = bone; i > 0; i = BONES[i].parent) {
    const parent = BONES[i].parent;
    const offset: Vec3 = i === BONE.pelvis ? root
      : [0, 1, 2].map(k => rig.bind[i * 3 + k] - rig.bind[parent * 3 + k]) as Vec3;
    const r = qrotate(rot[i], p);
    p = [r[0] + offset[0], r[1] + offset[1], r[2] + offset[2]];
  }
  return p;
}
