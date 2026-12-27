import { readPack } from '../core/pack';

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
}

export interface PlayerPack {
  builds: string[];
  levels: [PlayerLevel, PlayerLevel, PlayerLevel];
  /** Builds × 71 × 12: row-major 3×4. */
  inverseBind: Float32Array;
  /** Builds × 71 × 3: joint position relative to its parent. */
  bindLocal: Float32Array;
}

export function loadPlayers(buffer: ArrayBuffer): PlayerPack {
  const { meta, arrays } = readPack(buffer);
  const level = (l: number) => ({
    ...meta.levels[l],
    ...Object.fromEntries(['position', 'uv', 'kitUv', 'part', 'skinIndex', 'skinWeight', 'index', 'delta']
      .map(n => [n, arrays[`${n}${l}`]])),
  }) as PlayerLevel;
  return {
    builds: meta.builds,
    levels: [level(0), level(1), level(2)],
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
