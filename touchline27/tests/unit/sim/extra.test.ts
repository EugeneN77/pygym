import { expect, test } from 'vitest';
import type { Format } from '../../../src/config/laws';
import { rules } from '../../../src/config/rules';
import { lengthOf } from '../../../src/config/tmo';
import { bot } from '../../../src/dev/bot';
import { playSeason } from '../../../src/dev/season';
import { ends, endPlay, extraMinutes, sudden } from '../../../src/sim/flow';
import { createMatch, digest } from '../../../src/sim/match';
import { scoreTry, settle } from '../../../src/sim/scoring';
import type { Match, MatchState } from '../../../src/sim/types';
import { statusLine } from '../../../src/ui/hud';
import { openPlayWith, play, SETUP } from './drive';

const level = (format: Format, values: Partial<MatchState> = {}, setup = {}): Match => openPlayWith({ half: 2, clock: 0, lastPlay: true, score: [7, 7], ...values }, { ...SETUP, format, minutes: 1, decides: true, ...setup });
/** Ends a period at once and goes on to the next one. */
function next(m: Match): Match { Object.assign(m.state, { clock: 0, lastPlay: true, penalty: null }); m.state.events.length = 0; endPlay(m.state); if (m.state.phase === 'halfTime') play(m, rules.halfTimePause + 0.1); return m; }

test('a draw is a draw unless the match has to have a winner', () => {
  const m = level('sevens', {}, { decides: undefined }); endPlay(m.state); expect(m.state.phase).toBe('fullTime');
  const won = level('sevens', { score: [12, 7] }); endPlay(won.state); expect(won.state.phase).toBe('fullTime');
});
test.each(['sevens', 'fifteens'] as const)('%s goes on after a draw, and they take turns at kicking off', format => {
  for (const userKicks of [true, false]) {
    const m = level(format, {}, { userKicks }); m.state.events.length = 0; endPlay(m.state); expect(m.state.phase).toBe('halfTime'); expect(m.state.events).toContainEqual({ type: 'whistle', why: 'extraTime' });
    play(m, rules.halfTimePause + 0.1); expect(m.state).toMatchObject({ half: 3, phase: 'restart', lastPlay: false }); expect(m.state.restart!.team).toBe(userKicks ? 0 : 1); expect(m.state.clock).toBeCloseTo(60, 0);
    expect(next(m).state.restart!.team).toBe(userKicks ? 1 : 0);
  }
});
test('extra time is as long in proportion as the match, and a minute at least', () => {
  const of = (format: Format, minutes: number): number => extraMinutes({ ...SETUP, format, minutes }); expect(of('sevens', 14)).toBe(5); expect(of('sevens', 2)).toBe(1); expect(of('fifteens', 80)).toBe(10); expect(of('fifteens', 40)).toBe(5); expect(of('fifteens', 10)).toBe(1.25);
});
test('in Sevens the first try of extra time ends the match, without a conversion', () => {
  const m = next(level('sevens')), { state } = m; expect(sudden(state)).toBe(true); Object.assign(state, { phase: 'open', restart: null }); scoreTry(state, state.players[3]);
  play(m, rules.tryPause + 0.2); expect(state.phase).toBe('try'); play(m, lengthOf('try')); expect(state).toMatchObject({ phase: 'fullTime', score: [12, 7] });
});
test('in Fifteens both periods are played out, and after them the first points of any kind end it', () => {
  const m = next(level('fifteens')), { state } = m; expect(sudden(state)).toBe(false); expect(ends(state)).toBe(false); state.score = [14, 7]; next(m); expect(state).toMatchObject({ half: 4, phase: 'restart' }); expect(ends(state)).toBe(true);
  const over = next(level('fifteens', { half: 4, score: [14, 7] })); expect(over.state.phase).toBe('fullTime');
  state.score = [14, 14]; next(m); expect(state.half).toBe(5); expect(sudden(state)).toBe(true);
  Object.assign(state, { phase: 'shot', restart: null, shot: { team: 1, kicker: 20, x: 0, z: 20, points: 3 } }); settle(state, state.shot!, 'wide', 'shot'); expect(state.phase).not.toBe('fullTime');
  Object.assign(state, { phase: 'shot', shot: { team: 1, kicker: 20, x: 0, z: 20, points: 3 } }); settle(state, state.shot!, 'good', 'shot'); expect(state).toMatchObject({ phase: 'fullTime', score: [14, 17] });
});
test('the display says that it is extra time', () => {
  const m = next(level('fifteens')); expect(statusLine(m.state)).toBe('Extra time · Kick-off'); m.state.half = 5; expect(statusLine(m.state)).toBe('Next score wins · Kick-off');
  const pause = level('sevens'); endPlay(pause.state); expect(statusLine(pause.state)).toBe('Extra time');
});
test('every match that has to have a winner has one, however long it takes', { timeout: 60_000 }, () => {
  let late = 0;
  for (const format of ['sevens', 'fifteens'] as const) for (let seed = 1; seed <= (format === 'sevens' ? 40 : 14); seed++) {
    const t = playSeason({ seed, format, minutes: 1, difficulty: 'expert', nation: 'RSA', userKicks: true, decides: true }, bot); expect(t.points[0], `${format} ${seed}`).not.toBe(t.points[1]); if (t.seconds > 150) late++;
  }
  expect(late).toBeGreaterThan(5);
});
test('a match that need not have a winner is the same as ever', () => {
  const of = (setup: object): string => { const m = createMatch({ ...SETUP, autoplay: true, ...setup }); play(m, 30); const { setup: _, ...rest } = m.state; return digest(rest as MatchState); }; expect(of({ decides: true })).toBe(of({}));
});
