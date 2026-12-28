/** Every body as thirteen capsules, measured from the mesh. Contact between players is worked out with these. */
import { qApply, type Floats } from '../core/math';
import type { PlayerPack } from './playerPack';
import { BONE, BONES } from './skeleton';

export const PARTS = ['head', 'chest', 'pelvis', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'calfL', 'thighR', 'calfR', 'footL', 'footR'] as const;
export type PartName = (typeof PARTS)[number];
export const PART = Object.fromEntries(PARTS.map((p, i) => [p, i])) as Record<PartName, number>;
export const COUNT = PARTS.length;
/** Bone that carries each capsule. */
export const PART_BONE: readonly number[] = PARTS.map(p => BONE[p === 'chest' ? 'spine4' : p]);

export interface BodyShape {
  /** Both ends of each capsule in its bone's own axes: 13 × 6. */
  ends: Float64Array;
  radius: Float64Array;
  /** For each hand, the middle of the palm's skin from the wrist and the way the palm faces, in the hand's own axes: 2 × 6. */
  palm: Float64Array;
}
export type BodyShapes = readonly BodyShape[];

const N = BONES.length;
/** Palm skin sits this far from the hand's bones, metres. */
const PALM = 0.024;

/** Middle of the palm's skin from the wrist, the way it faces and the way its fingers point, for one hand of a body in its bind pose. */
export function palmOfBind(bind: ArrayLike<number>, s: 'L' | 'R'): { centre: number[]; normal: number[]; fingers: number[] } {
  const wrist = BONE[`hand${s}`] * 3, to = (n: string) => [0, 1, 2].map(c => bind[BONE[n + s] * 3 + c] - bind[wrist + c]), along = to('middle1'), across = to('thumb1');
  const n = [along[1] * across[2] - along[2] * across[1], along[2] * across[0] - along[0] * across[2], along[0] * across[1] - along[1] * across[0]];
  const size = Math.hypot(...n) * ((s === 'R') === (n[0] < 0) ? 1 : -1), long = Math.hypot(...along), normal = n.map(x => x / size);
  return { centre: along.map((x, c) => x * 0.6 + normal[c] * PALM), normal, fingers: along.map(x => x / long) };
}

/** Which capsule a patch of skin belongs to. */
function partOf(bone: string): number {
  const name = bone.replace('Twist', '');
  if (/^(spine[34]|clavicle)/.test(name)) return PART.chest;
  if (/^(pelvis|spine[12])/.test(name)) return PART.pelvis;
  return PART[name.replace(/^toe/, 'foot') as PartName] ?? -1;
}

export function createShapes(pack: PlayerPack): BodyShapes {
  const l = pack.levels[1], owner = new Int8Array(l.vertices);
  for (let v = 0; v < l.vertices; v++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (l.skinWeight[v * 4 + k] > l.skinWeight[v * 4 + best]) best = k;
    owner[v] = partOf(BONES[l.skinIndex[v * 4 + best]].name);
  }
  return pack.builds.map((_, build) => {
    const bind = new Float64Array(N * 3);
    BONES.forEach((b, i) => { for (let c = 0; c < 3; c++) bind[i * 3 + c] = pack.bindLocal[(build * N + i) * 3 + c] + (b.parent < 0 ? 0 : bind[b.parent * 3 + c]); });
    const skin: number[][][] = PARTS.map(() => []);
    for (let v = 0; v < l.vertices; v++) if (owner[v] >= 0) skin[owner[v]].push([0, 1, 2].map(c => l.position[v * 3 + c] + l.delta[(build * l.vertices + v) * 4 + c]));
    const shape: BodyShape = { ends: new Float64Array(COUNT * 6), radius: new Float64Array(COUNT), palm: new Float64Array(12) };
    PARTS.forEach((part, k) => {
      const at = PART_BONE[k] * 3, joint = [bind[at], bind[at + 1], bind[at + 2]], [a, b, r] = fit(part, skin[k], joint, bind);
      for (let c = 0; c < 3; c++) { shape.ends[k * 6 + c] = a[c] - joint[c]; shape.ends[k * 6 + 3 + c] = b[c] - joint[c]; }
      shape.radius[k] = r;
    });
    // Both sides alike, so that a tackle and its mirror image work the same.
    for (const k of [PART.upperArmL, PART.foreArmL, PART.thighL, PART.calfL, PART.footL]) {
      const other = PARTS.indexOf(PARTS[k].replace(/L$/, 'R') as PartName);
      shape.radius[k] = shape.radius[other] = (shape.radius[k] + shape.radius[other]) / 2;
    }
    (['L', 'R'] as const).forEach((s, h) => { const { centre, normal } = palmOfBind(bind, s); shape.palm.set([...centre, ...normal], h * 6); });
    return shape;
  });
}

