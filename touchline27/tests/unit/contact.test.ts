/** What the rules will do to players who are in the middle of something: more tacklers, offloads, one of them up before the other. */
import { describe, expect, test, vi } from 'vitest';
import type { MoveId } from '../../src/anim/moves';
import type { HitId } from '../../src/core/hits';
import { falling } from './helpers/fall';
import { advance, joint, largestJump, running } from './helpers/act';
import { Formation, hipHeightOf } from './helpers/hold';
import { gridOf, HIT_IDS } from './helpers/pair';
import { moves } from './helpers/run';
import { everyShow, Tackled, Watch } from './helpers/world';

vi.setConfig({ testTimeout: 60000 });
/** Degrees that a bone may turn in a sixtieth of a second: running and ball handling, and tackles and falls. */
const RUN = 33, CONTACT = 42;
/** The fingertips of an arm that throws the ball out within a tenth of a second. */
const THROW = 45;
/** The toes of the foot that pushes off for a dive, which straighten while it whips up behind. */
const WHIP = 50;
/** How high the hips of the carrier are at most from `at` on, metres, when they do nothing but fall. */
const topOf = (id: HitId, physics: boolean, at: number, seen = 0) => { const w = new Tackled(id, { physics }).hit().until(at); w.until(2, () => { seen = Math.max(seen, w.hips(0)); }); w.end(); return seen; };

describe.each([true, false])('offloads in the tackle, with physics: %s', physics => {
  test.each(gridOf(HIT_IDS, [0.2, 0.4, 0.55]) as [HitId, number][])('%s, %s s after it', (id, at) => {
    const w = new Tackled(id, { physics }).hit().until(at), { release } = moves.get('offloadL').marks, out = new Float64Array(7);
    const chest = () => { const p = w.joint(0, 'spine4'), h = w.joint(0, 'handL'); return Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]); };
    let top = 0, reach = 0;
    w.animator.play(0, 'offloadL');
    w.until(at + release, () => { top = Math.max(top, w.hips(0)); reach = Math.max(reach, chest()); });
    expect(w.animator.ball(0, out)).toBe(true); w.animator.carry(0, 'none');
    w.until(2, () => { top = Math.max(top, w.hips(0)); });
    // They go on falling, and the arm still brings the ball out to the side.
    expect(top).toBeLessThan(topOf(id, physics, at) + 0.05); expect(w.hips(0)).toBeLessThan(0.45); expect(w.animator.resting(0)).toBe(true);
    // Later that arm may be underneath, or caught between the two, and all it can do is flick the ball away.
    expect(reach).toBeGreaterThan(at < 0.3 ? 0.45 : 0.3); expect(w.watch.turn[0], w.watch.turnAt[0]).toBeLessThan(CONTACT);
    w.end();
  });
});

describe('a second tackler', () => {
  test.each(gridOf([0.1, 0.2, 0.3], ['hitBehindWaist', 'hitLeftLegs', 'hitRightWaist'], [[0.12, 0.2], [0.3, 0.4]]) as [number, HitId, [number, number]][])('who joins after %s s with %s from %s m off is not teleported', (at, id, off) => {
    const w = new Tackled('hitFrontWaist', { others: 1, speed: 6 }); w.near(2, id, off); w.step(); w.step();
    w.hit().until(at); w.watch.reset(); w.watch.look(w.time);
    w.join(2, id, off); w.until(at + 0.3);
    // The carrier alone goes 10 cm a frame, and the way to their place takes up to 6 cm more.
    expect(w.watch.hop[2]).toBeLessThan(0.25); expect(w.watch.turn[2], w.watch.turnAt[2]).toBeLessThan(CONTACT); expect(w.watch.turn[0], w.watch.turnAt[0]).toBeLessThan(CONTACT);
    w.end();
  });
  test.each(gridOf([0.4, 0.8, 1.5], [true, false]) as [number, boolean][])('who comes after %s s is too late, with physics: %s', (at, physics) => {
    const w = new Tackled('hitFrontWaist', { others: 1, physics }); w.near(2, 'hitBehindWaist', [0.1, 0.2]); w.step();
    w.hit().until(at); let top = 0;
    expect(w.animator.hit(0, 2, 'hitBehindWaist')).toBe(false); expect(w.animator.current(2)).toBe(null);
    w.until(at + 1, () => { top = Math.max(top, w.hips(0)); });
    expect(top).toBeLessThan(topOf('hitFrontWaist', physics, at) + 0.08); expect(w.watch.turn[0], w.watch.turnAt[0]).toBeLessThan(CONTACT);
    w.end();
  });
});

