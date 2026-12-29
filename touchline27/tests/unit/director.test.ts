import { describe, expect, test, vi } from 'vitest';
import { SELDOM, WORST } from '../../src/dev/judge';
import { carryWith, judge, levelsFor, movesPlayed, placesOf } from './helpers/director';

vi.setConfig({ testTimeout: 60_000 });

// In match 4 a tackled player's elbow used to swing right round while they laid the ball back.
describe.each([[1, 'medium'], [2, 'expert'], [4, 'easy']] as const)('a whole one-minute match, seed %i, %s', (seed, difficulty) => {
  const v = judge(seed, { minutes: 1, difficulty });
  test.each([
    ['feet stay planted', 'footSlip'], ['no joint jumps', 'largestJump'], ['a carried ball stays in the hand', 'ballToHand'], ['boot meets ball as it is launched', 'bootToBall'],
    ['the tackler holds on', 'tacklerHands'], ['bodies don\'t merge', 'overlap'], ['the ball never jumps between hand, boot and flight', 'ballJump'], ['players are drawn where the rules say they are', 'offPlace'],
  ] as const)('%s', (_, of) => { expect(v[of], v.where[of]).toBeLessThan(WORST[of]); expect(v.often[of], v.where[of]).toBeLessThanOrEqual(SELDOM[of]); });
  test('every event had its move', () => expect(v.unhandled).toEqual([]));
});

// An elbow used to swing right round the line from shoulder to hand in one picture, and a hand to turn over with it.
test.each([[10, 'hard'], [101, 'medium'], [129, 'medium']] as const)('no arm turns over in one picture, match %i %s', (seed, difficulty) => { const v = judge(seed, { minutes: 1, difficulty }); expect(v.largestJump, v.where.largestJump).toBeLessThan(WORST.largestJump); });
test('a ball that is on its way when the whistle goes flies on', () => { const v = judge(7, { minutes: 1, difficulty: 'expert' }); expect(v.ballJump, v.where.ballJump).toBeLessThan(0.2); });

test('two hands on the ball only when someone is close', () => { expect(carryWith({ defenderAt: 12 })).toMatch(/left|right/); expect(carryWith({ defenderAt: 4 })).toBe('both'); });
test('the ball is carried in the arm away from the tackler', () => { expect(carryWith({ defenderAt: 12, side: 'L' })).toBe('right'); expect(carryWith({ defenderAt: 12, side: 'R' })).toBe('left'); });
test('three frames of stall lose no event', () => expect(movesPlayed({ stalls: true })).toEqual(movesPlayed({ stalls: false })));
test('nobody slides across the pitch when everybody is moved to a set piece', () => expect(placesOf().farthest).toBeLessThan(0.5));

test('nobody is drawn with bones that were not moved, however far from the ball they are', () => {
  expect(levelsFor(0)).toEqual({ near: 0, far: 0 }); expect(levelsFor(1)).toEqual({ near: 0, far: 1 }); expect(levelsFor(2)).toEqual({ near: 0, far: 1 });
});
