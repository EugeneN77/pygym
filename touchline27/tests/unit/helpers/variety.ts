/** Measures heads, hair and looks on the models that ship with the game. */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { hairline } from '../../../pipeline/textures';
import { loadPlayers, type PlayerLevel } from '../../../src/anim/playerPack';
import { BONES, PART } from '../../../src/anim/skeleton';
import { looksOf } from '../../../src/game/looks';
import type { Format } from '../../../src/config/laws';
import { PlayerRenderer, type PlayerLook } from '../../../src/render/players';
import type { PlayerTextures } from '../../../src/render/textures';

type P = [number, number, number];
const file = readFileSync(new URL('../../../assets/players.bin', import.meta.url));
export const pack = loadPlayers(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
export const HEADS = pack.heads.map((_, i) => i);
/** The ten hairstyles. The scrum cap comes after them. */
export const HAIR = pack.hair.slice(0, 10).map((_, i) => i);
export const CAP = 10;
/** The build that heads were made on. */
const BUILD = 3;

/** Every vertex of a mesh on one build, with one of the eight heads or, at -1, the plain one. */
function placed(l: PlayerLevel, head: number, build = BUILD): P[] {
  const count = l.headDelta.length / 4 / pack.heads.length;
  return Array.from({ length: l.vertices }, (_, v) => {
    const at = l.headAt[v], d = (build * l.vertices + v) * 4;
    return [0, 1, 2].map(c => l.position[v * 3 + c] + l.delta[d + c] + (head < 0 || at === 65535 ? 0 : l.headDelta[(head * count + at) * 4 + c])) as P;
  });
}
/** Places on the head are told by where they are on the average one. */
const near = pack.levels[0], rest = (v: number) => near.position.subarray(v * 3, v * 3 + 3), plain = placed(near, -1), shapes = HEADS.map(h => placed(near, h));
const of = (part: number) => [...near.part].flatMap((p, v) => (p === part ? [v] : []));
const triangles3 = (l: PlayerLevel, wanted = (_: number) => true) => Array.from({ length: l.triangles }, (_, t) => [l.index[t * 3], l.index[t * 3 + 1], l.index[t * 3 + 2]]).filter(t => wanted(t[0]));
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = (a: P) => Math.hypot(a[0], a[1], a[2]);

const skin = of(PART.skin), head = skin.filter(v => plain[v][1] > 1.66);
/** The average distance between the same spot on one head and on another, metres. */
export const headDifference = (a: number, b: number) => head.reduce((sum, v) => sum + size(sub(shapes[a][v], shapes[b][v])), 0) / head.length;
/** How far apart the two heads are that are most alike. */
export const minHeadDifference = () => Math.min(...HEADS.flatMap(a => HEADS.filter(b => b !== a).map(b => headDifference(a, b))));

/** Whether both eyeballs still fill their lids: no lid cuts into one, and none stands off it. */
export function eyesInSockets(h: number): boolean {
  return [-1, 1].every(side => {
    const eye = of(PART.eye).filter(v => Math.sign(plain[v][0]) === side);
    const ball = (shape: P[]) => { const range = [0, 1, 2].map(c => { const x = eye.map(v => shape[v][c]); return [Math.min(...x), Math.max(...x)]; }), r = (range[0][1] - range[0][0]) / 2; return { r, centre: [(range[0][0] + range[0][1]) / 2, (range[1][0] + range[1][1]) / 2, range[2][0] + r] as P }; };
    const was = ball(plain), is = ball(shapes[h]), lids = skin.filter(v => size(sub(plain[v], was.centre)) < was.r + 0.004);
    const off = Math.max(...lids.map(v => Math.abs(size(sub(shapes[h][v], is.centre)) - is.r - (size(sub(plain[v], was.centre)) - was.r))));
    return lids.length > 10 && off < 0.003;
  });
}

const paint = await Promise.all(pack.hair.map(async h => sharp(new URL(`../../../assets/hair${h.picture}.webp`, import.meta.url).pathname).removeAlpha().extractChannel(0).raw().toBuffer({ resolveWithObject: true })));
/** Whether a ray meets a strand of this style, and not a gap in it, within `reach` metres. */
function hits(style: number, corners: P[], faces: number[][], o: P, d: P, reach: number): boolean {
  const l = pack.hair[style].levels[0], { data, info } = paint[style];
  return faces.some(([i, j, k]) => {
    const e1 = sub(corners[j], corners[i]), e2 = sub(corners[k], corners[i]), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-13) return false;
    const s = sub(o, corners[i]), u = dot(s, h) / det; if (u < 0 || u > 1) return false;
    const q = cross(s, e1), w = dot(d, q) / det, t = dot(e2, q) / det; if (w < 0 || u + w > 1 || t < 0 || t > reach) return false;
    const at = (c: number) => l.uv[i * 2 + c] * (1 - u - w) + l.uv[j * 2 + c] * u + l.uv[k * 2 + c] * w, wrap = (x: number, n: number) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n));
    return data[(info.width + wrap(1 - at(1), info.width)) * info.width + wrap(at(0), info.width)] > 102; // the lower half says where hair is
  });
}
const middle: P = [0, 1.78, -0.04];
/** How much of the scalp this style hides, 0 to 1: the part well inside anybody's hairline, or as much of it as `where` takes in. The worst of all heads, and skin that pokes through is not hidden. */
export function scalpCovered(style: number, where: (x: number, y: number, z: number) => boolean = () => true): number {
  const faces = triangles3(pack.hair[style].levels[0]);
  const scalp = skin.filter(v => { const [x, y, z] = rest(v); return y > Math.max(1.77, hairline(x, z) + 0.015) && Math.abs(x) < 0.082 && where(x, y, z); }); if (scalp.length < 20) throw new Error(`only ${scalp.length} spots on the scalp`);
  return Math.min(...HEADS.map(h => {
    const corners = placed(pack.hair[style].levels[0], h);
    return scalp.filter(v => { const p = shapes[h][v], out = sub(p, middle), n = size(out); return hits(style, corners, faces, p, [out[0] / n, out[1] / n, out[2] / n], 0.12); }).length / scalp.length;
  }));
}
/** How many spots between chin and eyebrows are behind hair when seen from the front, over all eight heads. */
export function overFace(style: number): number {
  const l = pack.hair[style].levels[0], faces = triangles3(l), face = skin.filter(v => { const [x, y, z] = rest(v); return z < -0.115 && Math.abs(x) < 0.05 && y > 1.65 && y < 1.785; });
  if (face.length < 200) throw new Error(`only ${face.length} spots on the face`);
  return HEADS.reduce((sum, h) => {
    const corners = placed(l, h), ahead = faces.filter(t => t.some(v => corners[v][2] < -0.1));
    return sum + face.filter(v => hits(style, corners, ahead, shapes[h][v], [0, 0, -1], 0.2)).length;
  }, 0);
}
/** The lowest point of a style on one build, metres above the ground. */
export const lowest = (style: number, build: number) => Math.min(...placed(pack.hair[style].levels[0], -1, build).map(p => p[1]));
export const collar = (build: number) => Math.max(...placed(near, -1, build).filter((_, v) => near.part[v] === PART.shirt).map(p => p[1]));

