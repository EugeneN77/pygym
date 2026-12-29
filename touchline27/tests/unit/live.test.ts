/** What a real match needs of the animator that a film does not: places in a ruck that are still empty, people who come and go, a hold that lasts, and a ball that never leaves the hand. */
import { describe, expect, test } from 'vitest';
import { newAgent } from '../../src/anim/animator';
import { ballGap, Live, shapesGap, trunksOverlap } from './helpers/live';
import { HITS, ROOM_FOR, type HitId } from '../../src/core/hits';
import { HOLDS } from '../../src/core/holds';
import { falls } from './helpers/fall';
import { moves } from './helpers/run';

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

test.each([['offloadL', 0], ['offloadL', 0.2], ['offloadR', 0.2], ['offloadL', 0.3], ['offloadR', 0.3]] as const)('the ball stays in the hand that throws it in %s, begun %f s into a tackle', (id, begins) => {
  for (const hit of ['hitRightWaist', 'hitFrontLegs', 'hitLeftLegs'] as const) {
    const h = HITS[hit], w = new Live([{ speed: 5 }, { x: h.x, z: h.z, heading: h.turn, speed: 5, build: 1 }], { falls }), [a, b] = w.agents; w.animator.carry(0, 'both');
    w.drive = (_, dt) => { for (const p of [a, b]) p.z -= p.speed * dt; }; w.go(0.5); w.animator.hit(0, 1, hit); w.go(begins);
    w.animator.play(0, id); let worst = 0; const drive = w.drive, t0 = w.time;
    w.drive = (t, dt) => { drive(t, dt); if (t - t0 > dt * 1.5) worst = Math.max(worst, ballGap(w, 0, id === 'offloadL' ? 0 : 1)); if (Math.abs(t - 0.5 - 0.35) < dt / 2) for (const i of [0, 1]) w.animator.fall(i, 0, -a.speed, w.agents[i].x, w.agents[i].z - 1.5); };
    w.go(moves.get(id).marks.release); expect(worst, hit).toBeLessThan(0.03);
  }
});

test.each(Object.entries(ROOM_FOR) as [HitId, readonly HitId[]][])('next to %s there is room for a second tackler', (first, others) => {
  for (const second of others) for (const speed of [0, 5]) for (const [b, c] of [[1, 2], [3, 4], [5, 0]]) {
    const at = (id: HitId, build: number) => ({ x: HITS[id].x, z: HITS[id].z, heading: HITS[id].turn, speed, build }), w = new Live([{ speed }, at(first, b), at(second, c)]); let worst = 0;
    w.drive = (_, dt) => { for (const p of w.agents) p.z -= p.speed * dt; }; w.go(0.2); w.animator.hit(0, 1, first); w.go(0.1); w.animator.hit(0, 2, second); w.go(0.1);
    for (let n = 0; n < 9; n++) { w.step(); worst = Math.max(worst, trunksOverlap(w, 1, 2)); }
    expect(worst, `${second} at ${speed} m/s, builds ${b} and ${c}`).toBeLessThan(0.06);
  }
});

test('somebody who takes up a second movement while they still come back from the first does not turn round in a flash', () => {
  const w = new Live([{ speed: 4 }], { falls }), [a] = w.agents; w.animator.carry(0, 'both'); w.drive = (_, dt) => { a.z -= a.speed * dt; }; w.go(0.4);
  w.animator.hit(0, 0, 'hitFrontWaist'); w.animator.fall(0, 0, -4, 0.3, a.z - 1.5); a.speed = 0; w.go(2.5); a.x += 0.3; a.heading += 1.2;
  w.animator.play(0, 'presentBall'); w.go(0.1); w.animator.getUp(0); let far = 0, was = w.joint(0, 'head');
  for (let n = 0; n < 20; n++) { w.step(); const now = w.joint(0, 'head'); far = Math.max(far, Math.hypot(now[0] - was[0], now[2] - was[2])); was = now; }
  expect(far).toBeLessThan(0.08);
});

/** How far the ball goes in every picture after somebody takes it who reaches for it 0.45 m too far to the left. */
function takes(then: (w: Live) => void = () => {}): number[] {
  const w = new Live([{}]), ball = new Float64Array(7); w.animator.play(0, 'catchChest'); w.animator.reachBall(0, 0, 1.15, -0.45, 1); w.go(0.3);
  let was = [-0.45, 1.15, -0.45]; w.animator.carry(0, 'both', [-0.45, 1.15, -0.45, 0, 0, 0, 1]); const steps: number[] = [];
  for (let n = 0; n < 12; n++) { w.step(); w.animator.ball(0, ball); steps.push(Math.hypot(ball[0] - was[0], ball[1] - was[1], ball[2] - was[2])); was = [...ball]; if (!n) then(w); } return steps;
}
test('a ball that comes into the hands slows down there, and never stops on the way', () => { const s = takes(); expect(s[0]).toBeGreaterThan(0.08); for (let n = 1; n < 6; n++) expect(s[n]).toBeLessThan(s[n - 1] + 0.01); });
test('it does not jump either if it has to go to one arm at once', () => { const s = takes(w => { w.animator.carry(0, 'left'); }); expect(Math.max(...s.slice(1))).toBeLessThan(0.13); });

test('a tackler stays with a carrier who turns right round in the tackle, and never flips over to the other side', () => {
  for (const way of [1, -1]) {
    const h = HITS.hitLeftLegs, w = new Live([{ speed: 3 }, { x: h.x - 0.6, z: h.z + 0.3, heading: h.turn - way * 2.6, speed: 3 }]), [a] = w.agents; w.go(0.2);
    w.drive = (t, dt) => { if (t > 0.2) a.heading += way * 9 * dt; }; w.animator.hit(0, 1, 'hitLeftLegs'); w.fresh(); w.go(0.35); expect(w.jump, w.jumpAt).toBeLessThan(75);
  }
});
test('a leg that has to come round to the other side of somebody on the ground takes its time', () => {
  const w = new Live([{}], { falls }), [a] = w.agents; w.animator.play(0, 'getUpBack'); w.go(0.05); w.fresh();
  // The place moves on under a foot that stands, until it has to come after it.
  w.drive = (_, dt) => { a.x += 2.4 * dt; a.z += 2.4 * dt; }; w.go(0.5); expect(w.jump, w.jumpAt).toBeLessThan(45); expect(w.slide).toBeLessThan(0.02);
});
