/**
 * Dresses the six bodies in rugby kit and reduces them to three detail levels.
 *
 * All builds share one set of triangles. Every cut and every simplification is decided
 * on the mean build and replayed on the others, so a build is just a table of offsets.
 */
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { packNormal } from '../src/anim/playerPack';
import { BONE, BONES, LEVEL_BONES, PART } from '../src/anim/skeleton';
import { writePack, type TypedArray } from '../src/core/pack';
import { BUILDS, fitClothes, gameWeights, packWeights, shapeBody, type Base, type Face } from './makehuman';

const SUIT = 'clothes/male_casualsuit06/male_casualsuit06.mhclo';
const BOOTS = 'clothes/shoes05/shoes05.mhclo';
const HAIR = 'hair/short04/short04.mhclo';

type PartId = (typeof PART)[keyof typeof PART];
type Influence = Map<number, number>;

/** An editable mesh whose vertices hold a position for every build. */
interface Soft {
  /** Per build, xyz per vertex. */
  pos: number[][];
  uv: number[];
  weight: Influence[];
  /** Vertices with the same key share a normal. */
  weld: string[];
  /** Vertex in the original body mesh, or -1. */
  source: number[];
  tris: number[];
}

const empty = (): Soft => ({ pos: BUILDS.map(() => []), uv: [], weight: [], weld: [], source: [], tris: [] });
const count = (m: Soft) => m.weld.length;
const mean = (m: Soft, v: number, c: number) => m.pos.reduce((s, p) => s + p[v * 3 + c], 0) / m.pos.length;

function fromFaces(faces: Face[], positions: Float32Array[], uvs: Float32Array, weights: (v: number) => Influence, body: boolean): Soft {
  const m = empty(), ids = new Map<string, number>();
  const vertex = (v: number, vt: number) => {
    const key = `${v}/${vt}`;
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, id = count(m));
      positions.forEach((p, b) => m.pos[b].push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]));
      m.uv.push(uvs[vt * 2], uvs[vt * 2 + 1]);
      m.weight.push(weights(v)); m.weld.push(String(v)); m.source.push(body ? v : -1);
    }
    return id;
  };
  for (const f of faces) for (let i = 1; i < f.v.length - 1; i++)
    m.tris.push(vertex(f.v[0], f.vt[0]), vertex(f.v[i], f.vt[i]), vertex(f.v[i + 1], f.vt[i + 1]));
  return m;
}

const mix = (a: Influence, b: Influence, t: number): Influence => {
  const out: Influence = new Map();
  for (const [k, w] of a) out.set(k, w * (1 - t));
  for (const [k, w] of b) out.set(k, (out.get(k) ?? 0) + w * t);
  return out;
};

/** Cuts away everything where `value` (measured on the mean build) is negative. */
function clip(m: Soft, value: (v: number) => number): Soft {
  const d = m.weld.map((_, v) => value(v));
  const cuts = new Map<string, number>(), tris: number[] = [];
  const cut = (a: number, b: number) => {
    if (a > b) [a, b] = [b, a];
    const key = `${a}|${b}`;
    let id = cuts.get(key);
    if (id === undefined) {
      const t = d[a] / (d[a] - d[b]);
      cuts.set(key, id = count(m));
      for (const p of m.pos) for (let c = 0; c < 3; c++) p.push(p[a * 3 + c] + (p[b * 3 + c] - p[a * 3 + c]) * t);
      for (let c = 0; c < 2; c++) m.uv.push(m.uv[a * 2 + c] + (m.uv[b * 2 + c] - m.uv[a * 2 + c]) * t);
      m.weight.push(mix(m.weight[a], m.weight[b], t));
      m.weld.push(`${m.weld[a]}|${m.weld[b]}`); m.source.push(-1);
    }
    return id;
  };
  for (let i = 0; i < m.tris.length; i += 3) {
    const poly: number[] = [];
    for (let k = 0; k < 3; k++) {
      const a = m.tris[i + k], b = m.tris[i + (k + 1) % 3];
      if (d[a] >= 0) poly.push(a);
      if ((d[a] >= 0) !== (d[b] >= 0)) poly.push(cut(a, b));
    }
    for (let k = 1; k < poly.length - 1; k++) tris.push(poly[0], poly[k], poly[k + 1]);
  }
  m.tris = tris;
  return m;
}

