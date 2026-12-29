import { expect, test } from 'vitest';
import { MOVE_IDS, type Move } from '../../src/anim/moves';
import { advance, joint } from './helpers/act';
import { aim, bone, expectHuman, moves, shape, type V } from './helpers/human';
import { palmAt } from './helpers/mood';
import { Run } from './helpers/run';

const LEFT = 0, RIGHT = 1;
/** Every twentieth of a second while the signal stands. */
const standing = (m: Move): number[] => Array.from({ length: Math.floor((m.marks.down - m.marks.up) / 0.05) + 1 }, (_, k) => m.marks.up + k * 0.05);
/** Whistle in the hand: where lips are, seen from the head joint as it turns. */
const lips = (m: Move, t: number): V => { const s = shape(m, t), at = bone(s, 'head'), off = aim(s, 'head', [0, -0.038, -0.121]); return [at[0] + off[0], at[1] + off[1], at[2] + off[2]]; };
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('there are six signals, all for the arms alone, and they stand long enough to be read', () => {
  expect(MOVE_IDS.referee).toEqual(['whistle', 'awardL', 'awardR', 'signalTry', 'signalTmo', 'noOffence']);
  for (const id of MOVE_IDS.referee) {
    const m = moves.get(id); expect(m.part, id).toBe('upper'); expectHuman(m);
    expect(m.marks.up, id).toBeGreaterThan(0.15); expect(m.marks.up, id).toBeLessThan(0.6); expect(m.marks.down - m.marks.up, id).toBeGreaterThan(id === 'whistle' ? 0.4 : 0.8); expect(m.seconds - m.marks.down, id).toBeGreaterThan(0.25);
  }
});
test.each([['awardR', RIGHT, 1], ['awardL', LEFT, -1]] as const)('%s points up to that side, with the arm straight', (id, side, way) => {
  const m = moves.get(id), s = way > 0 ? 'R' : 'L';
  for (const t of standing(m)) {
    const body = shape(m, t), chest = bone(body, 'spine4'), shoulder = bone(body, `upperArm${s}`), palm = palmAt(m, t, side);
    expect((palm[0] - chest[0]) * way, `${t}`).toBeGreaterThan(0.5); expect(palm[1] - shoulder[1], `${t}`).toBeGreaterThan(0.2);
    expect(far(shoulder, bone(body, `hand${s}`)), `${t}`).toBeGreaterThan(0.5);
  }
});
test('the two awards are each other in a mirror', () => {
  const l = moves.get('awardL'), r = moves.get('awardR');
  for (const t of standing(r)) { const a = palmAt(l, t, LEFT), b = palmAt(r, t, RIGHT); expect(far([-a[0], a[1], a[2]], b), `${t}`).toBeLessThan(0.02); }
});
test('a try is an arm straight up', () => {
  const m = moves.get('signalTry');
  for (const t of standing(m)) { const head = bone(shape(m, t), 'head'), palm = palmAt(m, t, RIGHT); expect(palm[1] - head[1], `${t}`).toBeGreaterThan(0.45); expect(Math.hypot(palm[0] - head[0], palm[2] - head[2]), `${t}`).toBeLessThan(0.35); }
});
test('asking for the replay draws a screen in the air with both hands', () => {
  const m = moves.get('signalTmo');
  for (const side of [LEFT, RIGHT] as const) {
    const way = side ? 1 : -1, at = standing(m).map(t => palmAt(m, t, side)), out = at.map(p => p[0] * way), up = at.map(p => p[1]);
    // Half of the box each: from the middle out, down and back to the middle.
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.12); expect(Math.max(...out)).toBeGreaterThan(0.175); expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(0.25);
    for (const p of at) expect(p[2]).toBeLessThan(-0.25); // in front, where everybody sees it
  }
});
test('no offence: the forearms cross, and part wide', () => {
  const m = moves.get('noOffence'), gaps = Array.from({ length: Math.floor(m.marks.down / 0.05) + 1 }, (_, k) => palmAt(m, k * 0.05, RIGHT)[0] - palmAt(m, k * 0.05, LEFT)[0]);
  expect(Math.min(...gaps)).toBeLessThan(-0.15); expect(palmAt(m, m.marks.down, RIGHT)[0] - palmAt(m, m.marks.down, LEFT)[0]).toBeGreaterThan(0.9);
  // One forearm above the other, not through it.
  const at = gaps.indexOf(Math.min(...gaps)) * 0.05, s = shape(m, at); expect(Math.abs(bone(s, 'handR')[1] - bone(s, 'handL')[1])).toBeGreaterThan(0.08);
});
test('the whistle is at the lips', () => { const m = moves.get('whistle'); for (const t of standing(m)) expect(far(palmAt(m, t, RIGHT), lips(m, t)), `${t}`).toBeLessThan(0.13); });
test('a referee can do all of it at a jog, and back again without a jolt', () => {
  for (const id of MOVE_IDS.referee) {
    const r = advance(new Run({ speed: 3 }, 1), 1); r.animator.play(0, id); advance(r, moves.get(id).seconds + 0.5);
    expect(r.maxFootSlide, id).toBeLessThan(0.02); expect(r.maxJointStepDeg, id).toBeLessThan(30);
  }
  const r = advance(new Run({ speed: 3 }, 1), 1); r.animator.play(0, 'signalTry'); advance(r, 0.9); expect(joint(r, 'handR')[1]).toBeGreaterThan(joint(r, 'head')[1] + 0.3);
});
