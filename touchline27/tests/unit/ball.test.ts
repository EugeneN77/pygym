import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { BALL, ballIn } from '../../src/core/ball';
import { createBall } from '../../src/render/ball';
import { advance, carrying, fromChest, gap3, joint, largestJump, palmToBall, skinInBall } from './helpers/act';
import { players } from './helpers/run';

const HOWS = ['left', 'right', 'both'] as const, LEVELS = [0, 1, 2] as const;
const worstOver = (seconds: number, r: ReturnType<typeof carrying>, get: () => number) => { let worst = 0; for (let f = 0; f < seconds * 60; f++) { r.step(1 / 60); worst = Math.max(worst, get()); } return worst; };

test.each(HOWS.flatMap(how => LEVELS.flatMap(level => [2, 9].map(speed => ({ how, level, speed })))))('ball held $how at level $level and $speed m/s stays in the hand', ({ how, level, speed }) => {
  const r = carrying({ how, level, speed });
  expect(worstOver(1.5, r, () => palmToBall(r, how))).toBeLessThan(0.03);
});
describe.each(players.builds.map((id, build) => ({ id, build })))('$id', ({ build }) => {
  test.each(HOWS)('holds the ball %s outside their own body', how => {
    for (const speed of [0, 4, 9]) { const r = carrying({ how, build, speed }); expect(worstOver(0.5, r, () => skinInBall(r))).toBeLessThan(0.012); }
  });
});
test('a carrier\'s free arm still swings and the carrying arm keeps the ball close', () => {
  const r = carrying({ how: 'right', speed: 6 }), reach = (n: string) => fromChest(r, joint(r, n))[2];
  const seen = { handL: [9, -9], handR: [9, -9] } as Record<string, number[]>;
  for (let f = 0; f < 60; f++) { r.step(1 / 60); for (const n of ['handL', 'handR']) { seen[n][0] = Math.min(seen[n][0], reach(n)); seen[n][1] = Math.max(seen[n][1], reach(n)); } }
  expect(seen.handL[1] - seen.handL[0]).toBeGreaterThan(0.2);
  expect(seen.handR[1] - seen.handR[0]).toBeLessThan(0.05);
});
test.each([['none', 'right'], ['right', 'both'], ['both', 'left'], ['left', 'right'], ['both', 'none']] as const)('changing from %s to %s is smooth, for the arms and for the ball', (a, b) => {
  const r = carrying({ how: a, speed: 5 });
  r.animator.carry(0, b);
  const ball = new Float64Array(7); let last: readonly number[] | null = null, fastest = 0;
  expect(largestJump(r, 0.6, () => {
    if (!r.animator.ball(0, ball)) { last = null; return; }
    const now = fromChest(r, [...ball]);
    if (last) fastest = Math.max(fastest, gap3(now, last)); last = now;
  })).toBeLessThan(33);
  expect(fastest).toBeLessThan(0.05);
});
test('there is no ball to place when nobody holds it', () => expect(carrying({ how: 'none' }).animator.ball(0, new Float64Array(7))).toBe(false));
test('letting go with one hand leaves the ball in the other', () => {
  const r = carrying({ how: 'both', speed: 4 });
  r.animator.setHold(0, 1, false); advance(r, 0.4);
  expect(palmToBall(r, 'left')).toBeLessThan(0.03);
  r.animator.setHold(0, 0, false); advance(r, 0.1);
  expect(r.animator.ball(0, new Float64Array(7))).toBe(false);
});

test('the ball is a size five: 29 cm by 19 cm, one draw call, with outward faces', () => {
  const ball = createBall(), box = new THREE.Box3().setFromBufferAttribute(ball.mesh.geometry.getAttribute('position') as THREE.BufferAttribute), size = box.getSize(new THREE.Vector3());
  expect(size.y).toBeCloseTo(BALL.length, 2); expect(size.x).toBeCloseTo(BALL.width, 2); expect(size.z).toBeCloseTo(BALL.width, 2);
  expect(Array.isArray(ball.mesh.material)).toBe(false);
  const { position, normal } = ball.mesh.geometry.attributes, p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 7) { p.fromBufferAttribute(position as THREE.BufferAttribute, i); n.fromBufferAttribute(normal as THREE.BufferAttribute, i); expect(p.dot(n)).toBeGreaterThan(0); }
  expect(ballIn(0, 0, 0)).toBeCloseTo(BALL.width / 2, 2); expect(ballIn(0, BALL.length / 2, 0)).toBeCloseTo(0, 2); expect(ballIn(0.2, 0, 0)).toBeLessThan(0);
  ball.dispose();
});