/** Vertex sets joined by faces. */
function pieces(faces: Face[], vertices: number): Int32Array {
  const root = Int32Array.from({ length: vertices }, (_, i) => i);
  const find = (x: number): number => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; };
  for (const f of faces) for (const v of f.v) root[find(v)] = find(f.v[0]);
  return root.map((_, i) => find(i));
}

interface Landmarks { hip: number; knee: number; shortsHem: number; sockTop: number }

async function dress(base: Base) {
  const shaped = BUILDS.map(b => shapeBody(base, b));
  const bodies = shaped.map(s => s.positions);
  const { index, weight } = gameWeights(base);
  const influence = (v: number): Influence =>
    new Map([0, 1, 2, 3].filter(i => weight[v * 4 + i] > 0).map(i => [index[v * 4 + i], weight[v * 4 + i]]));
  const fit = async (path: string) => {
    const fits = await Promise.all(bodies.map(b => fitClothes(path, b)));
    const { anchors, faces, uvs, hides } = fits[0];
    // Garment offsets can give small negative anchor weights, so skin weights use nearness instead.
    const weights = (v: number): Influence => {
      const p = fits[3].positions, b = bodies[3], out: Influence = new Map();
      let total = 0;
      for (let k = 0; k < 3; k++) {
        const a = anchors[v * 3 + k];
        const near = 1 / (0.004 + Math.hypot(p[v * 3] - b[a * 3], p[v * 3 + 1] - b[a * 3 + 1], p[v * 3 + 2] - b[a * 3 + 2]));
        total += near;
        for (const [bone, w] of influence(a)) out.set(bone, (out.get(bone) ?? 0) + w * near);
      }
      for (const [bone, w] of out) out.set(bone, w / total);
      return out;
    };
    return { positions: fits.map(f => f.positions), faces, uvs, hides, weights };
  };
  const jointY = (name: string) => shaped.reduce((s, b) => s + b.bindPositions[BONE[name] * 3 + 1], 0) / shaped.length;
  const hip = jointY('thighL'), knee = jointY('calfL');
  const at: Landmarks = { hip, knee, shortsHem: hip + (knee - hip) * 0.52, sockTop: knee - 0.085 };

  // Shirt and shorts come from one CC0 outfit: a loose T-shirt, and trousers cut at mid-thigh.
  const suit = await fit(SUIT);
  const piece = pieces(suit.faces, suit.positions[3].length / 3);
  const top = new Map<number, number>();
  piece.forEach((p, v) => top.set(p, Math.min(top.get(p) ?? 9, suit.positions[3][v * 3 + 1])));
  const isTrouser = (f: Face) => top.get(piece[f.v[0]])! < 0.5;
  const shirt = fromFaces(suit.faces.filter(f => !isTrouser(f)), suit.positions, suit.uvs, suit.weights, false);
  let shorts = fromFaces(suit.faces.filter(isTrouser), suit.positions, suit.uvs, suit.weights, false);
  shorts = clip(shorts, v => mean(shorts, v, 1) - at.shortsHem);
  flare(shorts, shaped.map(s => s.bindPositions), at);

  const helper = (name: string) => base.faces.filter(f => f.group === name);
  const bodyPart = (faces: Face[]) => fromFaces(faces, bodies, base.uvs, influence, true);
  let sock = bodyPart(helper('helper-tights'));
  sock = clip(sock, v => at.sockTop - mean(sock, v, 1));
  sock = clip(sock, v => mean(sock, v, 1) - 0.06);

  const boots = await fit(BOOTS);
  const bootPiece = pieces(boots.faces, boots.positions[3].length / 3);
  const highest = new Map<number, number>();
  bootPiece.forEach((p, v) => highest.set(p, Math.max(highest.get(p) ?? 0, boots.positions[3][v * 3 + 1])));
  const boot = fromFaces(boots.faces.filter(f => highest.get(bootPiece[f.v[0]])! < 0.16), boots.positions, boots.uvs, boots.weights, false);
  const cut = await fit(HAIR);
  const hair = fromFaces(cut.faces, cut.positions, cut.uvs, cut.weights, false);

  // Skin: drop what the shirt hides, and keep only the strip of leg between shorts and socks.
  const isLeg = (v: number) => bodies[3][v * 3 + 1] < 1.0 && Math.abs(bodies[3][v * 3]) < 0.4;
  const naked = helper('body'), covered = coveredFaces(naked, bodies[3], shirt, 3);
  let skin = bodyPart(naked.filter(f => f.v.every(isLeg) || !(covered.has(f) || f.v.every(v => suit.hides.has(v)))));
  const legValue = (v: number, d: number) => (mean(skin, v, 1) < 1.05 && Math.abs(mean(skin, v, 0)) < 0.42 ? d : 1);
  skin = clip(skin, v => legValue(v, at.shortsHem + 0.07 - mean(skin, v, 1)));
  skin = clip(skin, v => legValue(v, mean(skin, v, 1) - (at.sockTop - 0.012)));
  const sleeve = downArms(shaped.map(b => b.bindPositions));
  const cuff = Math.min(...looseEdge(shirt).map(v => sleeve(shirt, v)).filter(d => d > 0.05 && d < 1));
  skin = clip(skin, v => { const d = sleeve(skin, v); return d < 1 ? d - (cuff - 0.025) : 1; });
  for (let v = 0; v < count(sock); v++) puff(sock, v, shaped.map(b => b.bindPositions), 0.005);
  const eye = bodyPart([...helper('helper-l-eye'), ...helper('helper-r-eye')]);
  aimEyes(eye);

  for (let pass = 0; pass < 3; pass++) { tuck(shorts, shirt); tuck(skin, shirt); } // moving a surface turns it, so look again
  swing(shirt, shorts, at);
  const parts: [PartId, Soft][] = [
    [PART.skin, skin], [PART.shirt, shirt], [PART.shorts, shorts], [PART.sock, sock],
    [PART.boot, boot], [PART.hair, hair], [PART.eye, eye],
  ];
  // Soles are thicker than bare feet, so everyone is lifted to stand on them.
  const sole = BUILDS.map((_, b) => -Math.min(...boot.tris.map(v => boot.pos[b][v * 3 + 1])));
  for (const [, m] of parts) m.pos.forEach((p, b) => { for (let i = 1; i < p.length; i += 3) p[i] += sole[b]; });
  const bind = shaped.map(({ bindPositions }, b) => bindPositions.map((x, i) => (i % 3 === 1 && i > 2 ? x + sole[b] : x)));
  return { parts, sole, bind };
}

