import { expect, test } from 'vitest';
import { PITCH } from '../../../src/config/rules';
import { createMatch } from '../../../src/sim/match';
import { choose } from '../../../src/sim/penalty';
import { meterOf } from '../../../src/sim/scoring';
import { play, playUntil } from './drive';
import { AUTO_XV, chosenBy1, crammed, holdingOn, leftAlone, offTheTee, penaltyAt, penaltyButtons, pressBoth, shotAtGoal, tapped, tappedTwice, timeIsUpAt, toTouch } from './driveXV';

test('a defender on the ball before any support wins a penalty 38% of the time, and never once support is there', () => { expect(Math.abs(holdingOn({ support: false }) - 0.38)).toBeLessThan(0.06); expect(holdingOn({ support: true })).toBe(0); });
test('three buttons, Posts only within 55 m, and none of them in the first 0.45 s', () => expect([penaltyButtons({ far: 40 }), penaltyButtons({ far: 60 }), penaltyButtons({ far: 40, after: 0.2 })]).toEqual([['penaltyTap', 'penaltyTouch', 'penaltyPosts'], ['penaltyTap', 'penaltyTouch'], []]));
test('two at once is one choice', () => { expect(pressBoth('left', 'right')).toHaveLength(1); expect(pressBoth('main', 'left')).toHaveLength(1); });
test('after 30 s the game chooses: Posts within 40 m, else Touch', () => expect([leftAlone(35), leftAlone(50)]).toEqual(['shot', 'penaltyTouch']));
test('Touch finds the line further on, and the same side throws', () => { const t = toTouch({ z: 10 }); expect(t.gain).toBeGreaterThan(20); expect(t.gain).toBeLessThan(40); expect(t.throws).toBe(0); });
test('a better punt finds it further on, and it is the nearer line', () => { expect(toTouch({ z: 20, punt: 95 }).gain).toBeGreaterThan(toTouch({ z: 20, punt: 60 }).gain + 5); expect(toTouch({ x: -20 }).x).toBe(-PITCH.halfWidth); expect(toTouch({ x: 20 }).x).toBe(PITCH.halfWidth); });
test('near the goal line it goes out at 5 m', () => expect(toTouch({ z: -40 }).z).toBeCloseTo(-45, 0));
test('Tap starts at the mark with shirt 9', () => expect(tapped()).toMatchObject({ phase: 'open', shirt: 9 }));
test('Posts is worth 3, the other side kicks off', () => expect(shotAtGoal('good')).toMatchObject({ score: [3, 0], next: 'kickOff', by: 1 }));
test('wide: 22 m drop-out', () => expect(shotAtGoal('wide')).toMatchObject({ score: [0, 0], next: 'dropOut', by: 1 }));
test('no kick within 60 s: a scrum to the others', () => { const late = shotAtGoal('late'); expect(late).toMatchObject({ next: 'scrum', by: 1 }); expect(late.seconds).toBeCloseTo(60, 0); });
test('the further out, the harder', () => expect(meterOf(0, 90, 0, 20).spread / meterOf(0, 90, 0).spread).toBeCloseTo((4.12 + 0.85) / 4.12, 5));
test.each([[-30, 0], [0, 0], [25, 1]] as const)('from x = %i of team %i the ball lies on the tee until the boot meets it there', (x, team) => { const { off, lay } = offTheTee(x, team); expect(lay).toBeLessThan(0.01); expect(off).toBeLessThan(0.05); });
test.each([['penalty', 'penalty'], ['lineout after it', 'lineout'], ['knock-on', 'halfTime']])('time is up at a %s: %s', (what, phase) => expect(timeIsUpAt(what)).toBe(phase));
test('the computer takes the points it needs near the end', () => expect([chosenBy1({ far: 30, behind: 2, left: 60 }), chosenBy1({ far: 30, behind: 5, left: 60 })]).toEqual(['posts', 'touch']));
test('and with time up and a lead it taps, to kick the ball out', () => expect(chosenBy1({ far: 30, behind: -4, left: 0 })).toBe('tap'));
test.each([[0, 0], [30, -44], [-33, 30], [0, 45], [12, -45]])('there is room for everybody at %i, %i, whatever is chosen', (x, z) => {
  for (const team of [0, 1] as const) { const m = penaltyAt(x, z, team); expect(crammed(m)).toEqual([]); for (const p of m.state.players) if (p.team !== team) { const ahead = (z - p.z) * (team ? -1 : 1), left = 50 - z * (team ? 1 : -1); expect(ahead).toBeGreaterThan(Math.min(9.9, left - 0.1)); } }
  for (const what of ['tap', 'touch', 'posts'] as const) { const m = penaltyAt(x, z); if (choose(m.state, what)) expect(crammed(m)).toEqual([]); }
});
test('matches in which the computer decides have penalties of every kind, and go on', () => {
  const seen = new Set<string>(); let conceded = 0; for (let seed = 1; seed <= 3; seed++) { const m = createMatch(AUTO_XV(seed, 10)); playUntil(m, s => { for (const e of s.events) if (e.type === 'setPiece') seen.add(e.kind); return s.phase === 'fullTime'; }, 3600); conceded += m.state.stats.conceded[0] + m.state.stats.conceded[1]; play(m, 0.1); }
  expect([...seen]).toEqual(expect.arrayContaining(['penalty', 'penaltyTouch', 'shot'])); expect(conceded).toBeGreaterThan(3);
}, 20000);
test.each([0.1, 0.3])('a second tap on Posts after %f s does not kick, one after a second does', after => expect(tappedTwice('posts', after)).toEqual({ kicks: false, later: true }));
test('a kick at goal is never closer than 20 m, in line with the mark', () => { const m = penaltyAt(6, -45); choose(m.state, 'posts'); playUntil(m, s => s.phase === 'shot', 3); expect(m.state.shot).toMatchObject({ x: 6, z: -30 }); });
