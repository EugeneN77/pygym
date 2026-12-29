/** Measures how a player gets round someone. */
import { BONE } from '../../../src/anim/skeleton';
import type { Move } from '../../../src/anim/moves';
import { palmOf } from '../../../pipeline/moves/poseKit';
import { aim, body, bone, DEG, hipHeight, shape, travelAt } from './human';

export function plantedFoot(m: Move, t: number): 'L' | 'R' | 'both' | 'none' {
  const f = Math.round(t * 60) * 2, l = m.contact[f], r = m.contact[f + 1];
  return l && r ? 'both' : l ? 'L' : r ? 'R' : 'none';
}
/** Metres to the right of where the player began, at the end. */
export const sideways = (m: Move) => travelAt(m, m.seconds)[0];
/** How far the player has turned by the end, degrees. */
export const turnDeg = (m: Move) => Math.abs(travelAt(m, m.seconds)[2]) * DEG;
export const lowestHip = (m: Move) => Math.min(...Array.from({ length: m.frames }, (_, f) => hipHeight(m, f / 60)));
/** How far the ball of a foot is to the right of the hips, metres. */
export function footOut(m: Move, t: number, foot: 'L' | 'R'): number { const s = shape(m, t); return bone(s, `toe${foot}`)[0] - bone(s, 'pelvis')[0]; }
/** How far the trunk leans to the right, degrees. */
export function leanDeg(m: Move, t: number): number { const s = shape(m, t), up = aim(s, 'spine2', [0, 1, 0]); return Math.atan2(up[0], up[1]) * DEG; }
/** Speed over the pitch at `t`, m/s, along and across the way the player set off. */
export function paceAt(m: Move, t: number, h = 0.05): [number, number] {
  const a = travelAt(m, t - h), b = travelAt(m, t + h), dt = Math.min(m.seconds, t + h) - Math.max(0, t - h);
  return [(a[1] - b[1]) / dt, (b[0] - a[0]) / dt];
}
/** A pushing arm: how straight it is, 0–1, where the palm is from the hips, and which way it faces. */
export function push(m: Move, t: number, side: 'L' | 'R') {
  const s = shape(m, t), arm = [`upperArm${side}`, `hand${side}`].map(n => bone(s, n)), palm = palmOf(body, s, side === 'L' ? 0 : 1);
  return { straight: Math.hypot(arm[1][0] - arm[0][0], arm[1][1] - arm[0][1], arm[1][2] - arm[0][2]) / body.armLength, at: palm.at, faces: palm.normal, shoulder: s.p[BONE[`upperArm${side}`] * 3 + 1] };
}