/** Body faces lying wholly under the shirt, more than one face in from its openings. */
function coveredFaces(faces: Face[], body: Float32Array, shirt: Soft, build: number): Set<Face> {
  const p = shirt.pos[build], normal = new Float32Array(body.length), touching = new Map<number, Set<number>>();
  for (const f of faces) {
    const [a, b, c] = f.v.map(v => v * 3);
    const e = [0, 1, 2].map(i => body[b + i] - body[a + i]), g = [0, 1, 2].map(i => body[c + i] - body[a + i]);
    const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    for (const v of f.v) {
      for (let i = 0; i < 3; i++) normal[v * 3 + i] += n[i];
      let near = touching.get(v);
      if (!near) touching.set(v, near = new Set());
      for (const w of f.v) near.add(w);
    }
  }
  const covered = new Set<number>();
  for (const v of touching.keys()) {
    const o = [0, 1, 2].map(i => body[v * 3 + i]), d = [0, 1, 2].map(i => normal[v * 3 + i]), len = Math.hypot(...d);
    if (o[1] < 0.95) continue;
    for (let t = 0; t < shirt.tris.length && !covered.has(v); t += 3) {
      const hit = rayHit(o, d, p, shirt.tris[t] * 3, shirt.tris[t + 1] * 3, shirt.tris[t + 2] * 3) * len;
      if (hit > -0.02 && hit < 0.07) covered.add(v);
    }
  }
  const deep = (v: number) => [...touching.get(v)!].every(w => covered.has(w));
  return new Set(faces.filter(f => f.v.every(deep)));
}

