import { expect, test } from 'vitest';
import { createStands, threat } from '../../src/game/stands';
import { createMatch, STEP } from '../../src/sim/match';
import type { MatchState, SimEvent } from '../../src/sim/types';

/** A crowd that writes down what it is told. */
function told() {
  const calls: { kind: string; x: number; z: number; team: number; wait: number }[] = []; let mood = 0;
  const stands = createStands({ react: (kind, x, z, team, wait = 0) => { calls.push({ kind, x, z, team, wait }); }, setMood: v => { mood = v; } });
  return { calls, stands, get mood() { return mood; } };
}
const match = () => createMatch({ seed: 5, nation: 'RSA', minutes: 14, difficulty: 'medium', userKicks: true });
const given = (change: Partial<MatchState>): MatchState => Object.assign(match().state, change);
const open = (z: number, attacking: 0 | 1, more: Partial<MatchState> = {}): MatchState => { const s = given({ phase: 'open', attacking, ...more }); s.ball.x = 3; s.ball.z = z; return s; };
const after = (state: MatchState, events: SimEvent[], seconds = 0) => { const t = told(); t.stands.update(state, events, STEP); for (let s = 0; s < seconds; s += 0.1) t.stands.update(state, [], 0.1); return t; };

test('a try is cheered by the team that scored it, when the ball comes down', () => {
  expect(after(given({ phase: 'try' }), [{ type: 'try', player: 9, x: -20, z: 52, how: 'dive', in: 0.6 }]).calls).toEqual([{ kind: 'try', x: -20, z: 52, team: 1, wait: 0.6 }]);
});
test('a good conversion is for the kicker\'s team, a miss for the other', () => {
  for (const [good, team] of [[true, 0], [false, 1]] as const) expect(after(given({ phase: 'conversion' }), [{ type: 'conversion', player: 2, good }]).calls).toMatchObject([{ kind: 'kick', team, x: 0, z: -50 }]);
});
test('only a big hit gets the crowd going, and not twice in a row', () => {
  const hit = (speed: number): SimEvent => ({ type: 'hit', carrier: 3, tackler: 10, hit: 'hitFrontWaist', speed, high: false }), state = open(0, 0);
  expect(after(state, [hit(4)]).calls).toEqual([]); expect(after(state, [hit(8), hit(9)]).calls).toMatchObject([{ kind: 'hit', team: 1, x: state.players[3].x }]);
});
test('a 50:22 is cheered by the side that kicked it, and a ball held up by the side that kept it off the turf', () => {
  expect(after(open(-30, 1), [{ type: 'fiftyTwentyTwo', team: 1 }]).calls).toMatchObject([{ kind: 'break', team: 1, z: -30 }]);
  expect(after(open(0, 0), [{ type: 'heldUp', player: 9 }]).calls).toMatchObject([{ kind: 'kick', team: 0 }]);
});
test('an attack that gets close brings its supporters to their feet once', () => {
  const t = told(); for (let z = -10; z > -45; z -= 0.5) t.stands.update(open(z, 0), [], 0.1);
  expect(t.calls.filter(c => c.kind === 'break')).toMatchObject([{ team: 0 }]); expect(t.mood).toBeGreaterThan(0.25);
  expect(threat(open(-49, 0))).toBeGreaterThan(0.9); expect(threat(open(-49, 1))).toBe(0); expect(threat(open(49, 1))).toBeGreaterThan(0.9); expect(threat(given({ phase: 'conversion' }))).toBe(0);
});
test('a close match brings everybody to the edge of their seats at the end', () => {
  const calm = after(open(0, 0, { half: 2, clock: 300, score: [7, 5] }), [], 6), close = after(open(0, 0, { half: 2, clock: 40, score: [7, 5] }), [], 6), lost = after(open(0, 0, { half: 2, clock: 40, score: [40, 5] }), [], 6);
  expect(close.mood).toBeGreaterThan(calm.mood + 0.25); expect(lost.mood).toBeCloseTo(calm.mood, 2);
});
test('at the final whistle the winners celebrate, and nobody does after a draw', () => {
  expect(after(given({ score: [12, 17] }), [{ type: 'whistle', why: 'fullTime' }]).calls).toMatchObject([{ kind: 'late', team: 1 }]);
  expect(after(given({ score: [12, 12] }), [{ type: 'whistle', why: 'fullTime' }]).calls).toEqual([]); expect(after(given({ score: [12, 7] }), [{ type: 'whistle', why: 'halfTime' }]).calls).toEqual([]);
});
