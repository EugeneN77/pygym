import { expect, test } from 'vitest';
import { LEVEL_BONES } from '../../src/anim/skeleton';
import { advance, bendsNow, footSlip, gap3, handAt, headAngles, joint, largestGap, largestJump, LEG_BONES, moving, playFor, playFrom, poseGap, running, shoulderAt, withCelebration } from './helpers/act';
import { moves, Run } from './helpers/run';

/** Degrees a bone may turn in a sixtieth of a second. A sprinter's shin and foot reach 28, and toes on top of that a little more. */
const JUMP_LIMIT = 33;
/** Runs `check` for a player at eight points of the stride. */
const anyStride = (speed: number, check: (r: Run) => void) => { for (let k = 0; k < 8; k++) check(advance(running(speed), k * 0.05)); };

test('an upper-body move leaves the running legs alone', () => {
  const a = running(7), b = running(7);
  a.animator.play(0, 'celebrate1');
  expect(largestGap(a, b, LEG_BONES, 0.5)).toBeLessThan(0.02);
  expect(footSlip(a, 0.8)).toBeLessThan(0.02);
});
test('an upper-body move does raise the arms, then hands them back to the run', () => {
  const r = running(5);
  r.animator.play(0, 'celebrate1'); advance(r, 0.5);
  expect(joint(r, 'handL')[1]).toBeGreaterThan(joint(r, 'head')[1]);
  expect(r.animator.current(0)).toBe('celebrate1');
  advance(r, 2);
  expect(r.animator.current(0)).toBe(null);
  expect(joint(r, 'handL')[1]).toBeLessThan(joint(r, 'neck1')[1]);
});

const four = ['getUpFront', 'stop', 'start', 'celebrate1'] as const;
test.each(four.flatMap(a => four.map(b => [a, b] as const)))('%s cut short by %s does not jump', (first, second) => {
  anyStride(5, r => {
    r.animator.play(0, first); advance(r, 0.23);
    r.animator.play(0, second);
    expect(largestJump(r, 0.5)).toBeLessThan(JUMP_LIMIT);
  });
});
test.each(four)('stopping %s half way returns to running without a jump', id => {
  anyStride(5, r => {
    r.animator.play(0, id); advance(r, 0.4);
    r.animator.stop(0);
    expect(largestJump(r, 0.5)).toBeLessThan(JUMP_LIMIT);
    expect(r.animator.current(0)).toBe(null);
  });
});
test.each(four)('%s ends by itself without a jump', id => {
  const r = running(3);
  r.animator.play(0, id);
  expect(largestJump(r, moves.has(id) ? moves.get(id).seconds + 0.5 : 1.5)).toBeLessThan(JUMP_LIMIT);
  expect(r.animator.current(0)).toBe(null);
});

test.each([['stop', 3], ['stop', 6], ['start', 0], ['start', 2]] as const)('%s at %s m/s begins on whichever foot is nearer', (id, speed) => {
  anyStride(speed, r => { r.animator.play(0, id); expect(largestJump(r, 0.4)).toBeLessThan(JUMP_LIMIT); });
});
test('beginning on the other foot covers the same ground', () => {
  for (const id of ['stop', 'start'] as const) expect([...moves.get(id, 'mirror').travel]).toEqual([...moves.get(id).travel]);
});

test('a stalled frame lands where the move should be', () => {
  const smooth = playFor('stop', Array(45).fill(1 / 60)), stalled = playFor('stop', [0.1, 0.5, 0.15]);
  expect(poseGap(smooth, stalled)).toBeLessThan(0.02);
});
test('joining a move late equals having played it from the start', () =>
  expect(poseGap(playFor('getUpFront', Array(75).fill(1 / 60)), playFrom('getUpFront', 0.3, Array(57).fill(1 / 60)))).toBeLessThan(0.02));
test('a move plays the same at 30 and 120 frames a second', () =>
  expect(poseGap(playFor('stop', Array(21).fill(1 / 30)), playFor('stop', Array(84).fill(1 / 120)))).toBeLessThan(0.02));

test.each([['right', Math.PI / 2], ['left', -Math.PI / 2], ['backwards', Math.PI], ['ahead and right', 0.6], ['back and left', -2.4]])(
  'moving %s of the way they face, feet stay planted and knees bend forwards', (_, drift) => {
    const r = moving({ speed: 2.5, drift });
    expect(footSlip(r, 3)).toBeLessThan(0.02);
    expect(r.highestPlant).toBeLessThan(0.13);
    let least = 9;
    for (let i = 0; i < 60; i++) { r.step(1 / 60); least = Math.min(least, bendsNow(r).calfL, bendsNow(r).calfR); }
    expect(least).toBeGreaterThan(-3);
  });