/** Measures how far a vertex lies from the shoulder along the nearer upper arm, on the mean build. Infinity off the arm. */
function downArms(binds: Float32Array[]): (m: Soft, v: number) => number {
  const joint = (name: string) => [0, 1, 2].map(c => binds.reduce((s, b) => s + b[BONE[name] * 3 + c], 0) / binds.length);
  const arms = ['L', 'R'].map(s => {
    const from = joint(`upperArm${s}`), to = joint(`foreArm${s}`), len = Math.hypot(...to.map((x, c) => x - from[c]));
    return { from, axis: to.map((x, c) => (x - from[c]) / len) };
  });
  return (m, v) => {
    const { from, axis } = arms[mean(m, v, 0) < 0 ? 0 : 1], o = [0, 1, 2].map(c => mean(m, v, c) - from[c]);
    const t = o[0] * axis[0] + o[1] * axis[1] + o[2] * axis[2];
    // Further in than this is the neck, further out is the body.
    return t > -0.105 && Math.hypot(...o.map((x, c) => x - axis[c] * t)) < 0.14 ? t : Infinity;
  };
}

/** Vertices along the open edges of a mesh. */
function looseEdge(m: Soft): number[] {
  const uses = new Map<string, number[]>();
  for (let i = 0; i < m.tris.length; i++) {
    const a = m.tris[i], b = m.tris[i % 3 === 2 ? i - 2 : i + 1], key = [m.weld[a], m.weld[b]].sort().join('|');
    uses.set(key, [...(uses.get(key) ?? []), a]);
  }
  return [...uses.values()].filter(v => v.length === 1).map(v => v[0]);
}

/** Closest anything may come to the inside of the shirt, metres. */
const CLEARANCE = 0.008;

/** Pulls whatever the shirt covers inwards until it clears the cloth, on every build. */
function tuck(m: Soft, shirt: Soft): void {
  m.pos.forEach((p, b) => {
    const cloth = shirt.pos[b], normals = new Map<string, number[]>();
    for (let i = 0; i < m.tris.length; i += 3) {
      const [a, c, d] = [m.tris[i] * 3, m.tris[i + 1] * 3, m.tris[i + 2] * 3];
      const e = [0, 1, 2].map(k => p[c + k] - p[a + k]), g = [0, 1, 2].map(k => p[d + k] - p[a + k]);
      const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
      for (const v of [a, c, d]) {
        const sum = normals.get(m.weld[v / 3]) ?? [0, 0, 0];
        for (let k = 0; k < 3; k++) sum[k] += n[k];
        normals.set(m.weld[v / 3], sum);
      }
    }
    const lowest = Math.min(...shirt.tris.map(v => cloth[v * 3 + 1])) - 0.02, moved = new Map<string, number>();
    for (let v = 0; v < count(m); v++) {
      const o = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], n = normals.get(m.weld[v]);
      if (!n || o[1] < lowest) continue;
      const len = Math.hypot(...n) || 1, d = n.map(x => x / len);
      let by = moved.get(m.weld[v]);
      if (by === undefined) {
        let gap = Infinity;
        for (let t = 0; t < shirt.tris.length; t += 3) {
          const a = shirt.tris[t] * 3;
          if (Math.abs(cloth[a + 1] - o[1]) > 0.12 || Math.abs(cloth[a] - o[0]) > 0.12) continue;
          const hit = rayHit(o, d, cloth, a, shirt.tris[t + 1] * 3, shirt.tris[t + 2] * 3);
          if (hit > -0.025 && hit < Math.min(gap, 0.06)) gap = hit; // the innermost layer counts
        }
        moved.set(m.weld[v], by = Math.max(0, CLEARANCE - gap));
      }
      for (let k = 0; k < 3; k++) p[v * 3 + k] -= d[k] * by;
    }
  });
}