/** The most triangles that one player can take. */
export const triangles = (level: 'near' | 'middle' | 'far') => {
  const l = ['near', 'middle', 'far'].indexOf(level);
  return pack.levels[l].triangles + (l < 2 ? Math.max(...pack.hair.map(h => h.levels[l].triangles)) : 0);
};
export const looksOfMatch = (seed: number, format: Format = 'sevens'): PlayerLook[] => (['RSA', 'NZL'] as const).flatMap(n => looksOf(seed, n, format));
/** What one tells a player by: the face, and whatever is on top of it. */
export const signature = (p: PlayerLook) => [p.head, p.skin, p.beard, p.cap ? 'cap' : p.bald ? 'bald' : `${p.hair} ${p.hairColor}`].join('/');

const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
/** Draw calls that hair takes in a match, with players near, further off and far away. The worst of some seeds. */
export function hairDraws(players: number): number {
  let most = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const looks = looksOfMatch(seed, players > 14 ? 'fifteens' : 'sevens').slice(0, players), textures = new Proxy({}, { get: () => nothing }) as PlayerTextures, shown = new PlayerRenderer(pack, textures, players);
    shown.setLooks(looks); shown.update(new Float32Array(players * BONES.length * 12), Uint8Array.from(looks, (_, i) => i % 3), 1);
    most = Math.max(most, shown.hairDraws); shown.dispose();
  }
  return most;
}
