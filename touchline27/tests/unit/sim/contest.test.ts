import { expect, test } from 'vitest';
import { GREEN, pointerOf } from '../../../src/sim/contest';
import { buttonsOf } from '../../../src/sim/buttons';
import { IDLE } from '../../../src/sim/match';
import { backsOff, crammed, outOf, pieceAt, timed, wins } from './driveXV';
import { play, playUntil } from './drive';

const KINDS = ['scrum', 'lineout'] as const, CORNERS = [['scrum', -29, 45], ['scrum', 29, -45], ['scrum', 29, 45], ['scrum', 0, 0], ['lineout', -34, 45], ['lineout', 34, -45], ['lineout', 34, 20], ['lineout', -34, -45]] as const;

test.each([[0.92, false], [0.95, true], [1.28, true], [1.60, true], [1.63, false]])('a tap at %f s is well timed: %s', (at, well) => { for (const kind of KINDS) expect(timed(kind, at)).toBe(well); });
test('only the first tap counts', () => expect(timed('scrum', 0.5, 1.28)).toBe(false));
test('a tap while everybody is still getting ready is none', () => expect(timed('scrum', 0.1, 1.28)).toBe(true));
test('the pointer comes to the middle at 1.28 s, and the green band is as wide as the time that counts', () => { const { state } = pieceAt('scrum', 0, 0), piece = state.setPiece!; piece.time = 1.28; expect(pointerOf(piece)).toBeCloseTo(0, 5); piece.time = 1.28 + 0.34; expect(pointerOf(piece)).toBeCloseTo(GREEN, 5); piece.time = 0; expect(pointerOf(piece)).toBe(-1); });
test('the button is Drive or Jump, until it was tapped or the ball is won', () => {
  for (const [kind, id] of [['scrum', 'drive'], ['lineout', 'jump']] as const) {
    const m = play(pieceAt(kind, kind === 'scrum' ? 0 : 34, 0, 1), 0.5); expect(buttonsOf(m.state).main).toEqual({ id, enabled: true }); m.step({ ...IDLE, main: true }); expect(buttonsOf(m.state).main).toEqual({ id, enabled: false });
    const late = play(pieceAt(kind, kind === 'scrum' ? 0 : 34, 0, 1), 1.7); expect(buttonsOf(late.state).main).toEqual({ id, enabled: false });
  }
});
test('Sevens has no contest', () => { const { state } = play(pieceAt('scrum', 0, 0, 0, 'sevens'), 0.6); expect(state.setPiece!.contest).toBeNull(); expect(buttonsOf(state).main).toBeNull(); });
test.each([
  ['scrum', true, 1.28, 0.98], ['scrum', true, null, 0.90], ['scrum', true, 0.6, 0.78], ['scrum', false, 1.28, 0.40], ['scrum', false, null, 0.10], ['lineout', true, null, 0.85], ['lineout', false, 1.28, 0.45],
] as const)('%s, own ball %s, tap at %s: the user wins %f of them on Medium', (kind, own, tap, share) => expect(Math.abs(wins(kind, own, tap) - share)).toBeLessThan(0.05));
test('Expert takes 6 points and Easy gives 3', () => { expect(Math.abs(wins('scrum', false, 1.28, 'expert') - 0.34)).toBeLessThan(0.05); expect(Math.abs(wins('scrum', false, 1.28, 'easy') - 0.43)).toBeLessThan(0.05); });
test('nobody can tell who wins it before it is decided at 1.65 s', () => { for (const kind of KINDS) { const m = pieceAt(kind, kind === 'scrum' ? 0 : 34, 0); play(m, 1.6); expect(m.state.setPiece!.winner).toBeNull(); expect(Math.abs(m.state.ball.z)).toBeLessThan(0.02); playUntil(m, s => s.setPiece!.winner !== null, 0.1); } });
test('the ball is out at 3.2 s from a scrum and at 2.9 s from a lineout, in the hands of the shirt 9 who won it', () => { for (const [kind, at] of [['scrum', 3.2], ['lineout', 2.9]] as const) { const out = outOf(kind); expect(out.at).toBeCloseTo(at, 1); expect(out).toMatchObject({ shirt: 9, winners: true }); } });
test('the pack that wins goes forward', () => { const m = pieceAt('scrum', 0, 0), piece = m.state.setPiece!, { players } = m.state, hooker = piece.who[1], from = players[hooker].z; play(m, 2.9); expect(piece.push).toBeWithin(0.39, 1.01); expect(players[hooker].z - from).toBeCloseTo(-(piece.winner ? -1 : 1) * piece.push, 1); });
test('the backs stand 5 m behind a scrum and 10 m from a lineout', () => { expect(backsOff('scrum', 0, 0)).toBeGreaterThanOrEqual(5); expect(backsOff('lineout', -34, 0)).toBeGreaterThanOrEqual(10); });
test.each(CORNERS)('a %s at %i, %i: everybody stands on the pitch, nobody inside anybody, and the ball comes out', (kind, x, z) => { for (const team of [0, 1] as const) { const m = pieceAt(kind, x, z, team); expect(crammed(m)).toEqual([]); playUntil(m, s => s.phase === 'open' && s.ball.holder >= 0, 5); } });