/** Distance along `d`, in lengths of `d`, to a triangle, or NaN. */
function rayHit(o: number[], d: number[], p: number[], a: number, b: number, c: number): number {
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-14) return NaN;
  const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
  if (u < 0 || u > 1) return NaN;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  return w < 0 || u + w > 1 ? NaN : (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}

/** Pushes a lower-leg vertex away from the shin so cloth sits outside the skin. */
function puff(m: Soft, v: number, binds: Float32Array[], by: number) {
  const s = mean(m, v, 0) < 0 ? 'L' : 'R';
  m.pos.forEach((p, b) => {
    const k = BONE[`calf${s}`] * 3, f = BONE[`foot${s}`] * 3, bind = binds[b];
    const t = (p[v * 3 + 1] - bind[k + 1]) / (bind[f + 1] - bind[k + 1]);
    const dx = p[v * 3] - (bind[k] + (bind[f] - bind[k]) * t), dz = p[v * 3 + 2] - (bind[k + 2] + (bind[f + 2] - bind[k + 2]) * t);
    const len = Math.hypot(dx, dz) || 1;
    p[v * 3] += (dx / len) * by; p[v * 3 + 2] += (dz / len) * by;
  });
}

const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** Widens the legs of the shorts so they hang like cloth instead of hugging the thigh. */
function flare(m: Soft, binds: Float32Array[], at: Landmarks) {
  for (let v = 0; v < count(m); v++) {
    const k = smooth((at.hip + 0.02 - mean(m, v, 1)) / (at.hip + 0.02 - at.shortsHem));
    if (k <= 0) continue;
    const side = mean(m, v, 0) < 0 ? 'L' : 'R';
    m.pos.forEach((p, b) => {
      const hip = BONE[`thigh${side}`] * 3, knee = BONE[`calf${side}`] * 3, bind = binds[b];
      const t = (p[v * 3 + 1] - bind[hip + 1]) / (bind[knee + 1] - bind[hip + 1]);
      const cx = bind[hip] + (bind[knee] - bind[hip]) * t, cz = bind[hip + 2] + (bind[knee + 2] - bind[hip + 2]) * t;
      const dx = p[v * 3] - cx, dz = p[v * 3 + 2] - cz, len = Math.hypot(dx, dz) || 1;
      const inner = Math.sign(dx) !== Math.sign(cx) ? 0.35 : 1; // the legs must not push into each other
      p[v * 3] += (dx / len) * 0.025 * k * inner;
      p[v * 3 + 2] += (dz / len) * 0.025 * k;
    });
  }
}

