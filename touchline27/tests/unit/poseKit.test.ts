import { expect, test } from 'vitest';
import { bone, body, gap, shapeOf, type V } from './helpers/take';
import { buildMove, palmOf, type Key } from '../../pipeline/moves/poseKit';
import { BONE, BONES } from '../../src/anim/skeleton';

const feet = { footL: { at: [-0.16, 0, 0] as V, heading: -8, down: true }, footR: { at: [0.16, 0, 0] as V, heading: 8, down: true } };
const STAND: Omit<Key, 't'> = { ...feet, pelvisTurn: [0, 0, 0], chest: [0, 0, 0], handR: { at: [0.25, -0.35, -0.2], space: 'chest' }, handL: { at: [-0.25, -0.35, -0.2], space: 'chest' } };
/** A hard turn to the right with the feet planted. */
const TWIST = buildMove(body, null, [{ t: 0, ...STAND }, { t: 0.35, ...STAND, pelvis: [0.05, 0.95, 0.03], pelvisTurn: [8, 45, 5], chest: [0, 20, 0] }, { t: 0.7, ...STAND }], { seconds: 0.7 });
const handAt = (m: typeof TWIST, t: number) => palmOf(body, shapeOf(m, Math.round(t * 60)), 1).at;

test('an exact key is hit exactly', () => {
  const m = buildMove(body, null, [{ t: 0, ...STAND }, { t: 0.4, exact: true, handR: { at: [0.3, 1.2, -0.5], space: 'model' } }, { t: 0.8, ...STAND }], { seconds: 0.8 });
  expect(m.rot).toHaveLength(49);
  expect(gap(handAt(m, 0.4), [0.3, 1.2, -0.5])).toBeLessThan(0.005);
});
test('hands trail the body, as they do on a person', () => {
  const peak = (name: string) => {
    let best = 0, at = 0;
    for (let f = 1; f < 22; f++) {
      // How fast each part turns or swings round the player, seen from above.
      const [a, b] = [f - 1, f + 1].map(k => { const s = shapeOf(TWIST, k), l = bone(s, name + 'L'), r = bone(s, name + 'R'); return Math.atan2(r[2] - l[2], r[0] - l[0]); });
      if (Math.abs(b - a) > best) { best = Math.abs(b - a); at = f / 60; }
    }
    return at;
  };
  expect(peak('hand') - peak('thigh')).toBeGreaterThan(0.03);
});
test('a planted foot stays put through any body movement', () => {
  for (const s of ['L', 'R']) {
    const from = bone(shapeOf(TWIST, 0), `toe${s}`);
    for (let f = 0; f < TWIST.rot.length; f++) expect(gap(bone(shapeOf(TWIST, f), `toe${s}`), from)).toBeLessThan(0.005);
  }
  expect(TWIST.contact.flat().every(Boolean)).toBe(true);
});
test('a step lifts the foot, lands it and only counts as planted while it is still', () => {
  const m = buildMove(body, null, [{ t: 0, ...STAND }, { t: 0.1, ...STAND }, { t: 0.4, footR: { at: [0.16, 0, -0.5], heading: 0, down: true } }, { t: 0.6, ...feet, footR: { at: [0.16, 0, -0.5], heading: 0, down: true } }], { seconds: 0.6 });
  const toe = (t: number) => bone(shapeOf(m, Math.round(t * 60)), 'toeR');
  expect(toe(0.25)[1]).toBeGreaterThan(body.ground + 0.04);
  expect(gap(toe(0.4), toe(0.6))).toBeLessThan(0.005);
  expect(m.contact.map(c => c[1]).indexOf(false) / 60).toBeCloseTo(0.117, 2);
  expect(m.contact[15][1]).toBe(false); expect(m.contact[26][1]).toBe(true); expect(m.contact.every(c => c[0])).toBe(true);
});
test('palms face the way they are told and elbows point where they are told', () => {
  const m = buildMove(body, null, [{ t: 0, ...STAND, handR: { at: [0.2, 0, -0.42], space: 'chest', palm: [-1, 0, 0], elbow: [0.4, -1, 0] } }], { seconds: 0.1 }), s = shapeOf(m, 3);
  expect(palmOf(body, s, 1).normal[0]).toBeLessThan(-0.99);
  const shoulder = bone(s, 'upperArmR'), elbow = bone(s, 'foreArmR'), wrist = bone(s, 'handR');
  expect(elbow[1]).toBeLessThan((shoulder[1] + wrist[1]) / 2 - 0.05);
});
test('two hands on a ball stay on it while it moves', () => {
  const hold = { handL: { at: [-0.095, 0, 0] as V, space: 'ball' as const, palm: [1, 0, 0] as V }, handR: { at: [0.095, 0, 0] as V, space: 'ball' as const, palm: [-1, 0, 0] as V } };
  const m = buildMove(body, null, [{ t: 0, ...feet, ...hold, ball: { at: [0.1, -0.1, -0.35], turn: [0, 0, 0], space: 'chest' } }, { t: 0.4, ...feet, ...hold, chest: [0, 30, 0], ball: { at: [-0.25, 0, -0.45], turn: [40, -30, 0], space: 'chest' } }], { seconds: 0.4 });
  for (let f = 0; f <= 24; f++) { const s = shapeOf(m, f); expect(gap(palmOf(body, s, 0).at, palmOf(body, s, 1).at)).toBeCloseTo(0.19, 2); }
});
test('bones the keys leave alone keep the base movement', () => {
  const base = { rot: Array.from({ length: 20 }, () => TWIST.rot[21]), root: Array.from({ length: 20 }, () => TWIST.root[21]) };
  const m = buildMove(body, base, [{ t: 0, head: [0, 30, 0] }], { seconds: 0.2 });
  for (const name of ['pelvis', 'spine2', 'thighL', 'calfR', 'upperArmL']) m.rot[6][BONE[name]].forEach((x, c) => expect(x).toBeCloseTo(TWIST.rot[21][BONE[name]][c], 5));
  expect(BONES.length).toBe(m.rot[6].length);
});
