import { statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LOOP_IDS, MOVE_IDS, type MoveId } from '../../src/anim/moves';
import { BALL } from '../../src/core/ball';
import { advance, joint } from './helpers/act';
import { ballHeight, hasBall, handsToBallIn } from './helpers/ball';
import { clips, loop } from './helpers/gait';
import { bone, expectHuman, facing, hipHeight, shape, speedAt, STANDING_HIP, travelAt } from './helpers/human';
import { elbowsOut, handsOn, headPitchDeg, highestHand, mostAir } from './helpers/mood';
import { BUILD_INDEXES } from './helpers/pair';
import { moves, Run } from './helpers/run';

const ALL_MOVES = Object.values(MOVE_IDS).flat().filter(id => !(LOOP_IDS as readonly string[]).includes(id)) as MoveId[];

test.each(['diveScore', 'touchDown'] as const)('%s presses the ball onto the turf with both hands on it', id => {
  const m = moves.get(id), at = m.marks.ground;
  expect(Math.abs(ballHeight(m, at) - BALL.width / 2)).toBeLessThan(0.03); expect(handsToBallIn(m, at)).toBeLessThan(0.03);
  // It is held all the way down, not picked up there.
  for (let t = 0; t <= at; t += 0.05) expect(hasBall(m, t, [0.05, 1.6]), `${t}`).toBe(true);
});
test('a dive over the line starts at a run, leaves the ground and ends flat', () => {
  const m = moves.get('diveScore'), at = m.marks.ground;
  expect(speedAt(m, 0.1)).toBeGreaterThan(5);
  expect(mostAir(m)).toBeGreaterThan(0.1);
  expect(hipHeight(m, at)).toBeLessThan(0.45);
  expect(facing(m, m.seconds).chestUp).toBeLessThan(-0.7); expect(hipHeight(m, m.seconds)).toBeLessThan(0.25);
  expect(m.lies).toBe(true);
  expect(speedAt(m, m.seconds)).toBeLessThan(0.5);
  expect(-travelAt(m, m.seconds)[1]).toBeGreaterThan(2);
});
test('an easy touch down is done on the feet, and the player gets up without the ball', () => {
  const m = moves.get('touchDown'), at = m.marks.ground;
  expect(speedAt(m, 0.1)).toBeGreaterThan(2.5);
  expect(m.contact[Math.round(at * 60) * 2] + m.contact[Math.round(at * 60) * 2 + 1]).toBe(2);
  expect(hipHeight(m, m.seconds)).toBeGreaterThan(0.95 * STANDING_HIP);
  expect(handsToBallIn(m, m.seconds)).toBeGreaterThan(0.03);
  expect(m.lies).toBe(false);
});
test('moods read from the outline alone', () => {
  expect(highestHand(moves.get('celebrate1'))).toBeGreaterThan(1.9);
  expect(headPitchDeg(moves.get('dejected1'), 1)).toBeGreaterThan(20);
  const punch = moves.get('celebrate2'), high = highestHand(punch);
  expect(high).toBeGreaterThan(1.6);
  for (let t = 0; t <= punch.seconds; t += 0.05) expect(bone(shape(punch, t), 'handL')[1], `${t}`).toBeLessThan(1.5); // one arm only
  const leap = moves.get('celebrate3');
  expect(highestHand(leap)).toBeGreaterThan(2.3); expect(mostAir(leap)).toBeGreaterThan(0.2);
  expect([...leap.contact.slice(-2)]).toEqual([1, 1]);
  const bent = moves.get('dejected2'), s = shape(bent, 1);
  expect(bone(s, 'head')[1]).toBeLessThan(1.35); expect(headPitchDeg(bent, 1)).toBeGreaterThan(35);
});
test('players can celebrate and sulk while they run or walk', () => {
  for (const [id, speed] of [['celebrate1', 6], ['celebrate2', 6], ['dejected1', 1.5]] as const) {
    expect(moves.get(id).part).toBe('upper');
    const r = advance(new Run({ speed }, 1), 1); r.animator.play(0, id); advance(r, moves.get(id).seconds + 0.5);
    expect(r.maxFootSlide).toBeLessThan(0.02); expect(r.maxJointStepDeg).toBeLessThan(30);
  }
  const r = advance(new Run({ speed: 6 }, 1), 1); r.animator.play(0, 'celebrate1'); advance(r, 0.7);
  for (const s of ['L', 'R']) expect(joint(r, `hand${s}`)[1]).toBeGreaterThan(joint(r, 'head')[1] + 0.1);
});
test.each(BUILD_INDEXES)('build %i has hands on the hips, or on the knees, not in or beside them', build => {
  const hips = handsOn('dejected1', () => 'pelvis', { build }, 0.8, moves.get('dejected1').seconds - 0.6), tired = handsOn(null, () => 'pelvis', { build, tired: 1 }, 0.5, 4), knees = handsOn('dejected2', s => `thigh${s}`, { build }, 0.8, moves.get('dejected2').seconds - 0.7);
  for (const h of [hips, tired, knees]) { expect(h.off, JSON.stringify([hips, tired, knees])).toBeLessThan(0.05); expect(h.deep, JSON.stringify([hips, tired, knees])).toBeGreaterThan(-0.03); }
});
test('a tired player stands with hands on hips and elbows out', () => {
  expect(clips.idles.map(c => c.name)).toEqual(['idle', 'idleReady', 'idleHands']);
  expect(elbowsOut('idleHands')).toBeGreaterThan(0.15); expect(elbowsOut('idle')).toBeLessThan(0.1);
  expect(loop('idleHands').frames).toBeGreaterThanOrEqual(240);
});
test('a kicker looks at the posts and at the ball before the kick, with the ball in both hands', () => {
  const m = moves.get('kickerRoutine'), looks = Array.from({ length: Math.floor(m.seconds / 0.1) }, (_, k) => headPitchDeg(m, k * 0.1));
  expect(Math.min(...looks)).toBeLessThan(-8); expect(Math.max(...looks)).toBeGreaterThan(20);
  expect(m.seconds).toBeGreaterThan(2); expect(m.seconds).toBeLessThan(4);
  for (let t = 0; t <= m.seconds; t += 0.1) expect(hasBall(m, t, [0.8, 1.5]), `${t}`).toBe(true);
  expect([...m.contact.slice(0, 2), ...m.contact.slice(-2)]).toEqual([1, 1, 1, 1]);
  expect(Math.hypot(...travelAt(m, m.seconds))).toBeLessThan(0.05); // the kick starts where the rules put the kicker
});
test('every move in the catalogue exists and is humanly possible', () => {
  expect(ALL_MOVES).toHaveLength(63);
  for (const id of ALL_MOVES) expectHuman(moves.get(id));
});
test('every loop exists', () => { for (const id of LOOP_IDS) expect(loop(id).frames).toBeGreaterThan(10); });
test('the file stays small', () => expect(statSync('assets/moves.bin').size).toBeLessThan(3_000_000));
