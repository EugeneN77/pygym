import { describe, expect, test, vi } from 'vitest';
import { seldom, WORST, type Measure } from '../../src/dev/judge';
import { HOLDS } from '../../src/core/holds';
import { droppedPass, feetAt, FIFTEENS, idOf, looseHands, offTee, onTee, penaltyGoal, pieceWatched, tapOf, teeOver, toldOf, wornByScrum } from './helpers/directorXV';
import { judge } from './helpers/director';

vi.setConfig({ testTimeout: 120_000 });
const MEASURES: Measure[] = ['footSlip', 'largestJump', 'ballToHand', 'bootToBall', 'tacklerHands', 'overlap', 'ballJump', 'offPlace'];

describe.each([[1, 'medium'], [2, 'expert']] as const)('a whole one-minute match of Fifteens, seed %i, %s', (seed, difficulty) => {
  const v = judge(seed, { ...FIFTEENS, minutes: 1, difficulty });
  test.each(MEASURES)('%s is within its limits', of => { expect(v[of], v.where[of]).toBeLessThan(WORST[of]); expect(v.often[of], v.where[of]).toBeLessThanOrEqual(seldom(of, 'fifteens')); });
  test('every event had its move', () => expect(v.unhandled).toEqual([]));
});

describe('a scrum of eight', () => {
  const p = pieceWatched('scrum'), { piece, state } = p, doing = (): (string | null)[] => piece.who.map((_, n) => p.move(n));
  test('binds as soon as everybody is in place, and is bound by 1.0 s', () => { p.at(0.1); expect(doing()).toEqual(HOLDS.pack.map(s => s.move)); p.at(1.0); expect(looseHands(p, HOLDS.pack)).toBeLessThan(0.065); });
  test('drives from 1.28 s on', () => { p.at(1.25); expect(doing()).toEqual(HOLDS.pack.map(s => s.move)); p.at(1.32); expect(doing()).toEqual(HOLDS.pack.map(s => s.move.replace('Bind', 'Drive'))); });
  test('holds on for as long as it lasts', () => { for (const t of [2.0, 2.4, 2.8, 3.15]) { p.at(t); expect(looseHands(p, HOLDS.pack), `${t} s`).toBeLessThan(0.065); } expect(new Set(doing())).toEqual(new Set(['scrumDrive', 'packDrive'])); });
  test('lets go when the scrum-half has the ball', () => { p.at(9); expect(state.setPiece).toBeNull(); for (let t = 0; t < 30; t++) p.j.frame(); expect(p.j.director.holder).toBe(state.ball.holder); expect(piece.who.map(i => p.j.animator.current(i)).filter(m => /Bind|Drive/.test(m ?? ''))).toEqual([]); });
  test('keeps within the limits', () => { const { verdict: v } = p.j; for (const of of ['footSlip', 'largestJump', 'ballToHand', 'ballJump'] as const) expect(v[of], v.where[of]).toBeLessThan(WORST[of]); expect(v.unhandled).toEqual([]); });
});

describe.each([0, 1] as const)('a lineout of seven, thrown in by team %i', team => {
  const p = pieceWatched('lineout', { team }), { piece, j } = p;
  test('both pods go up at 1.28 s, two lifters to a jumper', () => {
    p.at(1.24); for (const n of [1, 2, 3, 9, 10, 11]) expect(p.move(n), `place ${n}`).toBeNull();
    p.at(1.34); for (const n of [2, 10]) expect(p.move(n), `place ${n}`).toBe('lineoutJump'); for (const n of [1, 3, 9, 11]) expect(p.move(n), `place ${n}`).toBe('lineoutLift');
    p.at(2.0); for (const n of [2, 10]) expect(feetAt(j, piece.who[n]), `place ${n}`).toBeGreaterThan(0.7); expect(looseHands(p, HOLDS[piece.places].map(s => (s.role === 'thrower' ? {} : s)))).toBeLessThan(0.065);
  });
  test('the winner has the ball in their hands at 2.08 s', () => {
    p.at(2.08); const n = piece.winner === piece.team ? 2 : 10; expect(j.director.holder).toBe(piece.who[n]); j.verdict.ballToHand = 0; p.at(2.3); expect(j.verdict.ballToHand, j.verdict.where.ballToHand).toBeLessThan(0.03);
  });
  test('everybody comes down again and plays on', () => { p.at(9); for (let t = 0; t < 60; t++) j.frame(); for (const n of [2, 10]) expect(feetAt(j, piece.who[n])).toBeLessThan(0.3); expect(piece.who.map(i => j.animator.current(i)).filter(m => /^lineout/.test(m ?? ''))).toEqual([]); });
  test('keeps within the limits', () => { const { verdict: v } = j; for (const of of ['footSlip', 'largestJump', 'ballToHand', 'ballJump'] as const) expect(v[of], v.where[of]).toBeLessThan(WORST[of]); expect(v.unhandled).toEqual([]); });
});

