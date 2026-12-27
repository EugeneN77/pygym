import { qBlend, type Floats } from '../core/math';
import { readPack } from '../core/pack';
import { BONES } from './skeleton';

export interface Clip {
  name: string;
  frames: number;
  /** Ground speed the clip was made for, m/s. */
  speed: number;
  /** Metres covered in one loop: two steps. */
  cycle: number;
  /** Share of the loop each foot spends on the ground. */
  stance: number;
  /** Frames × 71 × 4 local rotations. */
  rot: Float32Array;
  /** Frames × 3 pelvis positions, forward travel removed. */
  root: Float32Array;
}

export interface ClipSet {
  fps: number;
  /** Slowest first. Every moving loop lands on the left foot at 0 and the right foot at one half. */
  loops: Clip[];
}

export function loadClips(buffer: ArrayBuffer): ClipSet {
  const { meta, arrays } = readPack(buffer);
  return {
    fps: meta.fps,
    loops: meta.clips.map((c: Clip) => {
      const contact = arrays[`${c.name}.contact`];
      let down = 0;
      for (let f = 0; f < c.frames; f++) down += contact[f * 2];
      return { ...c, stance: down / c.frames, rot: arrays[`${c.name}.rot`], root: arrays[`${c.name}.root`] };
    }),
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