/** Shares the loose edges of shirt and shorts with the kit bones that make cloth swing. */
function swing(shirt: Soft, shorts: Soft, at: Landmarks) {
  const hem = Math.min(...shirt.tris.map(v => mean(shirt, v, 1)));
  const give = (w: Influence, k: number, to: [string, number][]) => {
    for (const [b, x] of w) w.set(b, x * (1 - k));
    for (const [name, share] of to) if (share * k > 0.01) w.set(BONE[name], (w.get(BONE[name]) ?? 0) + share * k);
  };
  for (let v = 0; v < count(shirt); v++) {
    const k = 0.6 * smooth(1 - (mean(shirt, v, 1) - hem) / 0.14);
    if (k <= 0.01) continue;
    const x = mean(shirt, v, 0), z = mean(shirt, v, 2), r = x * x + z * z || 1;
    give(shirt.weight[v], k, [[z < 0 ? 'hemFront' : 'hemBack', (z * z) / r], [x < 0 ? 'hemL' : 'hemR', (x * x) / r]]);
  }
  for (let v = 0; v < count(shorts); v++) {
    const k = 0.6 * smooth(1 - (mean(shorts, v, 1) - at.shortsHem) / 0.2);
    if (k <= 0.01) continue;
    const s = mean(shorts, v, 0) < 0 ? 'L' : 'R', front = smooth(0.5 - mean(shorts, v, 2) / 0.14);
    give(shorts.weight[v], k, [[`shortsFront${s}`, front], [`shortsBack${s}`, 1 - front]]);
  }
}

/** Triangles for each part, near to far. What a part cannot use goes to skin. */
const SHARE: Record<PartId, [number, number, number]> = {
  [PART.skin]: [5300, 1900, 420], [PART.shirt]: [2500, 1000, 330], [PART.shorts]: [1000, 400, 130],
  [PART.sock]: [600, 260, 90], [PART.boot]: [1200, 440, 120], [PART.hair]: [1050, 420, 110], [PART.eye]: [280, 60, 0],
};
const BUDGET = [12000, 4500, 1200];

const KIT_ROWS: Partial<Record<PartId, [number, number]>> = {
  [PART.shirt]: [0.30, 1], [PART.shorts]: [0.15, 0.30], [PART.sock]: [0, 0.15],
};
/** Kit pixels per metre across, chosen so a sleeve still fits in half the texture. */
export const KIT_SCALE = 0.25 / 0.36;

/** Lays the texture square on each eye from the front, so the iris can be drawn at its centre. */
function aimEyes(eye: Soft): void {
  for (const side of [-1, 1]) {
    const mine = Array.from({ length: count(eye) }, (_, v) => v).filter(v => Math.sign(mean(eye, v, 0)) === side);
    const range = [0, 1].map(c => { const all = mine.map(v => mean(eye, v, c)); return [Math.min(...all), Math.max(...all)]; });
    for (const v of mine) for (const c of [0, 1]) eye.uv[v * 2 + c] = (mean(eye, v, c) - range[c][0]) / (range[c][1] - range[c][0]);
  }
}

interface Flat { part: PartId; m: Soft; kitUv: number[]; normals: Float32Array[]; meanPos: Float32Array }

