import { qBlend, type Floats } from '../core/math';
import { readPack } from '../core/pack';
import type { LOOP_IDS } from './moves';
import { BONES } from './skeleton';

type LoopId = (typeof LOOP_IDS)[number];

export interface Clip {
  name: string;
  frames: number;
  /** Ground speed the clip was made for, m/s. */
  speed: number;
  /** Metres covered in one loop: two steps. */
  cycle: number;
  /** Share of the loop the left foot spends on the ground. */
  stance: number;
  /** For the left and right foot: when it lands and how long it stays down, as shares of the loop. */
  feet: readonly [{ lands: number; stays: number }, { lands: number; stays: number }];
  /** Frames × 71 × 4 local rotations. */
  rot: Float32Array;
  /** Frames × 3 pelvis positions, forward travel removed. */
  root: Float32Array;
  /** Frames × 2, left then right: 1 while that foot is on the ground. */
  contact: Uint8Array;
}

export interface ClipSet {
  fps: number;
  /** Standing, then forwards from slow to fast. Every moving one lands on the left foot at 0 and the right foot at one half. */
  loops: Clip[];
  /** Moving without looking where they go. */
  sideways: { left: Clip; right: Clip; back: Clip };
  /** Ways to stand: at rest, ready to defend, hands on hips. */
  idles: Clip[];
}

export function loadClips(buffer: ArrayBuffer): ClipSet {
  const { meta, arrays } = readPack(buffer), all = new Map<string, Clip>();
  for (const c of meta.clips as Clip[]) {
    const contact = arrays[`${c.name}.contact`], n = c.frames;
    const foot = (k: number) => {
      let down = 0, lands = 0;
      for (let f = 0; f < n; f++) { down += contact[f * 2 + k]; if (contact[f * 2 + k] && !contact[((f + n - 1) % n) * 2 + k]) lands = f; }
      return { lands: lands / n, stays: down / n };
    };
    const feet = [foot(0), foot(1)] as const;
    all.set(c.name, { ...c, stance: feet[0].stays, feet, rot: arrays[`${c.name}.rot`] as Float32Array, root: arrays[`${c.name}.root`] as Float32Array, contact: contact as Uint8Array });
  }
  const pick = (...names: LoopId[]) => names.flatMap(n => all.get(n) ?? []);
  return {
    fps: meta.fps,
    loops: pick('idle', 'walk', 'jog', 'run', 'fast', 'sprint'),
    sideways: { left: all.get('shuffleL')!, right: all.get('shuffleR')!, back: all.get('backpedal')! },
    idles: pick('idle', 'idleReady', 'idleHands'),
  };
}

const N = BONES.length;

/** Reads the clip at `u` (0–1 through the loop) for the listed bones. */
export function sampleClip(clip: Clip, u: number, bones: readonly number[], rot: Floats, root: Floats): void {
  const at = (u - Math.floor(u)) * clip.frames, a = Math.floor(at) % clip.frames, b = (a + 1) % clip.frames, t = at - Math.floor(at);
  for (let k = 0; k < bones.length; k++) {
    const i = bones[k];
    qBlend(rot, i * 4, clip.rot, (a * N + i) * 4, clip.rot, (b * N + i) * 4, t);
  }
  for (let c = 0; c < 3; c++) root[c] = clip.root[a * 3 + c] * (1 - t) + clip.root[b * 3 + c] * t;
}
