import { describe, expect, test } from 'vitest';
import { MOVE_IDS } from '../../src/anim/moves';
import { HOLDS } from '../../src/core/holds';
import { fingertipsToBall, hasBall } from './helpers/ball';
import { bone, expectHuman, facing, hipHeight, shape, speedAt, STANDING_HIP } from './helpers/human';
import { ballBehindBody, ballOnGround, bootToHeldBall, driving, formed, hipHeightOf, palmToBall, ruckCost, shoulderOverHip, steps, worstOf, type Kind } from './helpers/hold';
import { handGap, overlap, shapes } from './helpers/pair';
import { moves } from './helpers/run';

const KINDS = ['ruck', 'scrum', 'lineout'] as const;
test.each(KINDS)('%s: bound hands rest on a real body and nobody merges', kind => {
  const s = formed(kind);
  expect(s.bound.length).toBeGreaterThan(1);
  for (const p of s.bound) expect(handGap(shapes, s.animator, p.agent, p.hand, p.on), `hand ${p.hand} of ${p.agent}`).toBeLessThan(0.05);
  for (const [a, b] of s.pairs) expect(overlap(shapes, s.animator, a, b), `${a} and ${b}`).toBeLessThan(0.04);
});
test.each(['ruck', 'scrum'] as const)('a %s is low, with shoulders no lower than hips', kind => {
  const s = formed(kind);
  for (const p of s.bound) { expect(hipHeightOf(s, p.agent)).toBeLessThan(0.8 * STANDING_HIP); expect(shoulderOverHip(s, p.agent)).toBeGreaterThan(-0.05); }
});
test('the drive is made of short steps', () => { const g = steps(driving('scrumDrive', 0.5)); expect(g.count).toBeGreaterThan(3); expect(g.longest).toBeLessThan(0.45); expect(g.slip).toBeLessThan(0.02); });
test('the tackled player lays the ball back within reach', () => expect(ballBehindBody(moves.get('presentBall'))).toBeGreaterThan(0.45));
test('the scrum-half\'s pass leaves the fingertips', () => expect(fingertipsToBall(moves.get('digPass'), moves.get('digPass').marks.release)).toBeLessThan(0.03));

/** From hands on until just before they let go, seconds. */
const LASTS: Record<Kind, [number, number]> = { ruck: [0.8, 1.6], steal: [0.6, 1.4], scrum: [1.1, 2.3], lineout: [0.5, 1.2], pack: [1.1, 2.3], lineFront: [0.5, 1.2], lineMiddle: [0.5, 1.2] };
/** Anybody may end up in a ruck. Scrums are always for the forwards, shirts 1 to 3. */
const MIXES: Partial<Record<Kind, number[][]>> = {
  ruck: [[0, 1, 2, 3, 4, 5], [5, 0, 4, 1, 3, 2], [2, 2, 2, 2, 2, 2], [4, 5, 4, 5, 4, 5]], steal: [[0, 0], [2, 4], [4, 2], [5, 1]],
  scrum: [[0, 1, 0, 0, 1, 0], [0, 1, 2, 2, 1, 0], [2, 2, 2, 2, 2, 2], [1, 0, 2, 0, 2, 1]], lineout: [[0, 1, 2, 3, 4, 5], [5, 0, 4, 1, 3, 2], [2, 2, 2, 2, 2, 2], [4, 5, 4, 5, 4, 5]],
};
describe.each(['ruck', 'steal', 'scrum', 'lineout'] as const)('%s, whoever is in it', kind => {
  test.each(MIXES[kind]!.map(m => [m]))('builds %j hold on throughout', builds => {
    // Rucks and scrums are driven, at more than one frame rate.
    for (const [speed, hz] of kind === 'lineout' || kind === 'steal' ? [[0, 60]] : [[0, 60], [0.6, 60], [0.3, 90]]) {
      const w = worstOf(kind, { builds, speed, hz }, ...LASTS[kind]);
      expect(w.gap, w.gapAt).toBeLessThan(0.05);
      expect(w.depth, w.depthAt).toBeLessThan(0.04);
    }
  });
});
test('a defender who goes for the ball on the ground has both hands on it', () => {
  const s = formed('steal'), ball = ballOnGround(s, 0);
  for (const h of [0, 1] as const) expect(palmToBall(s, 1, h, ball)).toBeLessThan(0.07);
  // They come in from the side, not from behind the ball.
  expect(HOLDS.steal[1].z).toBeLessThan(ball.at[2]);
});
test('three a side, and everybody binds onto somebody who is there', () => {
  for (const kind of KINDS) for (const s of HOLDS[kind]) for (const on of [s.on, s.also]) if (on !== undefined) expect(HOLDS[kind][on]).toBeDefined();
  expect(HOLDS.scrum).toHaveLength(6); expect(HOLDS.lineout).toHaveLength(6);
  expect(HOLDS.ruck.map(s => s.role)).toEqual(['tackled', 'clear', 'bindL', 'bindR', 'counter', 'bindL', 'bindR', 'half']);
});

