/**
 * What tells the players apart: eight heads, ten hairstyles and a scrum cap.
 *
 * Heads and hair come from MakeHuman's CC0 morphs and styles. A head is a table of
 * offsets on the shared body, like a build, and each hairstyle fits every build and every head.
 */
import { BONE } from '../src/anim/skeleton';
import { smoothstep } from '../src/core/math';
import { BODY_VERTICES, fitClothes, readTarget, type Base, type Face, type ShapedBody } from './makehuman';

/** Morphs and how much of each. `african` and `asian` turn the whole face that way, `*` stands for both sides. */
export interface HeadSpec { readonly id: string; readonly shape: readonly (readonly [morph: string, amount: number])[] }
export const HEADS: readonly HeadSpec[] = [
  { id: 'broad', shape: [['african', 1], ['head/head-square', 0.9], ['chin/chin-width-incr', 0.7], ['chin/chin-prominent-incr', 0.3], ['nose/nose-scale-horiz-incr', 0.5], ['cheek/*-cheek-bones-incr', 0.6], ['forehead/forehead-scale-vert-decr', 0.12], ['head/head-scale-vert-decr', 0.26], ['head/head-scale-depth-decr', 0.06], ['head/head-back-scale-depth-decr', 0.12]] },
  { id: 'long', shape: [['african', 0.7], ['head/head-rectangular', 0.9], ['chin/chin-height-incr', 0.5], ['nose/nose-scale-vert-incr', 0.5], ['cheek/*-cheek-volume-decr', 0.4], ['head/head-scale-horiz-decr', 0.28], ['head/head-scale-vert-incr', 0.09], ['head/head-back-scale-depth-incr', 0.09]] },
  { id: 'round', shape: [['african', 0.8], ['head/head-round', 0.9], ['head/head-fat-incr', 0.5], ['forehead/forehead-trans-forward', 0.35], ['nose/nose-width3-incr', 0.8], ['chin/chin-height-decr', 0.4], ['head/head-scale-horiz-decr', 0.38], ['head/head-scale-vert-decr', 0.04], ['head/head-scale-depth-incr', 0.08], ['head/head-back-scale-depth-incr', 0.45]] },
  { id: 'square', shape: [['head/head-square', 1], ['chin/chin-width-incr', 0.8], ['chin/chin-prominent-incr', 0.4], ['nose/nose-hump-incr', 0.8], ['eyebrows/eyebrows-trans-forward', 0.25], ['ears/*-ear-wing-incr', 0.4], ['head/head-scale-horiz-incr', 0.09], ['head/head-scale-vert-incr', 0.34], ['head/head-scale-depth-incr', 0.15]] },
  { id: 'lean', shape: [['head/head-oval', 0.7], ['cheek/*-cheek-volume-decr', 0.7], ['nose/nose-scale-vert-incr', 0.6], ['nose/nose-scale-depth-incr', 0.5], ['chin/chin-prominent-incr', 0.3], ['head/head-scale-horiz-decr', 0.24], ['head/head-scale-depth-decr', 0.15], ['head/head-back-scale-depth-decr', 0.13]] },
  { id: 'heavy', shape: [['head/head-fat-incr', 0.9], ['head/head-round', 0.5], ['nose/nose-volume-incr', 0.6], ['chin/chin-height-decr', 0.4], ['ears/*-ear-scale-incr', 0.4], ['head/head-scale-horiz-incr', 0.19], ['head/head-scale-vert-decr', 0.15], ['head/head-scale-depth-decr', 0.13], ['head/head-back-scale-depth-decr', 0.05]] },
  { id: 'islander', shape: [['asian', 0.5], ['african', 0.45], ['head/head-square', 0.7], ['nose/nose-scale-horiz-incr', 0.5], ['chin/chin-width-incr', 0.5], ['head/head-scale-horiz-incr', 0.38], ['head/head-scale-vert-decr', 0.03], ['head/head-scale-depth-incr', 0.35], ['head/head-back-scale-depth-incr', 0.11]] },
  { id: 'narrow', shape: [['asian', 0.62], ['head/head-diamond', 0.6], ['cheek/*-cheek-bones-incr', 0.5], ['chin/chin-triangle', 0.4], ['head/head-scale-horiz-decr', 0.09], ['head/head-scale-vert-decr', 0.04], ['head/head-scale-depth-decr', 0.03]] },
];
/** The build that heads are made on. */
export const HEAD_BUILD = 3;

