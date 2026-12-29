/** Measures moves the way a movement coach would: joint angles, heights, speeds and feet. */
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { RigBody, type Part } from '../../../pipeline/moves/body';
import { loadMoves, sampleMove, type Move, type MoveId, type MoveSet, type Track } from '../../../src/anim/moves';
import { loadPlayers } from '../../../src/anim/playerPack';
import { BONE, BONES } from '../../../src/anim/skeleton';

export const read = (name: string) => {
  const file = readFileSync(new URL(`../../../assets/${name}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
export const players = loadPlayers(read('players.bin'));
export const moves: MoveSet = loadMoves(read('moves.bin'));
export const body = new RigBody(players);
export type V = [number, number, number];
export const DEG = 180 / Math.PI, N = BONES.length, ALL = BONES.map((_, i) => i);
export const STANDING_HIP = body.rig.bind[BONE.pelvis * 3 + 1];

export interface Shape { q: Float64Array; p: Float64Array }
/** The whole body at time `t`, in the ground frame the move started in. */
export function shape(m: Move, t: number): Shape {
  const rot = new Float64Array(N * 4), root = new Float64Array(3);
  sampleMove(m, t, ALL, rot, root);
  const at = travelAt(m, t), c = Math.cos(at[2]), s = Math.sin(at[2]);
  const out = body.stand(rot, root);
  // Positive turns go to the right, which is clockwise from above.
  for (let i = 0; i < N; i++) {
    const x = out.p[i * 3], z = out.p[i * 3 + 2];
    out.p[i * 3] = at[0] + x * c - z * s; out.p[i * 3 + 2] = at[1] + x * s + z * c;
  }
  return out;
}
export function travelAt(m: Move, t: number): V {
  const at = Math.min(m.frames - 1, Math.max(0, t * 60)), a = Math.floor(at), b = Math.min(m.frames - 1, a + 1), u = at - a;
  return [0, 1, 2].map(k => m.travel[a * 3 + k] * (1 - u) + m.travel[b * 3 + k] * u) as V;
}
export const bone = (s: Shape, name: string): V => [s.p[BONE[name] * 3], s.p[BONE[name] * 3 + 1], s.p[BONE[name] * 3 + 2]];
export function aim(s: Shape, name: string, v: V): V {
  const [x, y, z, w] = s.q.subarray(BONE[name] * 4, BONE[name] * 4 + 4);
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
export const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const hipHeight = (m: Move, t: number) => bone(shape(m, t), 'pelvis')[1];
/** chestUp: 1 faces the sky, −1 the ground. chestSide: 1 lies on the left side, −1 on the right. */
export function facing(m: Move, t: number) {
  const s = shape(m, t);
  return { chestUp: aim(s, 'spine4', [0, 0, -1])[1], chestSide: aim(s, 'spine4', [1, 0, 0])[1] };
}
export function speedAt(m: Move, t: number): number {
  const h = 0.05, a = travelAt(m, t - h), b = travelAt(m, t + h);
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / (Math.min(m.seconds, t + h) - Math.max(0, t - h));
}
/** Bend of every knee and elbow at one moment: positive is the way the joint really folds. */
export function bendsOf(s: Shape): Record<string, number> {
  const out: Record<string, number> = {}, bind = body.rig.bind;
  for (const [upper, lower, end, sign] of [['thigh', 'calf', 'foot', 1], ['upperArm', 'foreArm', 'hand', -1]] as const) for (const side of ['L', 'R']) {
    const at = (n: string): V => [bind[BONE[n] * 3], bind[BONE[n] * 3 + 1], bind[BONE[n] * 3 + 2]];
    const u = [0, 1, 2].map(k => at(lower + side)[k] - at(upper + side)[k]) as V, w = [0, 1, 2].map(k => at(end + side)[k] - at(lower + side)[k]) as V;
    const axis: V = [u[1] * sign, -u[0] * sign, 0], n = Math.hypot(...axis); // u × (0, 0, sign)
    const a = aim(s, upper + side, [axis[0] / n, axis[1] / n, 0]), du = aim(s, upper + side, u), dw = aim(s, lower + side, w);
    const c: V = [du[1] * dw[2] - du[2] * dw[1], du[2] * dw[0] - du[0] * dw[2], du[0] * dw[1] - du[1] * dw[0]];
    out[lower + side] = Math.atan2(a[0] * c[0] + a[1] * c[1] + a[2] * c[2], du[0] * dw[0] + du[1] * dw[1] + du[2] * dw[2]) * DEG;
  }
  return out;
}
/** Fastest turn of any joint against its parent between frames, degrees per second. */
export function fastestJoint(m: Move): { speed: number; bone: string; at: number } {
  const a = new Float64Array(N * 4), b = new Float64Array(N * 4), root = new Float64Array(3);
  let worst = { speed: 0, bone: '', at: 0 };
  sampleMove(m, 0, ALL, a, root);
  for (let f = 1; f < m.frames; f++) {
    sampleMove(m, f / 60, ALL, b, root);
    for (let i = 1; i < N; i++) {
      const d = Math.abs(a[i * 4] * b[i * 4] + a[i * 4 + 1] * b[i * 4 + 1] + a[i * 4 + 2] * b[i * 4 + 2] + a[i * 4 + 3] * b[i * 4 + 3]);
      const speed = 2 * Math.acos(Math.min(1, d)) * DEG * 60;
      if (speed > worst.speed) worst = { speed, bone: BONES[i].name, at: f / 60 };
    }
    a.set(b);
  }
  return worst;
}
/** Furthest a foot drifts while the move says it is planted, metres. */
export function footDrift(m: Move): number {
  let worst = 0;
  const from: (V | null)[] = [null, null];
  for (let f = 0; f < m.frames; f++) {
    const s = shape(m, f / 60);
    ['toeL', 'toeR'].forEach((name, k) => {
      if (!m.contact[f * 2 + k]) { from[k] = null; return; }
      const p = bone(s, name), start = from[k] ??= p;
      worst = Math.max(worst, Math.hypot(p[0] - start[0], p[2] - start[2]));
    });
  }
  return worst;
}
/** Height of the lowest bit of skin, on these parts of the body. */
export function lowestSkin(m: Move, t: number, parts: readonly Part[] = ['rest', 'hands', 'feet']): number {
  const s = shape(m, t);
  return Math.min(...parts.map(part => body.lowest(s, part)));
}
export function deepest(m: Move): { depth: number; at: number; part: string } {
  let worst = { depth: 9, at: 0, part: '' };
  for (let f = 0; f < m.frames; f += 2) {
    const s = shape(m, f / 60);
    for (const part of ['rest', 'hands', 'feet'] as const) {
      const depth = body.lowest(s, part);
      if (depth < worst.depth) worst = { depth, at: f / 60, part };
    }
  }
  return worst;
}
/** What every move must respect, whoever or whatever made it. */
export function expectHuman(m: Move, name: string = m.id): void {
  for (let f = 0; f < m.frames; f += 2) for (const [joint, bend] of Object.entries(bendsOf(shape(m, f / 60)))) {
    expect(bend, `${name}: ${joint} at ${(f / 60).toFixed(2)} s`).toBeGreaterThan(-3);
    expect(bend, `${name}: ${joint} at ${(f / 60).toFixed(2)} s`).toBeLessThan(158);
  }
  const fast = fastestJoint(m), low = deepest(m);
  expect(fast.speed, `${name}: ${fast.bone} at ${fast.at.toFixed(2)} s`).toBeLessThan(1800);
  expect(footDrift(m), `${name}: planted feet`).toBeLessThan(0.02);
  expect(low.depth, `${name}: ${low.part} at ${low.at.toFixed(2)} s`).toBeGreaterThan(-0.01);
}
export const get = (id: MoveId, track?: Track) => moves.get(id, track);