test('changing direction all the way round does not jump', () => {
  const r = moving({ speed: 2.2, drift: 0 });
  expect(largestJump(r, 4, (t, a) => { a.drift = Math.atan2(Math.sin(t * 1.6), Math.cos(t * 1.6)); })).toBeLessThan(JUMP_LIMIT);
  expect(r.maxFootSlide).toBeLessThan(0.02);
});
test('a player side-stepping still faces their front', () => {
  const r = moving({ speed: 2.5, drift: Math.PI / 2 }), left = [0, 0, 0], right = [0, 0, 0];
  for (let i = 0; i < 60; i++) { r.step(1 / 60); shoulderAt(r, 'L').forEach((x, c) => { left[c] += x; }); shoulderAt(r, 'R').forEach((x, c) => { right[c] += x; }); }
  expect(Math.abs(Math.atan2(right[2] - left[2], right[0] - left[0]))).toBeLessThan(0.35);
});

test('the head turns to a target, but no further than a neck can', () => {
  const lookingAt = (deg: number, up = 1.7) => {
    const r = new Run().go(0.5), a = deg * Math.PI / 180;
    r.animator.look(0, Math.sin(a) * 10, up, -Math.cos(a) * 10, 1);
    return headAngles(r.go(1));
  };
  expect(Math.abs(lookingAt(60).yaw - 60)).toBeLessThan(6);
  expect(Math.abs(lookingAt(-60).yaw + 60)).toBeLessThan(6);
  expect(lookingAt(150).yaw).toBeLessThan(80);
  expect(lookingAt(150).yaw).toBeGreaterThan(55);
  expect(lookingAt(0, 9).pitch).toBeGreaterThan(25);
});
test('the head never snaps round, even when the target jumps behind', () => {
  const r = running(4);
  r.animator.look(0, r.a.x + 8, 1.7, r.a.z - 3, 1); advance(r, 0.6);
  r.animator.look(0, r.a.x - 8, 1.7, r.a.z - 3, 1);
  expect(largestJump(r, 0.6)).toBeLessThan(JUMP_LIMIT);
});

test.each(LEVEL_BONES.map((_, level) => level))('at level %i a hand reaches a point within arm\'s length and stops short of one that is not', level => {
  const reachingFor = (metres: number) => {
    const r = new Run({ level: level as 0 | 1 | 2 }).go(0.5), s = shoulderAt(r, 'R');
    const at = [s[0] + 0.1, s[1] - 0.1, s[2] - Math.sqrt(metres * metres - 0.02)] as const;
    r.animator.reach(0, 1, ...at, 1);
    r.step(1 / 60);
    return { gap: gap3(handAt(r, 'R'), at), elbow: bendsNow(r).foreArmR };
  };
  expect(reachingFor(0.45).gap).toBeLessThan(0.005);
  expect(reachingFor(1.4).elbow).toBeGreaterThan(5); // never locked straight
});

test('crouching lowers the hips, keeps the feet planted and brings the chest forward', () => {
  const up = moving({ speed: 2 }), down = moving({ speed: 2, crouch: 1 });
  expect(footSlip(down, 2)).toBeLessThan(0.02);
  up.go(2);
  expect(joint(down, 'pelvis')[1]).toBeLessThan(joint(up, 'pelvis')[1] - 0.1);
  const lean = (r: Run) => joint(r, 'pelvis')[2] - joint(r, 'neck1')[2];
  expect(lean(down)).toBeGreaterThan(lean(up) + 0.1);
  expect(down.lowestToe).toBeGreaterThan(0.02);
});
test('a tired player hangs their head', () => {
  const pitch = (tired: number) => { const r = moving({ speed: 3, tired }); let p = 0; for (let i = 0; i < 60; i++) { r.step(1 / 60); p += headAngles(r).pitch / 60; } return p; };
  expect(pitch(1)).toBeLessThan(pitch(0) - 5);
});
test('asking for a bone gives its place and turn in the world', () => {
  const r = running(4), out = new Float64Array(7), at = joint(r, 'handR');
  r.animator.bone(0, LEVEL_BONES[0].find(b => b === 0)!, out);
  expect(out[0]).toBeCloseTo(r.a.x, 5); expect(out[2]).toBeCloseTo(r.a.z, 5);
  expect(Math.hypot(...out.slice(3))).toBeCloseTo(1, 4);
  expect(at.every(Number.isFinite)).toBe(true);
});
test('the helper celebration is an upper-body move', () => expect(withCelebration().get('celebrate1').part).toBe('upper'));