/** Adds kit coordinates (splitting front from back) and works out smooth normals for every build. */
function finish(part: PartId, m: Soft): Flat {
  const kitUv = new Array(count(m) * 2).fill(0);
  const rows = KIT_ROWS[part];
  if (rows) {
    const used = [...new Set(m.tris)];
    const lo = Math.min(...used.map(v => mean(m, v, 1))), hi = Math.max(...used.map(v => mean(m, v, 1)));
    const twin = new Map<number, number>();
    const side = new Int8Array(count(m));
    for (let i = 0; i < m.tris.length; i += 3) {
      const [a, b, c] = m.tris.slice(i, i + 3);
      const nz = (mean(m, b, 0) - mean(m, a, 0)) * (mean(m, c, 1) - mean(m, a, 1)) - (mean(m, b, 1) - mean(m, a, 1)) * (mean(m, c, 0) - mean(m, a, 0));
      const want = nz < 0 ? 1 : 2;
      for (let k = 0; k < 3; k++) {
        const v = m.tris[i + k];
        if (side[v] === 0) side[v] = want;
        if (side[v] === want) continue;
        let t = twin.get(v);
        if (t === undefined) {
          twin.set(v, t = count(m));
          for (const p of m.pos) p.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
          m.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]);
          m.weight.push(m.weight[v]); m.weld.push(m.weld[v]); m.source.push(m.source[v]);
        }
        m.tris[i + k] = t;
      }
    }
    const isBack = new Uint8Array(count(m));
    side.forEach((s, v) => { isBack[v] = s === 2 ? 1 : 0; });
    for (const [v, t] of twin) isBack[t] = 1 - isBack[v];
    for (let v = 0; v < count(m); v++) {
      const x = Math.max(-0.355, Math.min(0.355, mean(m, v, 0))) * KIT_SCALE;
      kitUv[v * 2] = isBack[v] ? 0.75 + x : 0.25 - x;
      kitUv[v * 2 + 1] = rows[0] + (rows[1] - rows[0]) * ((mean(m, v, 1) - lo) / (hi - lo));
    }
  }
  const welds = new Map<string, number>();
  const weldOf = m.weld.map(k => { let id = welds.get(k); if (id === undefined) welds.set(k, id = welds.size); return id; });
  const normals = m.pos.map(p => {
    const sum = new Float64Array(welds.size * 3);
    for (let i = 0; i < m.tris.length; i += 3) {
      const [a, b, c] = [m.tris[i] * 3, m.tris[i + 1] * 3, m.tris[i + 2] * 3];
      const e = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], f = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) sum[weldOf[v / 3] * 3 + k] += n[k];
    }
    const out = new Float32Array(count(m) * 3);
    weldOf.forEach((w, v) => {
      const len = Math.hypot(sum[w * 3], sum[w * 3 + 1], sum[w * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) out[v * 3 + k] = sum[w * 3 + k] / len;
    });
    return out;
  });
  const meanPos = Float32Array.from({ length: count(m) * 3 }, (_, i) => mean(m, Math.floor(i / 3), i % 3));
  return { part, m, kitUv, normals, meanPos };
}

function reduce(f: Flat, triangles: number, far: boolean): Uint32Array {
  const index = Uint32Array.from(f.m.tris);
  if (triangles === 0) return new Uint32Array(0);
  if (index.length / 3 <= triangles) return index;
  const n = count(f.m), attr = new Float32Array(n * 7);
  for (let v = 0; v < n; v++) {
    attr.set(f.normals[3].subarray(v * 3, v * 3 + 3), v * 7);
    attr.set([f.m.uv[v * 2], f.m.uv[v * 2 + 1], f.kitUv[v * 2], f.kitUv[v * 2 + 1]], v * 7 + 3);
  }
  const run = (flags: ('Permissive' | 'Prune')[]) => MeshoptSimplifier.simplifyWithAttributes(
    index, f.meanPos, 3, attr, 7, [0.4, 0.4, 0.4, 0.3, 0.3, 0.3, 0.3], null, triangles * 3, 1, flags)[0];
  const careful = run([]);
  return careful.length / 3 <= triangles * 1.02 && !far ? careful : run(['Permissive', 'Prune']);
}

export interface BuiltLevel { arrays: Record<string, TypedArray>; vertices: number; triangles: number; source: Int32Array }

export async function buildLevels(base: Base): Promise<{ levels: BuiltLevel[]; sole: number[]; bind: Float32Array[] }> {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const { parts, sole, bind } = await dress(base);
  const flats = parts.map(([part, m]) => finish(part, m));
  const levels = [0, 1, 2].map(l => {
    const chosen = new Map<PartId, Uint32Array>();
    let spare = BUDGET[l];
    for (const f of [...flats].reverse()) { // skin is first in the list, so it goes last and takes what is left
      const want = f.part === PART.skin ? spare : SHARE[f.part][l];
      const index = reduce(f, want, l === 2);
      chosen.set(f.part, index); spare -= index.length / 3;
    }
    return assemble(flats, chosen, l);
  });
  return { levels, sole, bind };
}