/** For each head, how far every vertex of MakeHuman's body moves, metres. Nothing below the collar moves. */
export async function headOffsets(base: Base, body: ShapedBody): Promise<Float32Array[]> {
  const n = base.positions.length / 3, { positions: p, scale } = body, neck: number[] = [];
  for (let v = 0; v < BODY_VERTICES; v++) if (p[v * 3 + 1] > 1.57 && p[v * 3 + 1] < 1.62 && Math.abs(p[v * 3]) < 0.1) neck.push(v);
  const add = async (to: Float32Array, morph: string, k: number) => { const t = await readTarget(morph); for (let i = 0; i < t.index.length; i++) for (let c = 0; c < 3; c++) to[t.index[i] * 3 + c] += t.delta[i * 3 + c] * k; };
  return Promise.all(HEADS.map(async ({ shape }) => {
    const by = new Float32Array(n * 3);
    for (const [morph, k] of shape) if (morph === 'african' || morph === 'asian') {
      await add(by, `macrodetails/${morph}-male-young`, k); await add(by, 'macrodetails/caucasian-male-young', -k);
    }
    // These two change the whole body, so the head is put back on its own neck.
    for (let c = 0; c < 3; c++) { const off = neck.reduce((sum, v) => sum + by[v * 3 + c], 0) / neck.length; for (let v = 0; v < n; v++) by[v * 3 + c] -= off; }
    for (const [morph, k] of shape) if (morph.includes('/')) for (const side of morph.includes('*') ? ['l', 'r'] : ['']) await add(by, morph.replace('*', side), k);
    for (let v = 0; v < n; v++) {
      // The chin hangs in front of the collar, so there more of it may move.
      const share = smoothstep(1.615, 1.685, p[v * 3 + 1] + 0.6 * Math.max(0, -p[v * 3 + 2] - 0.08)) * scale;
      by[v * 3] *= -share; by[v * 3 + 1] *= share; by[v * 3 + 2] *= -share;
    }
    return by;
  }));
}

/** A hairstyle: one of MakeHuman's, and what the barber does to it. Places are metres from the head joint. */
interface Style {
  readonly id: string; readonly from: string;
  /** How far hair stands off the scalp, 1 as it comes. */
  readonly depth?: (x: number, y: number, z: number) => number;
  /** Hair over the forehead is drawn up to here. */
  readonly fringe?: number;
  /** Hair below this is drawn up until it ends there. */
  readonly end?: number;
  /** Cuts away hair where this is negative. */
  readonly keep?: (x: number, y: number, z: number) => number;
}
/** In the order the game numbers them. The first four are short. */
export const STYLES: readonly Style[] = [
  { id: 'crop', from: 'short01' }, { id: 'waves', from: 'short02' }, { id: 'parted', from: 'short03', fringe: 0.085 }, { id: 'swept', from: 'short04' }, { id: 'curls', from: 'afro01' },
  { id: 'undercut', from: 'short01', keep: (_, y, z) => y - 0.098 + 0.02 * smoothstep(-0.09, 0.05, z) },
  { id: 'mohawk', from: 'short02', depth: x => 1.5 * smoothstep(0.042, 0.012, Math.abs(x)), keep: (x, y, z) => Math.min(0.046 - Math.abs(x), y - 0.11 + 0.1 * smoothstep(-0.02, 0.06, z)) },
  { id: 'cornrows', from: 'afro01', depth: () => 0.3 },
  { id: 'ponytail', from: 'ponytail01', end: -0.115 },
  { id: 'long', from: 'long01', depth: () => 0.72, keep: (x, y, z) => y + 0.072 - 0.006 * Math.sin(x * 260) * Math.sin(z * 190 + 1) },
];

/** The pictures of hair, some of which serve several styles. The scrum cap's comes last. */
export const PICTURES = [...new Set(STYLES.map(s => s.from))];
export const pictureOf = (style: number): number => (style < STYLES.length ? PICTURES.indexOf(STYLES[style].from) : PICTURES.length);

/** Least room between hair and skin, metres. */
const CLEAR = 0.0045;

/** Something worn on the head, placed on every shape. */
export interface Worn { positions: Float32Array[]; uvs: Float32Array; faces: Face[]; keep?: Style['keep'] }

