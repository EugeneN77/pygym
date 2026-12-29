import { expect, test } from 'vitest';
import { PITCH } from '../../../src/config/rules';
import { stoppage } from '../../../src/sim/restarts';
import { play, playUntil } from './drive';
import { badRestart, crammed, dropped, kickedOut, knockOn, openIn, overTheLine, pieceAt } from './driveXV';

test.each([
  ['from the own half, bounced, won there', {}, 0], ['straight out', { bounces: 0 }, 1], ['from the other half', { z: -5 }, 1], ['not as far as their 22', { outZ: -20 }, 1], ['brought back into the own half', { won: false }, 1], ['a restart', { restart: true }, 1], ['Sevens', { format: 'sevens' as const }, 1],
])('50:22, %s: the throw goes to side %#', (_, kick, team) => expect(kickedOut(kick).team).toBe(team));
test('and the throw is where it went out', () => expect(kickedOut({ outZ: -40 }).z).toBeCloseTo(-40, 0));
test('a kick-off that does not go 10 m gives a scrum on halfway to the others, in Sevens a free kick', () => { expect(badRestart('kickOff')).toEqual({ kind: 'scrum', team: 1, x: 0, z: 0 }); expect(badRestart('kickOff', 'sevens').kind).toBe('freeKick'); });
test('a drop-out that goes wrong gives a scrum on that line, 5 m out at the goal line', () => expect([badRestart('dropOut').z, badRestart('goalDropOut').z]).toEqual([PITCH.twentyTwo, 45]));
test('a drop-out from the goal line has to go 5 m, and has room for everybody', () => { const m = pieceAt('goalDropOut', 0, 50); expect(crammed(m)).toEqual([]); for (const p of m.state.players) if (p.team === 0) expect(p.z).toBeGreaterThan(49.9); else expect(p.z).toBeLessThan(40.1); });
test('the defence grounds an attacking kick, or somebody is held up: drop-out from the goal line. In Sevens from the 22', () => {
  for (const why of ['groundedInGoal', 'heldUp'] as const) { const { state } = openIn('fifteens'); Object.assign(state.ball, { holder: -1, x: 3, z: 52, last: 20 }); stoppage(state, why); expect(state.next).toMatchObject({ kind: 'goalDropOut', team: 0, x: 0, z: 50 }); }
  const { state } = openIn('sevens'); Object.assign(state.ball, { holder: -1, x: 3, z: 52, last: 10 }); stoppage(state, 'groundedInGoal'); expect(state.next).toMatchObject({ kind: 'dropOut', team: 0, z: PITCH.twentyTwo });
});
test('one in four who are wrapped up on their feet over the line are held up', () => expect(Math.abs(overTheLine('held') - 0.25)).toBeLessThan(0.07));
test('nobody who is free or on the way to ground is, and nobody in Sevens', () => expect([overTheLine('free'), overTheLine('down'), overTheLine('held', 'sevens')]).toEqual([0, 0, 0]));
test.each([[1.0, 0.06], [2.5, 0.06], [3.5, 0]])('with an opponent %f m away %f of all passes are dropped', (far, share) => expect(Math.abs(dropped(far) - share)).toBeLessThan(0.03));
test('in Sevens nobody drops a pass', () => expect(dropped(1, 'sevens')).toBe(0));
test('a dropped ball falls forwards, and 0.7 s later there is a scrum to the others where it was dropped', () => { const k = knockOn(4, 8); expect(k).toMatchObject({ forwards: true, kind: 'scrum', team: 1 }); expect(k.seconds).toBeCloseTo(0.7, 1); expect(k.x).toBeCloseTo(4, 0); expect(k.z).toBeCloseTo(8, 0); });
test('dropped in the in-goal that they attack: goal line drop-out; near their own line a scrum 5 m out', () => { expect(knockOn(0, -51)).toMatchObject({ kind: 'goalDropOut', team: 1 }); expect(knockOn(0, 48)).toMatchObject({ kind: 'scrum', team: 1, z: 45 }); });
test('nobody picks a dropped ball up before the whistle, and the match goes on', () => { const m = openIn('fifteens'), { state } = m; Object.assign(state.ball, { holder: -1, state: 'loose', x: state.players[3].x, z: state.players[3].z, y: 0.2, last: 3 }); state.dropped = { player: 3, left: 0.7, x: 0, z: 0 }; play(m, 0.6); expect(state.ball.holder).toBe(-1); playUntil(m, s => s.phase === 'scrum' && !s.next, 3); expect(state.dropped).toBeNull(); });
test('dropped just short of the line that they attack, and over it before the whistle: still a scrum, 5 m out', () => expect(knockOn(0, -49.9)).toMatchObject({ kind: 'scrum', team: 1, z: -45 }));
