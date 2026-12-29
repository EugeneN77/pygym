import { expect, test } from 'vitest';
import { checkInvariants } from '../../../src/dev/season';
import { createMatch } from '../../../src/sim/match';
import { squadOf } from '../../../src/sim/squads';
import { afterTry, AUTO_XV, conversionFrom, conversionRunsOut, crammed, firstRuckWon, pieceAt, UP_TO_15, xv } from './driveXV';

test('fifteen a side, shirts 1 to 15 in order, everybody on the pitch and nobody on top of anybody', () => {
  const m = xv(); expect(m.state.players.map(p => p.shirt)).toEqual([...UP_TO_15, ...UP_TO_15]); expect(m.state.players.map(p => p.id)).toEqual(m.state.players.map((_, i) => i)); expect(crammed(m)).toEqual([]);
});
test('without a format it is Sevens', () => expect(xv({ format: undefined }).state.players).toHaveLength(14));
test('the kicker is behind halfway with their side, the others 10 m back', () => {
  const { players, ball } = xv().state; expect(players[ball.holder]).toMatchObject({ team: 0, shirt: 10 }); for (const p of players) if (p.team === 0) expect(p.z).toBeGreaterThan(0.5); else expect(p.z).toBeLessThan(-10);
});
test.each([['dropOut', 0, 28], ['freeKick', 0, 0]] as const)('a %s has room for everybody', (kind, x, z) => expect(crammed(pieceAt(kind, x, z))).toEqual([]));
test.each([-33, -20, 0, 9, 33])('a conversion from x = %i has room for everybody', x => { for (const team of [0, 1] as const) expect(crammed(conversionFrom(x, team))).toEqual([]); });
test('forwards are slower and tackle better than wings', () => { const [prop, ...rest] = squadOf('RSA', 'fifteens'), wing = rest[9]; expect(wing.shirt).toBe(11); expect(prop.pace).toBeLessThan(wing.pace - 15); expect(prop.tackle).toBeGreaterThan(wing.tackle); });
test('shirt 9 is the same person in both formats', () => expect(squadOf('NZL', 'fifteens')[8].name).toBe(squadOf('NZL', 'sevens')[0].name));
test('the side that conceded kicks off in Fifteens, the scorers in Sevens', () => expect([afterTry('fifteens'), afterTry('sevens')]).toEqual([1, 0]));
test('a ruck is decided no sooner than 2.55 s', () => { expect(firstRuckWon('fifteens')).toBeGreaterThanOrEqual(2.55 - 1e-6); expect(firstRuckWon('sevens')).toBeLessThan(2.55); });
test('a conversion may take 60 s', () => { expect(conversionRunsOut('fifteens')).toBeCloseTo(60, 1); expect(conversionRunsOut('sevens')).toBeCloseTo(30, 1); });
test.each([1, 2, 3])('match %i of two minutes comes to an end', seed => expect(() => checkInvariants(createMatch(AUTO_XV(seed)))).not.toThrow());
