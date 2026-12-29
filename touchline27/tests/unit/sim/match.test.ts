import { expect, test } from 'vitest';
import { createMatch, digest, endPlay } from '../../../src/sim/match';
import { opponentOf, squadOf } from '../../../src/sim/squads';
import type { Nation, Phase } from '../../../src/sim/types';
import { ALL_PHASES, clockRuns, inPhase, openPlayWith, play, scripted, secondHalf, SETUP } from './drive';

test.each([1, 2, 3, 5, 14] as const)('%i minutes means two equal halves', minutes => expect(createMatch({ ...SETUP, minutes }).state.clock).toBe(minutes * 30));
test('the clock runs in play and stands still for restarts, tries and conversions', () => {
  const running: Phase[] = ['open', 'tackle', 'ruck', 'lineout', 'scrum', 'tap'];
  for (const phase of ALL_PHASES) expect(clockRuns(inPhase(phase)), phase).toBe(running.includes(phase));
});
test('at zero, play goes on until play ends', () => {
  const m = openPlayWith({ clock: 0.1 }); play(m, 3); expect(m.state).toMatchObject({ clock: 0, lastPlay: true, phase: 'open' });
  endPlay(m.state); expect(m.state.phase).toBe('halfTime');
});
test('play that ends before time is up does not end the half', () => { const m = openPlayWith({ clock: 5 }); endPlay(m.state); expect(m.state.phase).toBe('open'); });
test('the second half ends the match', () => {
  const m = secondHalf(SETUP); expect(m.state).toMatchObject({ clock: 60, lastPlay: false, phase: 'restart' });
  Object.assign(m.state, { lastPlay: true, clock: 0 }); endPlay(m.state); expect(m.state.phase).toBe('fullTime');
  play(m, 5); expect(m.state.phase).toBe('fullTime');
});
test('the side that received first kicks off the second half', () => {
  expect(secondHalf({ ...SETUP, userKicks: true }).state.restart!.team).toBe(1);
  expect(secondHalf({ ...SETUP, userKicks: false }).state.restart!.team).toBe(0);
});
test('the same seed and inputs give the same state', () => expect(digest(scripted(27, 10).state)).toBe(digest(scripted(27, 10).state)));
test('the state is one plain object: a copy of it plays on in the same way', () => {
  const a = scripted(27, 5), b = createMatch(SETUP); Object.assign(b.state, structuredClone(a.state));
  expect(digest(play(b, 5, { x: 1 }).state)).toBe(digest(play(a, 5, { x: 1 }).state));
});
test('the squads are seven a side, shirts 9 to 15, with the ratings of the plan', () => {
  for (const nation of ['RSA', 'NZL'] as const) expect(squadOf(nation).map(p => p.shirt)).toEqual([9, 10, 11, 12, 13, 14, 15]);
  expect(squadOf('RSA')[1]).toMatchObject({ name: 'VAN TONDER', pace: 82, tackle: 64, punt: 88, goal: 90 });
  const { squads, state } = createMatch({ ...SETUP, nation: 'NZL' });
  expect(squads.map(s => s[0].name)).toEqual(['HARAWIRA', 'MABUZA']);
  expect(state.players.map(p => p.team)).toEqual([...Array(7).fill(0), ...Array(7).fill(1)]);
  expect(squadOf('RSA').filter(p => p.build <= 2)).toHaveLength(3);
});
test('two sides of the computer play the same whatever the level, and opponents of the user do not', () => {
  const after = (difficulty: 'easy' | 'expert', autoplay: boolean): string => { const m = createMatch({ ...SETUP, difficulty, autoplay, userKicks: false }); play(m, 20); return JSON.stringify([m.state.players.map(p => [p.x, p.z]), m.state.score]); };
  expect(after('easy', true)).toBe(after('expert', true)); expect(after('easy', false)).not.toBe(after('expert', false));
});
test('any two countries can play each other', () => {
  const { state } = createMatch({ ...SETUP, nation: 'JPN', against: 'GEO' }), names = (sheets: null, code: Nation) => squadOf(code, 'sevens', sheets).map(p => p.name);
  expect(opponentOf({ nation: 'JPN', against: 'GEO' })).toBe('GEO'); expect(opponentOf({ nation: 'RSA' })).toBe('NZL'); expect(opponentOf({ nation: 'NZL' })).toBe('RSA');
  expect(state.players).toHaveLength(14); expect(names(null, 'JPN')).toEqual(['SCRUM-HALF', 'FLY-HALF', 'WING', 'CENTRE', 'CENTRE', 'WING', 'FULL-BACK']); expect(names(null, 'RSA')).toContain('MABUZA');
});
