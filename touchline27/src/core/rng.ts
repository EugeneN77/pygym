/** Seeded randomness. The same seed always gives the same sequence. */
export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  range(min: number, max: number): number;
  /** Whole number from min to max, both included. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  /** Independent stream that depends only on this seed and the label. */
  fork(label: string): Rng;
}

function hash(seed: number, label: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < label.length; i++) h = Math.imul(h ^ label.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/** Where a sequence has got to. A plain object, so that it can be saved with everything else. */
export interface Stream { at: number }
export const stream = (seed: number, label: string): Stream => ({ at: hash(seed, label) });
/** The next number of a stream, uniform in [0, 1). mulberry32. */
export function roll(s: Stream): number {
  s.at = (s.at + 0x6d2b79f5) >>> 0;
  let t = s.at;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createRng(seed: number): Rng {
  const own: Stream = { at: seed >>> 0 }, next = () => roll(own);
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: items => items[Math.floor(next() * items.length)],
    fork: label => createRng(hash(seed, label)),
  };
}
