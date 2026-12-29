import { expect, test } from 'vitest';
import { control } from '../../../src/config/play';
import { IDLE, STEP } from '../../../src/sim/match';
import { nextChaser } from '../../../src/sim/selection';
import type { MatchState } from '../../../src/sim/types';
import { chasing, defending, gapAfter, heldKickThroughTry, meets, passAtTackleEnd, play, selectedDuring, selectionAfterFall, selectionChanges, SITUATIONS, statsAfterOffload, takenAway, tapsOn, steeredUnderKick, twoEqualDefenders, underTheBall } from './drive';

test.each(SITUATIONS)('$name shows the right buttons', ({ make, buttons }) => expect(make().buttons()).toEqual(buttons));
test('a button held since before the conversion does not take it', () => { const m = heldKickThroughTry(); play(m, 2, { main: true }); expect(m.state.phase).toBe('conversion'); });
test('Pass tapped as the tackle completes does nothing', () => { const m = passAtTackleEnd(); expect(m.state.ball.state).toBe('held'); expect(m.state.pass).toBeNull(); });
test('a fallen or offside defender hands over control within 0.2 s', () => { for (const how of ['down', 'offside', 'missed'] as const) expect(selectionAfterFall(how), how).toMatchObject({ mode: 'free', onside: true, team: 0 }); });
test('control does not flicker between two equal defenders', () => expect(selectionChanges(twoEqualDefenders(3))).toBeLessThan(2));
test('nobody is taken off the user every other moment while they steer, wherever they push the stick', { timeout: 60_000 }, () => {
  for (const [name, x, y, most] of [['back', 0, -1, 15], ['across', 1, 0, 28], ['up', 0, 1, 28]] as const) { const t = takenAway(x, y); expect(t.aMinute, name).toBeLessThan(most); expect(t.backAndForth, name).toBeLessThan(3); expect(t.spell, name).toBeGreaterThan(0.9); }
});
test('a defender who can get there much sooner takes over', () => expect(selectedDuring('farDefender')).toBe('nearest'));
test('control goes with the ball: to the receiver as it leaves the hands, to whoever steps in, to the scrum-half in a ruck', () => {
  expect(selectedDuring('pass')).toBe('receiver'); expect(selectedDuring('interception')).toBe('interceptor'); expect(selectedDuring('ruck')).toBe('digger');
});
test('letting go of the stick tracks the carrier', () => expect(gapAfter(defending({ stick: 0 }), 2)).toBeLessThan(gapAfter(defending({ stick: 0 }), 0)));
test('letting go of the stick runs under a high kick', () => { const u = underTheBall(); expect(u.far).toBeGreaterThan(5); expect(u.holder).toBe(0); });
test('under a high kick control goes to somebody who can be there in time, even while the user steers somebody who cannot', () => expect(steeredUnderKick(40, 8)).toBe(1));
test('whoever can be under a high kick in time stays the user\'s, although a team-mate is nearer', () => expect(steeredUnderKick(10, 3)).toBe(0));
test('a kick that nobody can reach in time takes nobody off the user', () => expect(steeredUnderKick(60, 45)).toBe(0));
test('an offload is also a pass in the numbers', () => expect(statsAfterOffload()).toMatchObject({ passes: [1, 0], offloads: [1, 0] }));
test.each([[0, 10, 0, -8], [0, 10, 0, 6], [5, 5, -8, 0], [3, 12, 4, -6], [-8, 2, 5, 5], [0, 4, 0, 0]])('the moment at which two runners meet is right: from %d, %d at %d, %d', (x, z, vx, vz) => { const { far, reaches } = meets(x, z, vx, vz); expect(far).toBeCloseTo(reaches, 1); });
test('somebody faster who runs away is not reached', () => expect(meets(0, 10, 0, 11).time).toBe(6));
test('tapping on when a ruck is over neither kicks the ball away nor dives at nobody', { timeout: 30_000 }, () => { for (const what of ['steal', 'secure'] as const) { const t = tapsOn(what); expect(t.won).toBeGreaterThan(10); expect(t, what).toMatchObject({ kicks: 0, dives: 0 }); } });

const LINE: [number, number][] = [[0, 30], [2, 6], [-9, 9], [16, 12]];
test('Switch gives the closest to the ball carrier, whoever could be there soonest', () => { expect(chasing(LINE).had).toEqual([1]); expect(chasing(LINE, { selected: 3 }).had).toEqual([1]); });
test('hammered, it stays with the closest', () => expect(chasing(LINE, { presses: 6, apart: 0.12 }).had).toEqual([1, 1, 1, 1, 1, 1]));
test('a calm press gives the next closest, and one more the closest again', () => expect(chasing(LINE, { presses: 4, apart: control.again + 0.1 }).had).toEqual([1, 2, 1, 2]));
test('it passes over whoever is down, dived past or offside', () => {
  const { m } = chasing(LINE), { state } = m;
  for (const gone of [{ mode: 'down', busy: 9 }, { onside: false }, { mode: 'busy', act: 'tackle', busy: 9 }] as const) { const p = state.players[1], was = { ...p }; Object.assign(p, gone); state.selected = 0; expect(nextChaser(state), JSON.stringify(gone)).toBe(2); Object.assign(p, was); }
});
test('whoever was picked stays the user\'s for a while, although somebody else would be there much sooner', () => {
  const kept = (foes: [number, number][], seconds: number, change: (s: MatchState) => void = () => {}): number => { const { m } = chasing(foes, { apart: STEP }), { state } = m; expect(state.selected).toBe(1); Object.assign(state.players[1], { x: 0, z: 45 }); change(state); play(m, seconds, {}); return state.selected; };
  const near: [number, number][] = [[0, 30], [2, 6], [-3, 7]];
  expect(kept(near, 0.3)).toBe(1); expect(kept(near, 0.3, s => { s.players[1].onside = false; })).toBe(2); expect(kept(near, 0.3, s => { s.kept = 0; })).toBe(2);
});
test('and not once the ball is won', () => { const { m } = chasing(LINE, { apart: STEP }), { state } = m; Object.assign(state.ball, { holder: 2, last: 2 }); state.attacking = 0; m.step(IDLE); expect(state).toMatchObject({ selected: 2, kept: 0 }); });
