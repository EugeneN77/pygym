/** What a match leaves on the turf: how much grass has gone, spot by spot. */
import { PITCH } from '../config/rules';
import { clamp, hypot } from '../core/math';

/** Metres between two spots, and past the lines that belong to it as well. The width comes to a multiple of four, as graphics cards want it. */
const SPOT = 0.25, EDGE = 6;
export const TURF_WEAR = { across: (PITCH.halfWidth + EDGE) * 2 / SPOT, along: (PITCH.halfLength + PITCH.inGoal + EDGE) * 2 / SPOT, width: (PITCH.halfWidth + EDGE) * 2, length: (PITCH.halfLength + PITCH.inGoal + EDGE) * 2 } as const;

export interface TurfWear {
  /** 0 untouched, 255 bare earth. Rows run across the pitch, from the far end to the near one. */
  readonly data: Uint8Array;
  /** Goes up with every change. */
  readonly version: number;
  /** Share of all grass that has gone. */
  readonly share: number;
  /** Tears up the turf round a point. `amount` is the share of the grass there that goes, `radius` in metres. */
  scuff(x: number, z: number, amount: number, radius?: number): void;
  /** 0 to 1. */
  at(x: number, z: number): number;
  copy(from: TurfWear): void;
  clear(): void;
}

export function createTurfWear(): TurfWear {
  const { across, along, width, length } = TURF_WEAR, data = new Uint8Array(across * along); let version = 0;
  const column = (x: number): number => (x + width / 2) / SPOT - 0.5, row = (z: number): number => (z + length / 2) / SPOT - 0.5;
  /** Studs tear some spots and miss others. */
  const torn = (i: number): number => { const h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d) ^ version * 0x9e3779b1; return 0.45 + 0.55 * (((h ^ (h >>> 15)) >>> 8 & 255) / 255); };
  return {
    data, get version() { return version; }, get share() { let sum = 0; for (let i = 0; i < data.length; i++) sum += data[i]; return sum / 255 / data.length; },
    scuff(x, z, amount, radius = 0.6) {
      const u = column(x), v = row(z), r = radius / SPOT; let changed = false;
      for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(along - 1, v + r); j++) for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(across - 1, u + r); i++) {
        const near = 1 - hypot(i - u, j - v) / r; if (near <= 0) continue;
        const k = j * across + i, middle = near > 0.6; data[k] = Math.min(255, data[k] + Math.round((255 - data[k]) * clamp(amount, 0, 1) * Math.min(1, near * 1.6) * (middle ? Math.max(0.75, torn(k)) : torn(k)))); changed = true;
      }
      if (changed) version++;
    },
    at(x, z) { const i = Math.round(column(x)), j = Math.round(row(z)); return i < 0 || j < 0 || i >= across || j >= along ? 0 : data[j * across + i] / 255; },
    copy(from) { data.set(from.data); version++; }, clear() { data.fill(0); version++; },
  };
}
