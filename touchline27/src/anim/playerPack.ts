import { readPack } from '../core/pack';
import { PART } from './skeleton';

/** One detail level of the shared player mesh. All six builds use the same triangles. */
export interface PlayerLevel {
  vertices: number;
  triangles: number;
  /** Mean of the six builds. */
  position: Float32Array;
  uv: Float32Array;
  /** Flat front/back projection used to paint kits: front in u 0–0.5, back in 0.5–1. */
  kitUv: Float32Array;
  part: Uint8Array;
  skinIndex: Uint8Array;
  /** Four per vertex, adding to 255. */
  skinWeight: Uint8Array;
  index: Uint32Array;
  /** Builds × vertices × 4: offset from the mean, then the build's normal packed into one float. */
  delta: Float32Array;
  /** Each vertex's column in `headDelta`, or `NO_HEAD` where all heads are the same. */
  headAt: Uint16Array;
  /** Heads × columns × 4: offset from the plain head, then how it bends the normal, packed into one float. */
  headDelta: Float32Array;
}
export const NO_HEAD = 65535;

/** A hairstyle or the scrum cap, near and at middle distance. Far away all hair is part of the body. */
export interface HairStyle { id: string; /** Which of the pictures of hair it wears. */ picture: number; levels: [PlayerLevel, PlayerLevel] }
/** The scrum cap's place after the ten hairstyles. */
export const CAP_STYLE = 10;
/** How many pictures of hair there are, the scrum cap's last. */
export const HAIR_PICTURES = 8;

/** Both ends (13 × 6, in the bone's own axes) and the radius of each capsule in `PARTS`, metres. */
export interface Contact { ends: number[]; radius: number[] }

export interface PlayerPack {
  builds: string[];
  /** One for each build. */
  contact: Contact[];
  heads: string[];
  levels: [PlayerLevel, PlayerLevel, PlayerLevel];
  hair: HairStyle[];
  /** Builds × 71 × 12: row-major 3×4. */
  inverseBind: Float32Array;
  /** Builds × 71 × 3: joint position relative to its parent. */
  bindLocal: Float32Array;
}

export function loadPlayers(buffer: ArrayBuffer): PlayerPack {
  const { meta, arrays } = readPack(buffer);
  const level = (l: number) => ({
    ...meta.levels[l],
    ...Object.fromEntries(['position', 'uv', 'kitUv', 'part', 'skinIndex', 'skinWeight', 'index', 'delta', 'headAt', 'headDelta']
      .map(n => [n, arrays[`${n}${l}`]])),
  }) as PlayerLevel;
  const shapes = meta.builds.length + meta.heads.length;
  const strands = (s: number, l: number): PlayerLevel => {
    const own = (n: string) => arrays[`hair${s}${n}${l}`], position = own('position') as Float32Array, vertices = position.length / 3, move = own('move'), normal = own('normal');
    // Kept small on disk: offsets as hundredths of a millimetre, and one normal for all shapes.
    const table = Float32Array.from({ length: shapes * vertices * 4 }, (_, i) => (i % 4 < 3 ? move[(i >> 2) * 3 + i % 4] * 1e-5 : i < meta.builds.length * vertices * 4 ? normal[(i >> 2) % vertices] : NO_BEND)), builds = meta.builds.length * vertices * 4;
    return {
      vertices, triangles: own('index').length / 3, position, uv: own('uv') as Float32Array, kitUv: new Float32Array(vertices * 2), part: new Uint8Array(vertices).fill(PART.hair),
      skinIndex: own('skinIndex') as Uint8Array, skinWeight: own('skinWeight') as Uint8Array, index: Uint32Array.from(own('index')), delta: table.subarray(0, builds), headAt: Uint16Array.from(position.subarray(0, vertices), (_, v) => v), headDelta: table.subarray(builds),
    };
  };
  return {
    builds: meta.builds, contact: meta.contact, heads: meta.heads,
    levels: [level(0), level(1), level(2)],
    hair: meta.hair.map(({ id, picture }: { id: string; picture: number }, s: number) => ({ id, picture, levels: [strands(s, 0), strands(s, 1)] })),
    inverseBind: arrays.inverseBind as Float32Array,
    bindLocal: arrays.bindLocal as Float32Array,
  };
}

/** Packs a unit vector into one float: octahedral map, 12 bits a side. */
export function packNormal(x: number, y: number, z: number): number {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s, v = y / s;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return Math.round((u * 0.5 + 0.5) * 4095) + 4096 * Math.round((v * 0.5 + 0.5) * 4095);
}

export function unpackNormal(packed: number): [number, number, number] {
  let x = (packed % 4096) / 4095 * 2 - 1, y = Math.floor(packed / 4096) / 4095 * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}

/** Packs a small change of a normal into one float, 8 bits a side. Nothing at all stays exactly nothing. */
export function packBend(x: number, y: number, z: number): number {
  const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v * 100) + 128));
  return byte(x) + 256 * byte(y) + 65536 * byte(z);
}
/** No change. */
const NO_BEND = packBend(0, 0, 0);
