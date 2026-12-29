/**
 * Reads the CC0 MakeHuman body and shapes it into six rugby builds.
 *
 * MakeHuman works in decimetres and faces +Z. Everything leaving this file is in
 * metres, faces -Z and stands on y = 0.
 */
import { BONE, BONES } from '../src/anim/skeleton';
import { readFromZip } from './sources';

export interface Face { group: string; v: number[]; vt: number[] }
interface SourceBone { parent: string | null; head: number[]; tail: number[] }
export interface Base {
  positions: Float32Array;
  uvs: Float32Array;
  faces: Face[];
  groups: Record<string, { triangles: number }>;
  bones: Record<string, SourceBone>;
  /** For each source bone: [vertex, weight] pairs. */
  weights: Record<string, [number, number][]>;
  targets: Map<string, Target>;
}
export interface Target { index: Uint32Array; delta: Float32Array }

export interface BuildSpec { id: string; heightM: number; muscle: number; weight: number; height: number }

/** Muscle, weight and height run 0–1 with 0.5 as MakeHuman's average. */
export const BUILDS: readonly BuildSpec[] = [
  { id: 'prop', heightM: 1.85, muscle: 0.90, weight: 0.95, height: 0.5 },
  { id: 'hookerFlanker', heightM: 1.87, muscle: 0.90, weight: 0.70, height: 0.5 },
  { id: 'lock', heightM: 1.99, muscle: 0.85, weight: 0.65, height: 0.8 },
  { id: 'eightCentre', heightM: 1.89, muscle: 0.95, weight: 0.60, height: 0.5 },
  { id: 'halfBack', heightM: 1.77, muscle: 0.75, weight: 0.40, height: 0.35 },
  { id: 'wingFullback', heightM: 1.84, muscle: 0.85, weight: 0.45, height: 0.5 },
];

export const BODY_VERTICES = 13380;
const LEVELS = ['min', 'average', 'max'] as const;

export interface Obj { positions: Float32Array; uvs: Float32Array; faces: Face[] }

export function parseObj(text: string): Obj {
  const p: number[] = [], t: number[] = [], faces: Face[] = [];
  let group = '';
  for (const line of text.split('\n')) {
    const f = line.trim().split(/\s+/);
    if (f[0] === 'v') p.push(+f[1], +f[2], +f[3]);
    else if (f[0] === 'vt') t.push(+f[1], +f[2]);
    else if (f[0] === 'g') group = f[1] ?? '';
    else if (f[0] === 'f') {
      const v: number[] = [], vt: number[] = [];
      for (const c of f.slice(1)) { const [a, b] = c.split('/'); v.push(+a - 1); vt.push(b ? +b - 1 : 0); }
      faces.push({ group, v, vt });
    }
  }
  return { positions: Float32Array.from(p), uvs: Float32Array.from(t), faces };
}

function parseTarget(text: string): Target {
  const index: number[] = [], delta: number[] = [];
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const f = line.trim().split(/\s+/);
    if (f.length === 4) { index.push(+f[0]); delta.push(+f[1], +f[2], +f[3]); }
  }
  return { index: Uint32Array.from(index), delta: Float32Array.from(delta) };
}

/** One of MakeHuman's morphs: the vertices it moves, and how far in its own units. */
export const readTarget = async (name: string): Promise<Target> => parseTarget((await readFromZip('makehuman', `targets/${name}.target`)).toString('utf8'));

/** Splits 0–1 into weights for the min, average and max shapes. */
const split = (v: number) => {
  const lo = Math.max(0, 1 - 2 * v), hi = Math.max(0, 2 * v - 1);
  return [lo, 1 - lo - hi, hi];
};

function recipe(b: BuildSpec): [string, number][] {
  const out: [string, number][] = [['caucasian-male-young', 1]];
  const muscle = split(b.muscle), weight = split(b.weight), height = split(b.height);
  for (let m = 0; m < 3; m++) for (let w = 0; w < 3; w++) {
    const k = muscle[m] * weight[w];
    if (k < 1e-6) continue;
    const body = `male-young-${LEVELS[m]}muscle-${LEVELS[w]}weight`;
    out.push([`universal-${body}`, k], [`proportions/${body}-idealproportions`, k * 0.6]);
    if (height[0] > 0) out.push([`height/${body}-minheight`, k * height[0]]);
    if (height[2] > 0) out.push([`height/${body}-maxheight`, k * height[2]]);
  }
  return out;
}