function assemble(flats: Flat[], chosen: Map<PartId, Uint32Array>, l: number): BuiltLevel {
  const from: [Flat, number][] = [], index: number[] = [];
  for (const f of flats) {
    const ids = new Map<number, number>();
    for (const v of chosen.get(f.part)!) {
      let id = ids.get(v);
      if (id === undefined) { ids.set(v, id = from.length); from.push([f, v]); }
      index.push(id);
    }
  }
  const order = Uint32Array.from(index);
  const [remap, n] = MeshoptEncoder.reorderMesh(order, true, true);
  const sorted: [Flat, number][] = new Array(n);
  from.forEach((x, i) => { if (remap[i] !== 0xffffffff) sorted[remap[i]] = x; });

  const position = new Float32Array(n * 3), uv = new Float32Array(n * 2), kitUv = new Float32Array(n * 2);
  const part = new Uint8Array(n), delta = new Float32Array(BUILDS.length * n * 4), source = new Int32Array(n);
  const kept = new Set(LEVEL_BONES[l]);
  const fold = (b: number) => { while (!kept.has(b)) b = BONES[b].parent; return b; };
  const influences = sorted.map(([f, v]) => {
    const out: Influence = new Map();
    for (const [b, w] of f.m.weight[v]) out.set(fold(b), (out.get(fold(b)) ?? 0) + w);
    return out;
  });
  sorted.forEach(([f, v], i) => {
    position.set(f.meanPos.subarray(v * 3, v * 3 + 3), i * 3);
    uv.set([f.m.uv[v * 2], f.m.uv[v * 2 + 1]], i * 2);
    kitUv.set([f.kitUv[v * 2], f.kitUv[v * 2 + 1]], i * 2);
    part[i] = f.part; source[i] = f.m.source[v];
    f.m.pos.forEach((p, b) => {
      const d = (b * n + i) * 4, nrm = f.normals[b];
      for (let c = 0; c < 3; c++) delta[d + c] = p[v * 3 + c] - f.meanPos[v * 3 + c];
      delta[d + 3] = packNormal(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
    });
  });
  const { index: skinIndex, weight } = packWeights(influences);
  const skinWeight = new Uint8Array(weight.length);
  for (let v = 0; v < n; v++) {
    let left = 255;
    for (let k = 3; k > 0; k--) { skinWeight[v * 4 + k] = Math.round(weight[v * 4 + k] * 255); left -= skinWeight[v * 4 + k]; }
    skinWeight[v * 4] = left; // the strongest bone absorbs the rounding
  }
  return { arrays: { position, uv, kitUv, part, skinIndex, skinWeight, index: order, delta }, vertices: n, triangles: order.length / 3, source };
}

/** The players pack, plus the bind pose of every build for fitting motion to. */
export async function packPlayers(base: Base): Promise<{ bytes: Uint8Array; bind: Float32Array[] }> {
  const { levels, bind } = await buildLevels(base);
  const N = BONES.length, inverseBind = new Float32Array(bind.length * N * 12), bindLocal = new Float32Array(bind.length * N * 3);
  bind.forEach((p, b) => BONES.forEach((bone, i) => {
    const m = (b * N + i) * 12;
    inverseBind[m] = inverseBind[m + 5] = inverseBind[m + 10] = 1; // bind orientation is the model's axes
    for (let c = 0; c < 3; c++) {
      inverseBind[m + c * 4 + 3] = -p[i * 3 + c];
      bindLocal[(b * N + i) * 3 + c] = p[i * 3 + c] - (bone.parent < 0 ? 0 : p[bone.parent * 3 + c]);
    }
  }));
  const arrays: Record<string, TypedArray> = { inverseBind, bindLocal };
  levels.forEach((lv, l) => { for (const [name, a] of Object.entries(lv.arrays)) arrays[`${name}${l}`] = a; });
  const bytes = writePack({ builds: BUILDS.map(b => b.id), levels: levels.map(({ vertices, triangles }) => ({ vertices, triangles })) }, arrays);
  return { bytes, bind };
}