test.each([...MOVE_IDS.breakdown, ...MOVE_IDS.setPieces])('%s is humanly possible', id => {
  for (const track of ['self', 'mirror', 'partner'] as const) if (moves.has(id, track)) expectHuman(moves.get(id, track), `${id} ${track}`);
});
test('the tackled player stays on the ground, on their side', () => {
  const m = moves.get('presentBall');
  for (let t = 0; t <= m.seconds; t += 0.1) { expect(hipHeight(m, t)).toBeLessThan(0.3); expect(Math.abs(facing(m, t).chestSide)).toBeGreaterThan(0.5); }
  expect(hasBall(m, m.marks.place, [0.09, 0.14])).toBe(true);
});
test('a steal goes for the ball on the ground, on both feet', () => {
  const m = moves.get('stealAttempt'), s = shape(m, m.marks.grab);
  expect(hasBall(m, m.marks.grab, [0.09, 0.2])).toBe(true);
  expect(Math.abs(bone(s, 'toeL')[0] - bone(s, 'toeR')[0])).toBeGreaterThan(0.45);
  for (let f = Math.round(m.marks.grab * 60); f < m.frames - 20; f++) expect(m.contact[f * 2] + m.contact[f * 2 + 1]).toBe(2);
});
test('the scrum-half takes the ball off the turf and sweeps it away low', () => {
  const m = moves.get('digPass'), s = shape(m, m.marks.release);
  expect(hasBall(m, m.marks.gather, [0.09, 0.2])).toBe(true);
  expect(m.marks.release - m.marks.gather).toBeLessThan(0.35);
  expect(hipHeight(m, m.marks.release)).toBeLessThan(0.8 * STANDING_HIP);
  expect(bone(s, 'handL')[0]).toBeLessThan(bone(s, 'spine4')[0] - 0.2);
});
test('a throw-in goes from both hands above the head, feet together on the ground', () => {
  const m = moves.get('lineoutThrow'), at = m.marks.release, s = shape(m, at), head = bone(s, 'head');
  expect(fingertipsToBall(m, at)).toBeLessThan(0.03);
  for (const h of ['handL', 'handR']) { expect(bone(s, h)[1]).toBeGreaterThan(head[1] + 0.1); expect(bone(s, h)[2]).toBeLessThan(head[2]); }
  for (let f = 0; f / 60 < at; f++) expect(m.contact[f * 2] + m.contact[f * 2 + 1]).toBe(2);
});
test('a lifted jumper takes the ball above three metres and comes down on both feet', () => {
  const m = moves.get('lineoutJump'), s = shape(m, m.marks.catch);
  expect(hasBall(m, m.marks.catch, [3, 3.6])).toBe(true);
  expect(Math.min(bone(s, 'toeL')[1], bone(s, 'toeR')[1])).toBeGreaterThan(0.5);
  expect([...m.contact.slice(-2)]).toEqual([1, 1]);
});
test('a quick tap touches the ball with the boot and runs', () => {
  const m = moves.get('tapAndGo'), at = m.marks.tap;
  expect(hasBall(m, at, [0.2, 0.9])).toBe(true);
  expect(bootToHeldBall(m, at)).toBeLessThan(0.03);
  expect(speedAt(m, m.seconds)).toBeGreaterThan(3.5);
});
test('a ruck of eight and six runners fit the budget', () => expect(ruckCost()).toBeLessThan(2)); // ms on the build machine