export async function loadBase(): Promise<Base> {
  const text = async (path: string) => (await readFromZip('makehuman', path)).toString('utf8');
  const obj = parseObj(await text('3dobjs/base.obj'));
  const groups: Base['groups'] = {};
  for (const f of obj.faces) (groups[f.group] ??= { triangles: 0 }).triangles += f.v.length - 2;

  const rig = JSON.parse(await text('rigs/default.mhskel'));
  const bones: Base['bones'] = {};
  for (const [name, b] of Object.entries<any>(rig.bones))
    bones[name] = { parent: b.parent, head: rig.joints[b.head], tail: rig.joints[b.tail] };
  const { weights } = JSON.parse(await text('rigs/default_weights.mhw'));

  const names = new Set(BUILDS.flatMap(b => recipe(b).map(([n]) => n)));
  const targets = new Map<string, Target>();
  for (const n of names) targets.set(n, await readTarget(`macrodetails/${n}`));
  return { ...obj, groups, bones, weights, targets };
}

const FINGER_SOURCE = ['thumb', 'index', 'middle', 'ring', 'little'];

/** Which game bone each MakeHuman bone's skin belongs to. */
export function gameBoneOf(base: Base, source: string): string {
  const side = source.endsWith('.L') ? 'L' : source.endsWith('.R') ? 'R' : '';
  const n = source.replace(/\.[LR]$/, '');
  if (n === 'root' || n === 'pelvis') return 'pelvis';
  if (n === 'spine05') return 'spine1';
  if (n === 'spine04') return 'spine2';
  if (n === 'spine03' || n === 'spine02' || n === 'breast') return 'spine3';
  if (n === 'spine01') return 'spine4';
  if (n === 'neck01') return 'neck1';
  if (n === 'neck02' || n === 'neck03') return 'neck2';
  if (n === 'clavicle' || n === 'shoulder01') return `clavicle${side}`;
  // Twist bones take the half of the limb nearest the body for thigh and upper arm,
  // where skin must not follow the limb's full twist, and the wrist half of the forearm.
  if (n === 'upperarm01') return `upperArmTwist${side}`;
  if (n === 'upperarm02') return `upperArm${side}`;
  if (n === 'lowerarm01') return `foreArm${side}`;
  if (n === 'lowerarm02') return `foreArmTwist${side}`;
  if (n === 'wrist' || n.startsWith('metacarpal')) return `hand${side}`;
  const finger = /^finger(\d)-(\d)$/.exec(n);
  if (finger) return `${FINGER_SOURCE[+finger[1] - 1]}${finger[2]}${side}`;
  if (n === 'upperleg01') return `thighTwist${side}`;
  if (n === 'upperleg02') return `thigh${side}`;
  if (n === 'lowerleg01' || n === 'lowerleg02') return `calf${side}`;
  if (n === 'foot') return `foot${side}`;
  if (n.startsWith('toe')) return `toe${side}`;
  for (let b: string | null = source; b; b = base.bones[b].parent) if (b === 'jaw') return 'jaw';
  return 'head';
}

/** Four strongest bones per source vertex, normalised. */
export function gameWeights(base: Base): { index: Uint8Array; weight: Float32Array } {
  const count = base.positions.length / 3;
  const sums: Map<number, number>[] = Array.from({ length: count }, () => new Map());
  for (const [source, pairs] of Object.entries(base.weights)) {
    const bone = BONE[gameBoneOf(base, source)];
    for (const [v, w] of pairs) sums[v].set(bone, (sums[v].get(bone) ?? 0) + w);
  }
  return packWeights(sums);
}

export function packWeights(sums: Map<number, number>[]): { index: Uint8Array; weight: Float32Array } {
  const index = new Uint8Array(sums.length * 4), weight = new Float32Array(sums.length * 4);
  sums.forEach((m, v) => {
    const top = [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0);
    if (total <= 0) { index[v * 4] = BONE.head; weight[v * 4] = 1; return; }
    top.forEach(([b, w], i) => { index[v * 4 + i] = b; weight[v * 4 + i] = w / total; });
  });
  return { index, weight };
}

