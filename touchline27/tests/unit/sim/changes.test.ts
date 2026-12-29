/** Reserves come on when play stands. */
import { describe, expect, test } from 'vitest';
import { createMatch, digest, IDLE } from '../../../src/sim/match';
import { usualLineup } from '../../../src/sim/squads';
import type { Match, SimEvent } from '../../../src/sim/types';
import { bot } from '../../../src/dev/bot';
import { match, play, SETUP, untilConversion, breakaway } from './drive';

const subs = (events: readonly SimEvent[]) => events.flatMap(e => (e.type === 'substitute' ? [e] : []));
/** Plays on until they are on, and says what happened in that step. */
function comesOn(m: Match, most = 90): readonly SimEvent[] { for (let i = 0; i < most * 60; i++) { m.step({ ...IDLE, ...bot(m) }); if (subs(m.events).length) return [...m.events]; } throw new Error('Nobody came on'); }

test('in open play they wait for the next set piece, and then everything about the place is theirs', () => {
  const m = match({ carrier: [0, 0], mates: [[-9, 3]] }), { state } = m, on = m.bench.find(p => p.shirt === 22)!, off = m.squads[0][1]; state.players[1].tired = 0.8; expect(m.swap(1, 22)).toBe(true); expect(state.changes).toEqual([{ player: 1, on }]);
  play(m, 1); expect(m.squads[0][1]).toBe(off); const events = comesOn(m); expect(events.some(e => e.type === 'setPiece')).toBe(true); expect(subs(events)).toEqual([{ type: 'substitute', player: 1, on, off }]);
  const { pace, tackle, punt, goal, build } = on; expect(state.players[1]).toMatchObject({ pace, tackle, punt, goal, build, shirt: 10, tired: 0 }); expect(m.squads[0][1]).toBe(on); expect(state.changes).toEqual([]); expect(m.bench).not.toContain(on); expect(m.gone).toEqual([off]);
});
describe('while play stands they come on at once', () => {
  test.each([['before the kick-off', () => createMatch(SETUP)], ['before a conversion', () => untilConversion(breakaway())]] as const)('%s', (_, make) => { const m = make(); m.swap(2, 23); m.step(IDLE); expect(subs(m.events)).toHaveLength(1); expect(m.squads[0][2].shirt).toBe(23); });
  test('but not under a kick that is on its way', () => { const m = createMatch(SETUP); m.step(IDLE); play(m, 0.6); m.step({ ...IDLE, main: true }); m.step(IDLE); expect(m.state.kick).not.toBeNull(); m.swap(2, 23); m.step(IDLE); expect(m.squads[0][2].shirt).toBe(11); });
});
test('at half-time they come on for the kick-off, so that nobody changes in the tackle that ends the half', () => {
  const m = untilConversion(breakaway()), { state } = m; state.clock = 0; state.lastPlay = true; m.step({ ...IDLE, main: true }); m.step(IDLE); m.swap(2, 23); let whistle = -1;
  for (let i = 0; i < 900 && m.squads[0][2].shirt !== 23; i++) { m.step(IDLE); if (m.events.some(e => e.type === 'whistle' && e.why === 'halfTime')) whistle = state.time; }
  expect(whistle).toBeGreaterThan(0); expect(m.squads[0][2].shirt).toBe(23); expect(state.phase).toBe('restart'); expect(state.time - whistle).toBeGreaterThan(2.5);
});
test('whoever went off cannot come back, and whoever is on is not on the bench', () => { const m = createMatch(SETUP); m.swap(0, 21); m.step(IDLE); expect(m.swap(1, 9)).toBe(false); expect(m.swap(1, 21)).toBe(false); expect(m.swap(1, 10)).toBe(false); expect(m.state.changes).toEqual([]); expect(m.swap(0, 22)).toBe(true); m.step(IDLE); expect(m.gone.map(p => p.shirt)).toEqual([9, 21]); });
test('only for places of the user, and only people from the bench', () => { const m = match({ carrier: [0, 0] }); for (const [player, shirt] of [[7, 21], [-1, 21], [99, 21], [0, 15], [0, 99], [0, NaN], [0.5, 21]]) expect(m.swap(player, shirt), `${player} ${shirt}`).toBe(false); expect(m.state.changes).toEqual([]); });
test('a change can be taken back, and made again otherwise', () => {
  const m = match({ carrier: [0, 0] }), waiting = () => m.state.changes.map(c => [c.player, c.on.shirt]); m.swap(0, 21); m.swap(1, 22); m.keep(0); expect(waiting()).toEqual([[1, 22]]); m.swap(1, 23); expect(waiting()).toEqual([[1, 23]]);
  // Somebody can only come on once, so they leave the other place.
  m.swap(2, 23); expect(waiting()).toEqual([[2, 23]]); m.keep(5); expect(waiting()).toEqual([[2, 23]]);
});
test('several come on together', () => { const m = match({ carrier: [0, 0] }); for (const [player, shirt] of [[0, 21], [3, 7], [6, 23]]) m.swap(player, shirt); expect(subs(comesOn(m)).map(e => [e.player, e.on.shirt, e.off.shirt])).toEqual([[0, 21, 9], [3, 7, 12], [6, 23, 15]]); expect(m.bench.map(p => p.shirt)).toEqual([8, 22]); });
test('after the last whistle nobody comes on', () => { const m = createMatch(SETUP); m.state.phase = 'fullTime'; expect(m.swap(0, 21)).toBe(false); });
test('without changes a match is what it was, and with them it is the same every time', { timeout: 30_000 }, () => {
  const run = (change: boolean): string => { const m = createMatch({ ...SETUP, autoplay: true }); play(m, 20); if (change) m.swap(1, 22); play(m, 40); return digest(m.state); }; expect(run(true)).toBe(run(true)); expect(run(true)).not.toBe(run(false));
});
test('whole matches with half the bench brought on are played to the end', { timeout: 60_000 }, () => {
  for (const format of ['sevens', 'fifteens'] as const) { const m = createMatch({ ...SETUP, format, minutes: 3 }), { state } = m, n = usualLineup(format).length; let all = 0, next = 25; while (state.phase !== 'fullTime') { if (state.time > next && m.bench.length) { next += 25; m.swap(Math.floor(state.time) % n, m.bench[0].shirt); } m.step({ ...IDLE, ...bot(m) }); all += subs(m.events).length; } expect(all).toBeGreaterThan(3); }
});