const share = (list: number[], k: number) => list.sort((a, b) => a - b)[Math.round((list.length - 1) * k)];
/** Both ends and the radius of the capsule that follows this skin best. */
function fit(part: PartName, skin: number[][], joint: number[], bind: Float64Array): [number[], number[], number] {
  const range = (c: number, trim = 0.03) => { const v = skin.map(p => p[c]); return [share(v, trim), share(v, 1 - trim)]; };
  const [x0, x1] = range(0), [y0, y1] = range(1), [z0, z1] = range(2), x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
  if (part === 'chest' || part === 'pelvis') {
    // Trunks are wider than deep, so these lie across the body.
    const r = (z1 - z0) / 2, wide = Math.max(0.01, (x1 - x0) / 2 - r);
    return [[-wide, y, z], [wide, y, z], r];
  }
  if (part === 'head') { const r = (x1 - x0 + z1 - z0) / 4; return [[0, y0 + r, z], [0, y1 - r, z], r]; }
  if (part.startsWith('foot')) { const r = (y1 - y0) / 2; return [[x, y, z1 - r], [x, y, z0 + r], r]; }
  const next = BONE[part.replace('upperArm', 'x').replace('foreArm', 'hand').replace('x', 'foreArm').replace('thigh', 'y').replace('calf', 'foot').replace('y', 'calf')] * 3;
  const end = [bind[next], bind[next + 1], bind[next + 2]], d = end.map((e, c) => e - joint[c]), long = d.reduce((s, e) => s + e * e, 0);
  const off = skin.map(p => {
    const u = Math.min(1, Math.max(0, p.reduce((s, e, c) => s + (e - joint[c]) * d[c], 0) / long));
    return Math.hypot(...p.map((e, c) => e - joint[c] - d[c] * u));
  });
  return [joint, end, share(off, 0.5)];
}

/** Puts a body's capsules where its bones are: 13 × 6 numbers in the world, from `at` on. `q` and `p` start at bone `from`. */
export function placeShape({ ends }: BodyShape, q: Floats, p: Floats, from: number, out: Float64Array, parts = COUNT, at = 0): void {
  for (let k = 0; k < parts; k++) {
    const b = from + PART_BONE[k];
    for (let e = k * 6; e < k * 6 + 6; e += 3) {
      qApply(out, at + e, q, b * 4, ends[e], ends[e + 1], ends[e + 2]);
      for (let c = 0; c < 3; c++) out[at + e + c] += p[b * 3 + c];
    }
  }
}

/**
 * How two capsules' middle lines come closest. `out` gets the way from the second to the first, a unit vector, then the
 * distance, then how far along each line that is, 0–1.
 */
export function closest(a: Float64Array, i: number, b: Float64Array, j: number, out: Float64Array): void {
  const ux = a[i + 3] - a[i], uy = a[i + 4] - a[i + 1], uz = a[i + 5] - a[i + 2], vx = b[j + 3] - b[j], vy = b[j + 4] - b[j + 1], vz = b[j + 5] - b[j + 2];
  const wx = a[i] - b[j], wy = a[i + 1] - b[j + 1], wz = a[i + 2] - b[j + 2];
  const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz;
  const apart = uu * vv - uv * uv;
  let s = apart > 1e-9 * uu * vv ? Math.min(1, Math.max(0, (uv * vw - vv * uw) / apart)) : 0.5, t = vv > 1e-12 ? (uv * s + vw) / vv : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -uw / Math.max(1e-12, uu))); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (uv - uw) / Math.max(1e-12, uu))); }
  const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t, d = Math.sqrt(x * x + y * y + z * z);
  if (d > 1e-6) { out[0] = x / d; out[1] = y / d; out[2] = z / d; } else { out[0] = 0; out[1] = 1; out[2] = 0; }
  out[3] = d; out[4] = s; out[5] = t;
}

/** Whoever knows where every player's bones are. */
export interface Posed { bone(agent: number, bone: number, out: Float64Array): void; build(agent: number): number }

const o = new Float64Array(7), near = new Float64Array(6);
export function shapeOf(shapes: BodyShapes, posed: Posed, agent: number, out: Float64Array = new Float64Array(COUNT * 6), parts: number = COUNT, at = 0): Float64Array {
  const { ends } = shapes[posed.build(agent)];
  for (let k = 0; k < parts; k++) {
    posed.bone(agent, PART_BONE[k], o);
    for (let e = k * 6; e < k * 6 + 6; e += 3) { qApply(out, at + e, o, 3, ends[e], ends[e + 1], ends[e + 2]); for (let c = 0; c < 3; c++) out[at + e + c] += o[c]; }
  }
  return out;
}
const one = new Float64Array(COUNT * 6), two = new Float64Array(COUNT * 6);
/** How deep two players cut into each other at the worst place, metres. */
export function overlap(shapes: BodyShapes, posed: Posed, a: number, b: number): number {
  const ra = shapes[posed.build(a)].radius, rb = shapes[posed.build(b)].radius;
  shapeOf(shapes, posed, a, one); shapeOf(shapes, posed, b, two);
  let worst = 0;
  for (let i = 0; i < COUNT; i++) for (let j = 0; j < COUNT; j++) { closest(one, i * 6, two, j * 6, near); worst = Math.max(worst, ra[i] + rb[j] - near[3]); }
  return worst;
}
const palm = new Float64Array(6);
/** How far a palm is from the nearest bit of another player's body, metres, inside or out. */
export function handGap(shapes: BodyShapes, posed: Posed, player: number, hand: 0 | 1, other: number): number {
  const mine = shapes[posed.build(player)].palm, { radius } = shapes[posed.build(other)];
  posed.bone(player, hand ? BONE.handR : BONE.handL, o);
  qApply(palm, 0, o, 3, mine[hand * 6], mine[hand * 6 + 1], mine[hand * 6 + 2]);
  for (let c = 0; c < 3; c++) palm[c] = palm[3 + c] = palm[c] + o[c];
  shapeOf(shapes, posed, other, two);
  let gap = Infinity;
  for (let j = 0; j < COUNT; j++) { closest(palm, 0, two, j * 6, near); gap = Math.min(gap, near[3] - radius[j]); }
  return Math.abs(gap);
}