test('a ball that slips through the hands goes on without a jump, and whoever dropped it is not happy', () => {
  const { j, by } = droppedPass(); expect(j.verdict.ballJump, j.verdict.where.ballJump).toBeLessThan(0.12); expect(j.verdict.unhandled).toEqual([]); expect(j.log.filter(l => l.player === by).map(l => l.move).slice(-2)).toEqual(['catchChest', expect.stringMatching(/^dejected/)]);
});
describe('a kick off the tee', () => {
  test('stands on it, point up, before anybody kicks it', () => { const { up, tilt } = onTee(20); expect(up).toBeCloseTo(0.19, 2); expect(tilt).toBeLessThan(12); });
  test.each([[0, 0], [28, 0], [-15, 1]] as const)('from x = %i by team %i meets the boot and never jumps', (x, team) => { const { verdict: v, log } = offTee(x, team); expect(v.bootToBall, v.where.bootToBall).toBeLessThan(0.02); expect(v.bootToBall).toBeGreaterThan(0); expect(v.ballJump, v.where.ballJump).toBeLessThan(0.12); expect(log.map(l => l.move)).toContain('placeKick'); });
  test('a penalty goal makes one side happy and the other not', () => {
    const { j, told, kicker } = penaltyGoal(), moves = (team: 0 | 1): string => j.log.filter(l => (l.player < 15 ? 0 : 1) === team).map(l => l.move).join(' ');
    expect(told).toContainEqual({ type: 'shot', player: kicker, good: true, points: 3 }); expect(moves(0)).toMatch(/celebrate/); expect(moves(0)).not.toMatch(/dejected/); expect(j.verdict.unhandled).toEqual([]);
  });
});

test('the tee is there for a kick at goal, and gone when everybody has moved on', () => {
  const at = teeOver(); expect(at.before).toBeNull(); expect(at.during).toEqual([20, -25]); expect(at.after).toEqual(at.during); expect(at.next).toBeNull(); expect(at.sevens).toBeNull();
});
test('a scrum of eight tears up the turf under everybody in it', () => { const { least, beside } = wornByScrum(); expect(least).toBeGreaterThan(0.05); expect(beside).toBe(0); });

test('what the rules of the full game tell shows in the players', () => {
  const five = idOf(1, 5);
  expect(toldOf({ type: 'penalty', team: 0, why: 'holdingOn', player: five }).of(five)).toEqual([expect.stringMatching(/^dejected/)]);
  const gain = toldOf({ type: 'fiftyTwentyTwo', team: 0 }); expect(gain.moves(0).length).toBeGreaterThan(8); expect(gain.moves(0).every(m => /^celebrate/.test(m))).toBe(true); expect(gain.moves(1).every(m => /^dejected/.test(m))).toBe(true);
  const held = toldOf({ type: 'heldUp', player: five }); expect(held.moves(0).every(m => /^celebrate/.test(m))).toBe(true); expect(held.moves(0).length).toBeGreaterThan(8);
  expect(toldOf({ type: 'contest', team: 0, well: true }).moves(0)).toEqual([]);
});
test.each(['freeKick', 'penaltyTap'] as const)('shirt 9 taps the ball at a %s', kind => expect(tapOf(kind)).toContain('tapAndGo'));
