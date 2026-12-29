import { expect, test } from 'vitest';
import { fullPieces } from '../../src/config/play';
import { tapFor } from '../../src/haptics';
import { createMatch } from '../../src/sim/match';
import type { SimEvent } from '../../src/sim/types';
import { promptFor, statusLine } from '../../src/ui/hud';
import { statRows } from '../../src/ui/fullTime';
import { keysHeld, LABELS } from '../../src/ui/input';
import { at, callFor, pointerAt, sweep, who, type Moment } from './helpers/hudXV';
import { XV } from './sim/driveXV';

test.each([['scrum', 'Scrum'], ['lineout', 'Lineout'], ['penalty', 'Penalty'], ['penaltyTap', 'Tap and go'], ['penaltyTouch', 'Kick to touch'], ['shot', 'Kick at goal'], ['conversion', 'Conversion']] as const)('status in %s', (moment, text) => expect(statusLine(at(moment).state)).toBe(`1st half · ${text}`));
test.each<[Moment, string]>([
  ['scrum', 'Tap Drive in the green'], ['lineout', 'Tap Jump in the green'], ['theirLineout', 'Tap Jump in the green'], ['tapped', ''], ['penalty', 'Tap and run, kick to touch, or go for the posts'], ['farPenalty', 'Tap and run, or kick to touch'], ['theirPenalty', ''],
  ['shot', 'Tap Shoot in the green'], ['conversion', 'Tap Convert in the green'], ['aiming', 'Tap Shoot in the green'], ['kickOut', 'Tap Kick out to end the half'],
])('advice in %s', (moment, text) => expect(promptFor(at(moment).state)).toBe(text));

test.each<[SimEvent, string | RegExp]>([
  [{ type: 'penalty', team: 0, why: 'holdingOn', player: 20 }, 'Penalty|Holding on'], [{ type: 'knockOn', player: who(12) }, /^Knock-on\|12 [A-Z ]+$/], [{ type: 'heldUp', player: who(8, 1) }, /^Held up\|8 [A-Z ]+$/], [{ type: 'fiftyTwentyTwo', team: 0 }, '50:22|RSA'],
  [{ type: 'dropGoal', player: who(10), good: true }, /^Drop goal\|10 [A-Z ]+$/], [{ type: 'dropGoal', player: who(10), good: false }, 'Drop goal missed|'], [{ type: 'shot', player: who(10), good: true, points: 3 }, /^Penalty goal\|10 [A-Z ]+$/], [{ type: 'shot', player: who(10), good: false, points: 3 }, 'Penalty missed|'],
  [{ type: 'setPiece', kind: 'penaltyTouch', team: 1, x: 0, z: 0 }, 'Kick to touch|NZL'], [{ type: 'contest', team: 0, well: true }, ''],
])('%o is called out as it should be', (e, text) => { const said = callFor(e); if (typeof text === 'string') expect(said).toBe(text); else expect(said).toMatch(text); });

test('the pointer of a set piece runs through a green band that is as wide as the moment that counts', () => {
  for (const kind of ['scrumEarly', 'lineout'] as const) {
    const all = sweep(kind); expect(all.length).toBeGreaterThan(30); for (const p of all) { expect(p.green).toBeCloseTo(fullPieces.green / fullPieces.centre, 6); expect(p.left).toBe(''); expect(p.tapped).toBe(''); }
    all.slice(1).forEach((p, i) => expect(p.x).toBeGreaterThan(all[i].x)); expect(all.at(-1)!.x).toBeGreaterThan(fullPieces.green / fullPieces.centre);
  }
  expect(sweep('scrumEarly')[0].x).toBeLessThan(-0.95);
});
test('after the tap it stays where it was, and says whether that was good', () => { const all = sweep('tapped'); expect(all.length).toBeGreaterThan(10); expect(new Set(all.map(p => p.x)).size).toBe(1); expect(all[0].x).toBeCloseTo(1.2 / 1.28 - 1, 1); expect(all[0].tapped).toBe('well'); });
test('a drop goal has the same meter as a kick at goal, with the seconds that are left', () => {
  const drop = pointerAt('aiming')!, shot = pointerAt('shot')!; expect(drop.left).toBe('4'); expect(drop.green).toBeGreaterThan(0.1); expect(drop.green).toBeLessThanOrEqual(1); expect(shot.left).toBe('60'); expect(pointerAt('penalty')).toBeNull(); expect(pointerAt('theirPenalty')).toBeNull(); expect(pointerAt('kickOut')).toBeNull();
});
test('the full time table has penalty goals and drop goals only where there are any', () => {
  const names = (format?: 'sevens' | 'fifteens') => statRows(createMatch({ ...XV, format })).map(([, name]) => name);
  expect(names('fifteens')).toEqual(['Tries', 'Conversions', 'Penalty goals', 'Drop goals', 'Passes', 'Offloads', 'Tackles', 'Kicks', 'Interceptions']); expect(names('sevens')).toEqual(names()); expect(names()).not.toContain('Drop goals'); expect(names()).toHaveLength(7);
});
test('G drops at goal like F, and every button of the full game has a name', () => {
  expect(keysHeld(['KeyG']).read).toBe(true);
  expect(['drive', 'jump', 'penaltyTap', 'penaltyTouch', 'penaltyPosts', 'dropGoal', 'shootDrop', 'shoot', 'kickOut'].map(id => LABELS[id as keyof typeof LABELS])).toEqual(['Drive', 'Jump', 'Tap', 'Touch', 'Posts', 'Drop goal', 'Shoot', 'Shoot', 'Kick out']);
});
test('the phone taps back for the own hits and kicks, and for a well timed tap', () => {
  const hit: SimEvent = { type: 'hit', carrier: 3, tackler: 18, hit: 'hitFrontWaist', speed: 5, high: false }; expect(tapFor(hit, 3)).toBe('tackle'); expect(tapFor(hit, 18)).toBe('tackle'); expect(tapFor(hit, 4)).toBeNull();
  expect(tapFor({ type: 'launch', player: 9, kick: 'punt' }, 9)).toBe('kick'); expect(tapFor({ type: 'contest', team: 0, well: true }, 5)).toBe('kick'); expect(tapFor({ type: 'contest', team: 0, well: false }, 5)).toBeNull();
});