export interface ShapedBody { positions: Float32Array; bindPositions: Float32Array; /** Metres for one of MakeHuman's units. */ scale: number }

export function shapeBody(base: Base, build: BuildSpec): ShapedBody {
  const p = Float32Array.from(base.positions);
  for (const [name, k] of recipe(build)) {
    const t = base.targets.get(name)!;
    for (let i = 0; i < t.index.length; i++) for (let c = 0; c < 3; c++)
      p[t.index[i] * 3 + c] += t.delta[i * 3 + c] * k;
  }
  let min = Infinity, max = -Infinity;
  for (let v = 0; v < BODY_VERTICES; v++) { min = Math.min(min, p[v * 3 + 1]); max = Math.max(max, p[v * 3 + 1]); }
  const s = build.heightM / (max - min);
  for (let v = 0; v < p.length; v += 3) {
    p[v] *= -s; p[v + 1] = (p[v + 1] - min) * s; p[v + 2] *= -s;
  }
  return { positions: p, bindPositions: bindPositions(base, p), scale: s };
}

type Vec = [number, number, number];

function bindPositions(base: Base, p: Float32Array): Float32Array {
  const centre = (vs: number[]): Vec => {
    const c: Vec = [0, 0, 0];
    for (const v of vs) for (let i = 0; i < 3; i++) c[i] += p[v * 3 + i] / vs.length;
    return c;
  };
  const head = (b: string) => centre(base.bones[b].head), tail = (b: string) => centre(base.bones[b].tail);
  const at = new Map<string, Vec>([
    ['root', [0, 0, 0]], ['pelvis', head('spine05')], ['spine1', head('spine05')], ['spine2', head('spine04')],
    ['spine3', head('spine03')], ['spine4', head('spine01')], ['neck1', head('neck01')], ['neck2', head('neck02')],
    ['head', head('head')], ['jaw', head('jaw')],
  ]);
  for (const S of ['L', 'R']) {
    const h = (b: string) => head(`${b}.${S}`);
    at.set(`clavicle${S}`, h('clavicle'));
    at.set(`upperArm${S}`, h('upperarm01')); at.set(`upperArmTwist${S}`, h('upperarm01'));
    at.set(`foreArm${S}`, h('lowerarm01')); at.set(`foreArmTwist${S}`, h('lowerarm02'));
    at.set(`hand${S}`, h('wrist'));
    FINGER_SOURCE.forEach((f, i) => { for (let j = 1; j <= 3; j++) at.set(`${f}${j}${S}`, h(`finger${i + 1}-${j}`)); });
    at.set(`thigh${S}`, h('upperleg01')); at.set(`thighTwist${S}`, h('upperleg01'));
    at.set(`calf${S}`, h('lowerleg01')); at.set(`foot${S}`, h('foot'));
    at.set(`toe${S}`, tail(`foot.${S}`));
    const hip = h('upperleg01'), knee = h('lowerleg01');
    const mid: Vec = [0, 1, 2].map(i => hip[i] + (knee[i] - hip[i]) * 0.35) as Vec;
    at.set(`shortsFront${S}`, [mid[0], mid[1], mid[2] - 0.09]);
    at.set(`shortsBack${S}`, [mid[0], mid[1], mid[2] + 0.09]);
  }
  const wrist = at.get('handR')!, knuckle = at.get('middle1R')!, thumb = at.get('thumb1R')!;
  // The palm looks from the back of the hand towards the ball; estimated from the hand's own plane.
  const a: Vec = [knuckle[0] - wrist[0], knuckle[1] - wrist[1], knuckle[2] - wrist[2]];
  const b: Vec = [thumb[0] - wrist[0], thumb[1] - wrist[1], thumb[2] - wrist[2]];
  const n: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = Math.hypot(...n), inward = n[0] < 0 ? 1 : -1;
  at.set('ballSocket', [0, 1, 2].map(i => (wrist[i] + knuckle[i]) / 2 + (n[i] / len) * inward * 0.09) as Vec);
  const hip = at.get('pelvis')!;
  at.set('hemFront', [0, hip[1], hip[2] - 0.13]); at.set('hemBack', [0, hip[1], hip[2] + 0.13]);
  at.set('hemL', [-0.17, hip[1], hip[2]]); at.set('hemR', [0.17, hip[1], hip[2]]);

  const out = new Float32Array(BONES.length * 3);
  BONES.forEach((bone, i) => out.set(at.get(bone.name)!, i * 3));
  return out;
}