/** One hairstyle on every shape. `heads` has how high each shape's head joint is. */
export async function styleOn({ from: name, depth, fringe, end, keep }: Style, base: Base, shapes: readonly Float32Array[], heads: readonly number[]): Promise<Worn> {
  const fits = await Promise.all(shapes.map(s => fitClothes(`hair/${name}/${name}.mhclo`, s)));
  // The nearest spot of skin to every hair, and the way that skin faces.
  const own = shapes[HEAD_BUILD], hair = fits[HEAD_BUILD].positions, skull = base.faces.filter(f => f.group === 'body' && f.v.every(v => own[v * 3 + 1] > heads[HEAD_BUILD] - 0.05)), scalp = [...new Set(skull.flatMap(f => f.v))], roots = new Int32Array(hair.length / 3), out = new Float32Array(own.length);
  for (const { v: [a, b, c], v } of skull) {
    const n = cross(own, a * 3, b * 3, c * 3); for (const w of v) for (let i = 0; i < 3; i++) out[w * 3 + i] += n[i];
  }
  for (let i = 0; i < hair.length; i += 3) {
    let near = 0, least = Infinity; for (const v of scalp) { const d = (own[v * 3] - hair[i]) ** 2 + (own[v * 3 + 1] - hair[i + 1]) ** 2 + (own[v * 3 + 2] - hair[i + 2]) ** 2; if (d < least) { least = d; near = v; } }
    roots[i / 3] = near; if (!depth) continue;
    const far = Math.sqrt(least), k = (0.004 + depth(hair[i], hair[i + 1] - heads[HEAD_BUILD], hair[i + 2]) * far) / Math.max(far, 0.004); fits.forEach(({ positions: p }, s) => { for (let c = 0; c < 3; c++) p[i + c] = shapes[s][near * 3 + c] + (p[i + c] - shapes[s][near * 3 + c]) * k; });
  }
  fits.forEach(({ positions: p }, k) => {
    /** Squeezes everything below a height, down to the lowest hair, into the few centimetres above it. */
    const draw = (to: number, room: number, share: (x: number, z: number) => number) => {
      let low = Infinity; for (let i = 0; i < p.length; i += 3) if (share(p[i], p[i + 2]) > 0.5) low = Math.min(low, p[i + 1]);
      if (low < to) for (let i = 0; i < p.length; i += 3) if (p[i + 1] < to + room) p[i + 1] += (to + room - p[i + 1]) * (1 - room / (to + room - low)) * share(p[i], p[i + 2]);
    };
    if (fringe !== undefined) draw(heads[k] + fringe, 0.04, (x, z) => smoothstep(-0.05, -0.08, z) * smoothstep(0.08, 0.062, Math.abs(x)));
    if (end !== undefined) draw(heads[k] + end, 0.12, () => 1);
    // Big skulls would come through hair that lies flat.
    roots.forEach((v, h) => {
      const n = Math.hypot(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]) || 1; let high = 0; for (let c = 0; c < 3; c++) high += (p[h * 3 + c] - shapes[k][v * 3 + c]) * out[v * 3 + c] / n;
      if (high < CLEAR) for (let c = 0; c < 3; c++) p[h * 3 + c] += (CLEAR - high) * out[v * 3 + c] / n;
    });
  });
  return { positions: fits.map(f => f.positions), uvs: fits[0].uvs, faces: fits[0].faces, ...(keep && { keep }) };
}

const RINGS = 16, ROUND = 40, STRAP = 24;
/** Where a scrum cap ends, as an angle down from the crown: above the brows, below the ears, at the nape. */
const rim = (round: number) => {
  const t = Math.abs(round) / Math.PI, points: [number, number][] = [[0, 1.12], [0.2, 1.17], [0.33, 1.5], [0.43, 2.12], [0.6, 2.16], [0.72, 1.98], [1, 1.96]];
  const i = Math.max(1, points.findIndex(([at]) => at >= t)), [a, b] = [points[i - 1], points[i]];
  return a[1] + (b[1] - a[1]) * smoothstep(a[0], b[0], t);
};

