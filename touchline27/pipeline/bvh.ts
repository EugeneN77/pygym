/** Reads BVH motion capture files. */
export type Quat = [number, number, number, number];
export type Vec3 = [number, number, number];

export interface BvhJoint { name: string; parent: number; offset: Vec3 }
export interface Bvh {
  joints: BvhJoint[];
  frames: number;
  fps: number;
  /** Position of the first joint, per frame, in file units. */
  root(frame: number): Vec3;
  /** World rotation of every joint in one frame. */
  rotations(frame: number): Quat[];
}

const RAD = Math.PI / 180;

export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qinv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export const qaxis = (axis: Vec3, radians: number): Quat => {
  const s = Math.sin(radians / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(radians / 2)];
};
export const qrotate = (q: Quat, v: Vec3): Vec3 => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
/** Shortest-path blend. */
export const qslerp = (a: Quat, b: Quat, t: number): Quat => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = d < 0 ? -1 : 1;
  d = Math.min(1, d * sign);
  const angle = Math.acos(d), s = Math.sin(angle);
  const p = s < 1e-5 ? 1 - t : Math.sin((1 - t) * angle) / s, q = (s < 1e-5 ? t : Math.sin(t * angle) / s) * sign;
  const out: Quat = [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q, a[3] * p + b[3] * q];
  const len = Math.hypot(...out);
  return [out[0] / len, out[1] / len, out[2] / len, out[3] / len];
};
/** Smallest turn taking direction `a` to direction `b`. */
export const qbetween = (a: Vec3, b: Vec3): Quat => {
  const la = Math.hypot(...a), lb = Math.hypot(...b);
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  const q: Quat = [(a[1] * b[2] - a[2] * b[1]) / (la * lb), (a[2] * b[0] - a[0] * b[2]) / (la * lb), (a[0] * b[1] - a[1] * b[0]) / (la * lb), 1 + d];
  const len = Math.hypot(...q);
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
};

export function parseBvh(text: string): Bvh {
  const [head, motion] = text.split(/^MOTION\s*$/m);
  const tokens = head.split(/\s+/).filter(Boolean);
  const joints: BvhJoint[] = [], channels: { joint: number; kind: string }[] = [], stack: number[] = [];
  let endSite = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'ROOT' || t === 'JOINT') {
      joints.push({ name: tokens[++i], parent: stack.length ? stack[stack.length - 1] : -1, offset: [0, 0, 0] });
      stack.push(joints.length - 1); i++; // the opening brace
    } else if (t === 'End') { endSite = true; i += 2; }
    else if (t === 'OFFSET') {
      const at: Vec3 = [+tokens[i + 1], +tokens[i + 2], +tokens[i + 3]];
      if (!endSite) joints[stack[stack.length - 1]].offset = at;
      i += 3;
    } else if (t === 'CHANNELS') {
      const n = +tokens[++i];
      for (let k = 0; k < n; k++) channels.push({ joint: stack[stack.length - 1], kind: tokens[++i] });
    } else if (t === '}') { if (endSite) endSite = false; else stack.pop(); }
  }
  const frames = +/Frames:\s*(\d+)/.exec(motion)![1], seconds = +/Frame Time:\s*([\d.]+)/.exec(motion)![1];
  const values = Float64Array.from(motion.slice(motion.indexOf('Time:') + 5).trim().split(/\s+/).slice(1), Number);
  if (values.length !== frames * channels.length) throw new Error(`motion data has ${values.length} numbers, expected ${frames * channels.length}`);

  return {
    joints, frames, fps: Math.round(1 / seconds),
    root: f => [0, 1, 2].map(k => values[f * channels.length + k]) as Vec3,
    rotations: f => {
      const local: Quat[] = joints.map(() => [0, 0, 0, 1]);
      channels.forEach(({ joint, kind }, c) => {
        if (!kind.endsWith('rotation')) return;
        const axis: Vec3 = [kind[0] === 'X' ? 1 : 0, kind[0] === 'Y' ? 1 : 0, kind[0] === 'Z' ? 1 : 0];
        local[joint] = qmul(local[joint], qaxis(axis, values[f * channels.length + c] * RAD));
      });
      const world: Quat[] = [];
      joints.forEach((j, i) => { world[i] = j.parent < 0 ? local[i] : qmul(world[j.parent], local[i]); });
      return world;
    },
  };
}

/** World position of every joint, in file units. */
export function jointPositions(bvh: Bvh, frame: number, rotations = bvh.rotations(frame)): Vec3[] {
  const out: Vec3[] = [];
  bvh.joints.forEach((j, i) => {
    if (j.parent < 0) { out[i] = bvh.root(frame); return; }
    const o = qrotate(rotations[j.parent], j.offset), p = out[j.parent];
    out[i] = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
  });
  return out;
}
