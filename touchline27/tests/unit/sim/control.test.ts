import { expect, test } from 'vitest';
import { defending, gapAfter, heldKickThroughTry, meets, passAtTackleEnd, play, selectedDuring, selectionAfterFall, selectionChanges, SITUATIONS, statsAfterOffload, takenAway, tapsOn, steeredUnderKick, twoEqualDefenders, underTheBall } from './drive';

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
