/** Reads what a player's body says from the outside. */
import { palmOf } from '../../../pipeline/moves/poseKit';
import type { AgentState } from '../../../src/anim/animator';
import { PART, shapeOf, type PartName } from '../../../src/anim/bodyShape';
import type { Move, MoveId } from '../../../src/anim/moves';
import { BONE } from '../../../src/anim/skeleton';
import { advance } from './act';
import { loop, loopShape } from './gait';
import { aim, body, bone, DEG, lowestSkin, moves, shape, type Shape, type V } from './human';
import { shapes } from './pair';
import { Run } from './run';

const each = (m: Move, step = 2) => Array.from({ length: Math.ceil(m.frames / step) }, (_, k) => k * step / 60);
export const highestHand = (m: Move): number => Math.max(...each(m).map(t => Math.max(bone(shape(m, t), 'handL')[1], bone(shape(m, t), 'handR')[1])));
/** How far the face looks down, degrees. Below 0 it looks up. */
export const headPitchDeg = (m: Move, t: number): number => -Math.asin(aim(shape(m, t), 'head', [0, 0, -1])[1]) * DEG;
/** Most air under the lowest bit of the body at any time, metres. */
export const mostAir = (m: Move): number => Math.max(...each(m, 1).map(t => lowestSkin(m, t)));

/** Metres from the middle of a palm to the skin of a part of the own body, below 0 inside it. */
function palmToOwn(ends: Float64Array, build: number, part: PartName, palm: readonly number[]): number {
  const k = PART[part], a = ends.subarray(k * 6, k * 6 + 3), b = ends.subarray(k * 6 + 3, k * 6 + 6), d = [0, 1, 2].map(c => b[c] - a[c]);
  const u = Math.min(1, Math.max(0, d.reduce((s, x, c) => s + x * (palm[c] - a[c]), 0) / d.reduce((s, x) => s + x * x, 1e-9)));
  return Math.hypot(...d.map((x, c) => palm[c] - a[c] - x * u)) - shapes[build].radius[k];
}
/** Furthest that either palm is off `part`, and deepest it is in it, from `from` to `to` seconds into a move, or while standing about. */
export function handsOn(id: MoveId | null, part: (side: 'L' | 'R') => PartName, state: Partial<AgentState>, from: number, to: number): { off: number; deep: number } {
  const r = advance(new Run(state, 1), 1), out = { off: -9, deep: 9 }, build = state.build ?? 3, q = new Float64Array(7);
  if (id) r.animator.play(0, id);
  for (let f = 1; f / 60 <= to; f++) {
    r.step(1 / 60);
    if (f / 60 < from) continue;
    const ends = shapeOf(shapes, r.animator, 0);
    for (const [h, s] of (['L', 'R'] as const).entries()) {
      r.animator.bone(0, BONE[`hand${s}`], q);
      const [x, y, z, w] = [q[3], q[4], q[5], q[6]], v = [...shapes[build].palm.subarray(h * 6, h * 6 + 3)] as V;
      const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
      const gap = palmToOwn(ends, build, part(s), [q[0] + v[0] + w * tx + y * tz - z * ty, q[1] + v[1] + w * ty + z * tx - x * tz, q[2] + v[2] + w * tz + x * ty - y * tx]);
      out.off = Math.max(out.off, gap); out.deep = Math.min(out.deep, gap);
    }
  }
  return out;
}
/** How far elbows stick out past the shoulders while standing with a loop, metres. */
export function elbowsOut(name: string): number {
  const c = loop(name), s: Shape = loopShape(c, 0), wide = (n: string) => bone(s, `${n}R`)[0] - bone(s, `${n}L`)[0];
  return (wide('foreArm') - wide('upperArm')) / 2;
}
export const palmAt = (m: Move, t: number, side: 0 | 1) => palmOf(body, shape(m, t), side).at;
export { moves };