/** A padded scrum cap: a dome that clears the skull and the ears, and a strap under the chin. */
export function capOn(base: Base, shapes: readonly Float32Array[], heads: readonly number[]): Worn {
  const skull = base.faces.filter(f => f.group === 'body' && f.v.every(v => shapes[HEAD_BUILD][v * 3 + 1] > 1.6 && Math.abs(shapes[HEAD_BUILD][v * 3]) < 0.13));
  const tris = skull.flatMap(f => f.v.slice(2).map((_, i) => [f.v[0], f.v[i + 1], f.v[i + 2]]));
  const uvs: number[] = [], faces: Face[] = [], grid = (r: number, a: number) => r * ROUND + (a + ROUND) % ROUND;
  for (let r = 0; r <= RINGS; r++) for (let a = 0; a < ROUND; a++) {
    const round = a / ROUND * 2 * Math.PI, out = r / RINGS * 0.5;
    uvs.push(0.5 + Math.sin(round) * out, 0.5 + Math.cos(round) * out);
  }
  for (let r = 0; r < RINGS; r++) for (let a = 0; a < ROUND; a++) { const v = [grid(r, a), grid(r, a + 1), grid(r + 1, a + 1), grid(r + 1, a)]; faces.push({ group: 'cap', v, vt: v }); }
  const first = (RINGS + 1) * ROUND;
  for (let i = 0; i <= STRAP; i++) for (const side of [0, 1]) uvs.push(0.01 + 0.02 * side, 0.01 + 0.03 * i / STRAP); // the plain corner of the picture
  for (let i = 0; i < STRAP; i++) { const at = first + i * 2, v = [at, at + 1, at + 3, at + 2]; faces.push({ group: 'cap', v, vt: v }); }

  const positions = shapes.map((shape, k) => {
    const out = new Float32Array((first + (STRAP + 1) * 2) * 3), middle = [0, heads[k] + 0.055, -0.045];
    /** How far the skin is from `from` along `d`. */
    const reach = (from: number[], d: number[]) => { let far = 0; for (const [a, b, c] of tris) { const t = ray(from, d, shape, a * 3, b * 3, c * 3); if (t > far && t < 0.17) far = t; } return far; };
    const way = (down: number, round: number) => [Math.sin(down) * Math.sin(round), Math.cos(down), -Math.sin(down) * Math.cos(round)];
    const raw = new Float32Array((RINGS + 1) * ROUND);
    for (let r = 0; r <= RINGS; r++) for (let a = 0; a < ROUND; a++) { const round = (a > ROUND / 2 ? a - ROUND : a) / ROUND * 2 * Math.PI; raw[grid(r, a)] = reach(middle, way(rim(round) * r / RINGS, round)); }
    // Ears and brows would make dents, so every spot stands as far out as its neighbours do, and then all is smoothed.
    const pass = (from: Float32Array, use: (near: number[]) => number) => from.map((_, i) => {
      const r = Math.floor(i / ROUND), a = i % ROUND, near: number[] = [];
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) near.push(from[r + y < 0 ? grid(-1 - r - y, a + x + ROUND / 2) : grid(Math.min(RINGS, r + y), a + x)]);
      return use(near);
    });
    let radius = pass(raw, near => Math.max(...near)); for (let i = 0; i < 3; i++) radius = pass(radius, near => near.reduce((s, x) => s + x, 0) / near.length);
    for (let r = 0; r <= RINGS; r++) for (let a = 0; a < ROUND; a++) {
      const round = (a > ROUND / 2 ? a - ROUND : a) / ROUND * 2 * Math.PI, d = way(rim(round) * r / RINGS, round), at = grid(r, a), far = Math.max(radius[at], raw[at]) + (r === RINGS ? 0.003 : 0.008);
      for (let c = 0; c < 3; c++) out[at * 3 + c] = middle[c] + d[c] * far;
    }
    const under = [0, heads[k] - 0.035, -0.075];
    for (let i = 0; i <= STRAP; i++) for (const side of [0, 1]) {
      const a = -0.55 + i / STRAP * (Math.PI + 1.1), d = [-Math.cos(a), -Math.sin(a) * 0.86, -Math.max(0, Math.sin(a)) * 0.42], from = [under[0], under[1], under[2] + (side - 0.5) * 0.016], far = reach(from, d.map(x => x / Math.hypot(...d))) + 0.003;
      for (let c = 0; c < 3; c++) out[(first + i * 2 + side) * 3 + c] = from[c] + d[c] / Math.hypot(...d) * far;
    }
    return out;
  });
  return { positions, uvs: Float32Array.from(uvs), faces };
}

/** The way a triangle faces, as long as twice its area. */
function cross(p: Float32Array, a: number, b: number, c: number): [number, number, number] {
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

/** Distance to a triangle along `d`, or -1. */
function ray(o: readonly number[], d: readonly number[], p: Float32Array, a: number, b: number, c: number): number {
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-14) return -1;
  const sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) return -1;
  const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
  return w < 0 || u + w > 1 ? -1 : (vx * qx + vy * qy + vz * qz) / det;
}

/** Bones that carry hair. Hair on the shoulders would stretch when the head turns. */
export const HAIR_BONES: ReadonlySet<number> = new Set([BONE.head, BONE.neck2, BONE.neck1]);
