/** Measures a running loop the way a sprint coach reads film. */
import { bendsOf, type V } from './human';
import { loadClips, type Clip } from '../../../src/anim/clips';
import { body, read, bone } from './human';

export const clips = loadClips(read('clips.bin'));
export const loop = (name: string): Clip => {
  const all = [...clips.loops, ...Object.values(clips.sideways), ...clips.idles], c = all.find(l => l.name === name);
  if (!c) throw new Error(`no loop named ${name}`);
  return c;
};
export const loopShape = (c: Clip, f: number) => body.stand(c.rot.subarray(f * 71 * 4, (f + 1) * 71 * 4), c.root.subarray(f * 3, f * 3 + 3));
const angle = (a: V, b: V) => Math.atan2(b[2] - a[2], a[1] - b[1]) * -180 / Math.PI; // from hanging straight down, positive forwards

export function measureGait(c: Clip) {
  const period = c.cycle / c.speed, shapes = Array.from({ length: c.frames }, (_, f) => loopShape(c, f));
  let lean = 0, knee = 0, thigh = -180, hips = 0;
  const elbow = { min: 999, max: -999 };
  for (const s of shapes) {
    const p = bone(s, 'pelvis'), n = bone(s, 'neck1'), b = bendsOf(s);
    lean += Math.atan2(p[2] - n[2], n[1] - p[1]) * 180 / Math.PI / shapes.length;
    hips += p[1] / shapes.length;
    knee = Math.max(knee, b.calfL, b.calfR);
    thigh = Math.max(thigh, angle(bone(s, 'thighL'), bone(s, 'calfL')), angle(bone(s, 'thighR'), bone(s, 'calfR')));
    elbow.min = Math.min(elbow.min, b.foreArmL, b.foreArmR); elbow.max = Math.max(elbow.max, b.foreArmL, b.foreArmR);
  }
  let down = 0;
  for (let f = 0; f < c.frames; f++) down += c.contact[f * 2];
  return { stepsPerSecond: 2 / period, step: c.cycle / 2, contact: down / c.frames * period, leanDeg: lean, kneeDeg: knee, thighLiftDeg: thigh, elbowDeg: elbow, hipHeight: hips };
}
