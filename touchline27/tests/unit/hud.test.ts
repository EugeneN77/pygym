import { expect, test } from 'vitest';
import { squadOf } from '../../src/sim/squads';
import { clockText, plateOf, promptFor, statusLine } from '../../src/ui/hud';
import { guideOf } from '../../src/render/markers';
import { createMatch } from '../../src/sim/match';
import { callIn } from './helpers/hudTmo';
import { SETUP } from './sim/drive';
import { callsOf, guided, pageWrites, situation, stateWith, still, moving } from './helpers/hud';

test.each([
  [{ half: 2, phase: 'open', phaseCount: 3, attacking: 0, ball: { z: -32 } }, '2nd half · Phase 3 · 18 m'], [{ half: 1, phase: 'open', phaseCount: 1, attacking: 1, ball: { z: 10 } }, '1st half · Phase 1 · 40 m'],
  [{ half: 1, phase: 'lineout' }, '1st half · Lineout'], [{ half: 2, phase: 'open', lastPlay: true }, 'Last play'], [{ phase: 'halfTime' }, 'Half-time']])('status %#', (state, text) => expect(statusLine(stateWith(state))).toBe(text));
test('a ball over the line is not a negative distance away', () => expect(statusLine(stateWith({ phase: 'open', attacking: 0, ball: { z: -53 } }))).toBe('1st half · Phase 1 · 0 m'));
test.each([['kickOff', 'Aim, then tap Kick off. Pull back for a short one'], ['kickInAir', 'Get under it, then tap Catch'], ['held', 'Offload before you go down'], ['ruckOurs', 'Tap Secure'], ['ruckTheirs', 'Tap Steal'], ['conversion', 'Tap Convert in the green']])('prompt for %s', (s, text) => expect(promptFor(situation(s))).toBe(text));
test('nobody is told to get under a kick that they cannot reach', () => {
  const state = situation('kickInAir'), p = state.players[state.selected]; Object.assign(p, { x: state.landing!.x, z: state.landing!.z + 60 }); expect(promptFor(state)).toBe('Chase the ball');
  Object.assign(p, { z: state.landing!.z + 2 }); expect(promptFor(state)).toBe('Get under it, then tap Catch'); state.landing = null; expect(promptFor(state)).toBe('Chase the ball');
});
test('no advice when there is nothing to tap', () => { expect(promptFor(situation('ruckDone'))).toBe(''); expect(promptFor(situation('theirConversion'))).toBe(''); });
test('nothing is written to the page when nothing changed', () => expect(pageWrites(60, still())).toBe(0));
test('and little when only the clock and one player move', () => expect(pageWrites(60, moving())).toBeWithin(20, 150));

test.each([[84, '1:24'], [83.2, '1:24'], [60, '1:00'], [0.4, '0:01'], [0, '0:00'], [-1, '0:00'], [420, '7:00']])('%d s is %s', (s, text) => expect(clockText(s)).toBe(text));
test('the plate names the player under the thumb', () => expect(plateOf(squadOf('RSA')[2])).toBe('11 KHOZA'));
test('a try and what comes of it are called out, once', () => {
  const calls = callsOf(5); expect(calls.filter(c => c.startsWith('Try'))).toHaveLength(calls.filter(c => c.startsWith('Conversion')).length); for (const c of calls.filter(c => c.startsWith('Try'))) expect(c).toMatch(/^Try\|(9|1[0-5]) [A-Z ]+$/);
  expect(new Set([...calls, ...callsOf(6)].map(c => c.split('|')[0])).size).toBeGreaterThan(4);
});

test('reserves who come on are called out, one by name and more by how many', () => {
  const calls = (...changes: [number, number][]): string[] => { const m = createMatch(SETUP); for (const [player, shirt] of changes) m.swap(player, shirt); return callIn(m, 4).filter(c => /reserve/i.test(c)); };
  expect(calls([1, 22])).toEqual(['Reserve on|22 NAICKER for 10 VAN TONDER']); expect(calls([1, 22], [0, 21], [6, 23])).toEqual(['3 reserves on|']);
});
test('the plate has the number on their back, wherever they play', () => { const m = createMatch({ ...SETUP, lineup: [9, 15, 11, 12, 13, 14, 22] }); expect(m.squads[0].map(plateOf)).toEqual(expect.arrayContaining(['15 MOODLEY', '22 NAICKER'])); });
test('the guide of a kick ends where the ball comes down', () => {
  for (const [x, power] of [[0, 0.3], [-0.8, 0.7], [0.5, 1]] as const) { const { shown, landed } = guided(x, power); expect(Math.hypot(shown.x - landed.x, shown.z - landed.z)).toBeLessThan(2.5); }
});
test('there is no guide without a kick', () => { expect(guideOf(situation('ruckOurs'))).toBeNull(); expect(guideOf(situation('kickOff'))).not.toBeNull(); expect(guideOf(situation('conversion'))).toBeNull(); });