/** A garment, boot or hairstyle placed on a shaped body. */
export interface FittedPart { positions: Float32Array; uvs: Float32Array; faces: Face[]; anchors: Uint32Array; hides: Set<number> }

interface Clothes { obj: Obj; anchors: Uint32Array; weights: Float32Array; offsets: Float32Array; scale: number[][]; hides: Set<number> }
const clothesCache = new Map<string, Clothes>();

async function loadClothes(path: string): Promise<Clothes> {
  const cached = clothesCache.get(path);
  if (cached) return cached;
  const lines = (await readFromZip('mhAssets', path)).toString('utf8').split('\n');
  const anchors: number[] = [], weights: number[] = [], offsets: number[] = [], scale: number[][] = [[], [], []];
  const hides = new Set<number>();
  let mode = '', objFile = '';
  for (const line of lines) {
    const f = line.trim().split(/\s+/);
    if (f[0] === 'obj_file') objFile = f[1];
    else if (/^[xyz]_scale$/.test(f[0])) scale['xyz'.indexOf(f[0][0])] = f.slice(1).map(Number);
    else if (f[0] === 'verts') mode = 'verts';
    else if (f[0] === 'delete_verts') mode = 'delete';
    else if (mode === 'verts' && f.length === 9 && !Number.isNaN(+f[0])) {
      anchors.push(+f[0], +f[1], +f[2]); weights.push(+f[3], +f[4], +f[5]); offsets.push(+f[6], +f[7], +f[8]);
    } else if (mode === 'verts' && f.length === 1 && f[0] !== '' && !Number.isNaN(+f[0])) {
      anchors.push(+f[0], +f[0], +f[0]); weights.push(1, 0, 0); offsets.push(0, 0, 0);
    } else if (mode === 'delete') {
      for (let i = 0; i < f.length; i++) {
        if (f[i] === '-') { for (let v = +f[i - 1]; v <= +f[i + 1]; v++) hides.add(v); }
        else if (f[i] !== '' && !Number.isNaN(+f[i])) hides.add(+f[i]);
      }
    }
  }
  const obj = parseObj((await readFromZip('mhAssets', path.replace(/[^/]+$/, objFile))).toString('utf8'));
  if (obj.positions.length !== anchors.length) throw new Error(`${path}: ${anchors.length / 3} fits for ${obj.positions.length / 3} vertices`);
  const c: Clothes = { obj, anchors: Uint32Array.from(anchors), weights: Float32Array.from(weights), offsets: Float32Array.from(offsets), scale, hides };
  clothesCache.set(path, c);
  return c;
}

/** Fits a MakeHuman garment to a body: each vertex rides on three body vertices plus an offset. */
export async function fitClothes(path: string, body: Float32Array): Promise<FittedPart> {
  const c = await loadClothes(path);
  // Offsets are stored in units measured between two body vertices along each axis.
  // Model space is turned half way round from MakeHuman's, so x and z offsets flip.
  const unit = c.scale.map(([a, b, d], i) => (Math.abs(body[a * 3 + i] - body[b * 3 + i]) / d) * (i === 1 ? 1 : -1));
  const positions = new Float32Array(c.anchors.length);
  for (let v = 0; v < positions.length; v += 3) for (let i = 0; i < 3; i++) {
    let x = c.offsets[v + i] * unit[i];
    for (let k = 0; k < 3; k++) x += body[c.anchors[v + k] * 3 + i] * c.weights[v + k];
    positions[v + i] = x;
  }
  return { positions, uvs: c.obj.uvs, faces: c.obj.faces, anchors: c.anchors, hides: c.hides };
}