test.each(gridOf(HIT_IDS, ['getUp', 'presentBall'], [true, false]) as [HitId, 'getUp' | 'presentBall', boolean][])('after %s the carrier does %s first, with physics: %s, and the tackler stays where they lie', (id, what, physics) => {
  const w = new Tackled(id, { physics }).hit().until(1.6); w.watch.reset(); w.watch.look(w.time);
  if (what === 'getUp') w.animator.getUp(0); else w.animator.play(0, 'presentBall');
  w.until(3);
  expect(w.watch.turn[1], w.watch.turnAt[1]).toBeLessThan(CONTACT); expect(w.watch.hop[1]).toBeLessThan(0.06); expect(w.hips(1)).toBeLessThan(0.45);
  w.end();
});

test.each(gridOf(['offloadL', 'offloadR'], ['both', 'left', 'right'], [0, 0.1, 0.2, 0.3]) as [MoveId, 'both' | 'left' | 'right', number][])('%s with the ball carried in %s, %s s into the stride', (id, how, wait) => {
  const r = running(5), ball = new Float64Array(7), side = id === 'offloadL' ? 'handL' : 'handR';
  r.animator.carry(0, how); advance(r, 0.6 + wait); r.animator.play(0, id);
  const { release } = moves.get(id).marks, before = largestJump(r, release - 1 / 60);
  expect(before).toBeLessThan(THROW); expect(r.animator.ball(0, ball)).toBe(true);
  const h = joint(r, side); expect(Math.hypot(ball[0] - h[0], ball[1] - h[1], ball[2] - h[2])).toBeLessThan(0.2);
  r.animator.carry(0, 'none'); expect(largestJump(r, 0.5)).toBeLessThan(THROW);
});

test.each(gridOf(HIT_IDS, ['none', 'right']) as [HitId, 'none' | 'right'][])('after %s, with %s hands on the ball, free hands stay on top of the turf and do not flip', (id, carry) => {
  for (const speed of [2, 6, 9]) {
    const f = falling(id, speed, { carry });
    expect(f.deepestHand, `${speed} m/s: ${f.handAt}`).toBeGreaterThan(-0.03); expect(f.largestJump, `${speed} m/s: ${f.jumpAt}`).toBeLessThan(CONTACT);
  }
});

test.each([0.98, 1, 1.05, 1.6, 3])('a scrum whose drive is called %s s after the bind has stayed down', at => {
  const s = new Formation('scrum', { drive: at }).go(0.9), watch = new Watch(() => s.animator, s.slots.length), hips = s.slots.map((_, i) => hipHeightOf(s, i));
  const on = (to: number) => { while (s.time < to - 1e-6) { s.step(); watch.look(s.time); s.slots.forEach((_, i) => expect(Math.abs(hipHeightOf(s, i) - hips[i])).toBeLessThan(0.15)); } };
  on(at - 1 / 60); expect(s.animator.current(0)).toBe('scrumBind');
  on(at + 0.5); expect(s.animator.current(0)).toBe('scrumDrive');
  watch.turn.forEach((turn, i) => expect(turn, `player ${i} ${watch.turnAt[i]}`).toBeLessThan(RUN));
});

describe('tackles while the ball moves', () => {
  test.each(gridOf(HIT_IDS, [0.05, 0.15, 0.3]) as [HitId, number][])('%s, %s s into a pass', (id, into) => {
    const w = new Tackled(id); w.animator.play(0, 'passLongL');
    for (let t = 0; t < into - 1e-6; t += 1 / 60) w.step();
    if (into >= moves.get('passLongL').marks.release) w.animator.carry(0, 'none');
    w.hit().until(2);
    expect(w.watch.turn[0], w.watch.turnAt[0]).toBeLessThan(CONTACT); expect(w.animator.resting(0)).toBe(true);
    w.end();
  });
  test.each([0, 0.05, 0.1, 0.2])('a pass %s s after a catch', wait => {
    const r = running(5), ball = new Float64Array(7), { catch: takes } = moves.get('catchChest').marks, { release } = moves.get('passLongL').marks;
    r.animator.play(0, 'catchChest'); advance(r, takes); r.animator.carry(0, 'both'); advance(r, wait);
    r.animator.play(0, 'passLongL'); expect(largestJump(r, release)).toBeLessThan(CONTACT + 6);
    r.animator.carry(0, 'none'); expect(largestJump(r, 0.5)).toBeLessThan(RUN); expect(r.animator.ball(0, ball)).toBe(false);
  });
});

test.each([0, 1, 2, 3, 4, 5])('everything in the viewer and the films plays without a jump, part %i of 6', part => {
  for (const { name, turn, at } of everyShow(part, 6)) expect(turn, `${name}: ${at}`).toBeLessThan(name === 'diveScore' ? WHIP : CONTACT);
});
