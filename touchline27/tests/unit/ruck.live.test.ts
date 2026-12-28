/** What a real ruck needs of the animator that a film does not: places that are still empty, people who come and go, and a hold that lasts. */
import { describe, expect, test } from 'vitest';
import { newAgent } from '../../src/anim/animator';
import { Live, shapesGap } from './helpers/live';
import { HOLDS } from '../../src/core/holds';

const slots = HOLDS.ruck, at = (n: number) => ({ x: slots[n].x, z: slots[n].z, heading: slots[n].turn });

describe('binding while nobody is there yet', () => {
  test('somebody alone takes the pose and holds nobody', () => {
    const w = new Live([at(1)]); w.animator.bind(0, 'clearOut', -1, 0, -1, slots[1].grips); w.go(0.8);
    expect(w.animator.current(0)).toBe('clearOut'); expect(w.hips(0)).toBeLessThan(0.85); expect(w.jump).toBeLessThan(42);
  });
  test('with one there, the other hand stays where the move has it', () => {
    const both = new Live([at(1), at(4)]), alone = new Live([at(1)]);
    both.animator.bind(0, 'clearOut', -1, 0, 1, slots[1].grips); both.animator.bind(1, 'clearOut', -1, 0, 0, slots[4].grips); alone.animator.bind(0, 'clearOut', -1, 0, -1);
    both.go(0.8); alone.go(0.8);
    expect(shapesGap(both, 0, 1, 1)).toBeLessThan(0.05); expect(both.apart(0, 'handL', alone)).toBeLessThan(0.25);
  });
  test('binds to the right side of somebody who is not there', () => {
    const l = new Live([at(2)]), r = new Live([at(3)]);
    l.animator.bind(0, 'bindDrive', -1, 0, -1, undefined, false); r.animator.bind(0, 'bindDrive', -1, 0, -1, undefined, true); l.go(0.8); r.go(0.8);
    const out = (w: Live) => (w.joint(0, 'handL')[0] + w.joint(0, 'handR')[0]) / 2 - w.agents[0].x;
    expect(Math.sign(out(l))).toBe(-Math.sign(out(r)));
  });
});

test('whoever comes later is taken hold of without the move starting again', () => {
  const w = new Live([at(1), { x: 9, z: 9 }, at(4)]);
  w.animator.bind(0, 'clearOut', -1, 0, 2, slots[1].grips); w.animator.bind(2, 'clearOut', -1, 0, 0, slots[4].grips); w.go(0.9); const hips = w.hips(0);
  Object.assign(w.agents[1], at(2)); w.animator.reset(1); w.animator.bind(1, 'bindDrive', 0, 0, 0, slots[2].grips); w.animator.rebind(0, 1, 2, slots[1].grips); w.fresh();
  w.go(0.6);
  expect(shapesGap(w, 0, 0, 1)).toBeLessThan(0.05); expect(shapesGap(w, 0, 1, 2)).toBeLessThan(0.05); expect(Math.abs(w.hips(0) - hips)).toBeLessThan(0.08); expect(w.jump, w.jumpAt).toBeLessThan(42);
});
test('whoever leaves is let go of, and the arm does not jump', () => {
  const w = new Live([at(1), at(2), at(4)]);
  w.animator.bind(0, 'clearOut', 1, 0, 2, slots[1].grips); w.animator.bind(1, 'bindDrive', 0, 0, 0, slots[2].grips); w.animator.bind(2, 'clearOut', -1, 0, 0, slots[4].grips); w.go(1); w.jump = 0;
  w.animator.rebind(0, -1, 2, slots[1].grips); w.animator.stop(1); w.drive = (_, dt) => { w.agents[1].x -= 2 * dt; }; w.go(0.5);
  expect(w.jump, w.jumpAt).toBeLessThan(42); expect(shapesGap(w, 0, 1, 2)).toBeLessThan(0.05);
});
test('they hold on for as long as it takes', () => {
  const w = new Live([at(1), at(4)]);
  w.animator.bind(0, 'clearOut', -1, 0, 1, slots[1].grips); w.animator.bind(1, 'clearOut', -1, 0, 0, slots[4].grips); w.go(1); w.jump = 0;
  w.animator.keep(0); w.animator.keep(1);
  let worst = 0; w.drive = () => { worst = Math.max(worst, shapesGap(w, 0, 1, 1)); }; w.go(3);
  expect(w.animator.current(0)).toBe('clearOut'); expect(worst).toBeLessThan(0.05); expect(w.slide).toBeLessThan(0.02); expect(w.jump).toBeLessThan(20);
  w.drive = null; w.animator.stop(0); w.animator.stop(1); w.go(0.8);
  expect(w.animator.current(0)).toBe(null); expect(w.hips(0)).toBeGreaterThan(0.85); expect(w.jump, w.jumpAt).toBeLessThan(42);
});

test('getting up takes as long as the rules say', () => {
  const w = new Live([{ x: 0, z: 0 }]); w.animator.play(0, 'diveScore'); w.go(1.6); const id = w.animator.getUp(0, 1);
  w.go(0.9); expect(w.animator.current(0)).toBe(id); w.go(0.2); expect(w.animator.current(0)).toBe(null);
});

test('a player who is moved elsewhere starts anew there', () => {
  const w = new Live([{ x: 0, z: 0 }, { x: 0.4, z: 0.6 }]), fresh = new Live([{ x: 20, z: -8 }, { x: 0.4, z: 0.6 }]);
  w.animator.carry(0, 'both'); w.animator.play(0, 'diveScore'); w.go(1.7); w.animator.getUp(0); w.go(0.3);
  Object.assign(w.agents[0], newAgent({ x: 20, z: -8 })); w.animator.reset(0); w.go(0.05); fresh.go(0.05);
  // Somebody who stands sways over their feet by this much.
  expect(w.apart(0, 'pelvis', fresh)).toBeLessThan(0.25); expect(w.hips(0)).toBeGreaterThan(0.85); expect(w.animator.current(0)).toBe(null); expect(w.animator.ball(0, new Float64Array(7))).toBe(false);
  w.fresh(); w.go(0.5); expect(w.jump, w.jumpAt).toBeLessThan(15); expect(Math.abs(w.joint(0, 'pelvis')[0] - 20)).toBeLessThan(0.15);
});
