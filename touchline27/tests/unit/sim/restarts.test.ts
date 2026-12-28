import { expect, test } from 'vitest';
import { afterTap, defenceGrounds, dropOut, kickDead, kickOff, kickOffIntoTouch, kickOffWait, linedUp, madeDead, opening, SEEDS, setPieceRun, setPieceShare, shortKickOff, tackledInOwnInGoal, teleports } from './drive';

test('kick-offs: deep 34–44 m, short 17–22 m, everyone where the law wants them', () => {
  for (const seed of SEEDS) { expect(kickOff(seed, 'deep')).toBeWithin(34, 44); expect(kickOff(seed, 'short')).toBeWithin(17, 22); }
  expect(linedUp()).toEqual({ kickersBehindBall: true, receiversBeyond10m: true });
});
test('a match starts with everybody in place and a whistle', () => expect(opening()).toEqual({ phase: 'restart', events: ['whistle', 'setPiece'], moved: false, holder: 10 }));
test('the user\'s kick-off waits for the user, the opponents take theirs after 1.2 s', () => { expect(kickOffWait(0)).toBe(Infinity); expect(kickOffWait(1)).toBeCloseTo(1.2, 1); });
test.each([
  ['a kick-off short of 10 m', shortKickOff, 'freeKick', 1, 0], ['a kick-off straight into touch', kickOffIntoTouch, 'freeKick', 1, 0],
  ['an attacking kick grounded by the defence in-goal', defenceGrounds, 'dropOut', 1, -28], ['an attacking kick that goes dead', kickDead, 'dropOut', 1, -28]] as const)(
  '%s gives a %s', (_, make, kind, team, z) => expect(make().state.restart).toMatchObject({ kind, team, z }));
test('taking it back and making it dead gives a 5 m scrum to the attack', () => { const m = madeDead(); expect(m.state.phase).toBe('scrum'); expect(m.state.attacking).toBe(0); expect(m.state.ball.z).toBeCloseTo(-45, 1); });
test('so does being tackled there', () => { const m = tackledInOwnInGoal(); expect(m.state.phase).toBe('scrum'); expect(m.state.attacking).toBe(0); });
test('a drop-out is taken behind the 22 m line, and play is open again', () => { const d = dropOut(); expect(d.behind).toBe(true); expect(d.phases).toEqual(['restart', 'open']); });
test('a tap restarts after 0.8 s with opponents 10 m away', () => { const t = afterTap(); expect(t.after).toBeCloseTo(0.8, 1); expect(t.nearest).toBeGreaterThanOrEqual(10); expect(t.holder).toBe(9); });
test.each(['lineout', 'scrum'] as const)('a %s takes 2.4 s, three a side stand where the moves want them, then the winner\'s shirt 9 has the ball', kind => {
  for (const team of [0, 1] as const) for (const side of [-1, 1] as const) { const p = setPieceRun(kind, team, side); expect(p.seconds).toBeCloseTo(2.4, 1); expect(p.bound).toBe(6); expect(p.after).toEqual({ phase: 'open', shirt: 9, winner: true, bound: 0 }); expect(p.ballJump).toBeLessThan(0.75); expect(p.inside).toBe(true); }
});
test('the side that throws in wins 90% of lineouts, the side that feeds 95% of scrums', () => { expect(setPieceShare('lineout')).toBeCloseTo(0.9, 1.3); expect(setPieceShare('scrum')).toBeCloseTo(0.95, 1.3); });
test('people are only put somewhere else in the step that says so', () => expect(teleports()).toEqual([]));
