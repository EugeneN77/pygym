import { describe, expect, test, vi } from 'vitest';
import { HOLDS } from '../../src/core/holds';
import { averageVisible, cameraOver, fullMatch, inPicture, seen, shareInside, shareWithYou, type Film, type Frame } from './helpers/camera';
import { conversionFrom, penaltyAt, pieceAt } from './sim/driveXV';
import { IDLE, STEP } from '../../src/sim/match';
import { choose } from '../../src/sim/penalty';
import type { Match } from '../../src/sim/types';

vi.setConfig({ testTimeout: 60_000 });

/** Pictures of the next seconds of a match that has been set up. */
const filmed = (m: Match, seconds: number): Film => cameraOver(function* () { for (let t = 0; t < seconds; t += STEP) { yield m; m.step(IDLE); } }());
const shows = (f: Frame, x: number, y: number, z: number): boolean => { const at = seen(f, [x, y, z]); return Math.abs(at[0]) < 0.95 && Math.abs(at[1]) < 0.95; };

describe('a whole match of Fifteens', () => {
  const film = cameraOver(fullMatch(1, { format: 'fifteens' }));
  test('the carrier stays in the middle of the picture', () => expect(shareInside(film, 'carrier', 0.75)).toBeGreaterThan(0.97));
  test('a high ball never leaves the picture', () => expect(shareInside(film, 'ball', 0.95)).toBeGreaterThan(0.999));
  test('the user sees their own player in play', () => expect(shareWithYou(film, 'play')).toBeGreaterThan(0.98));
  test('fifteen of the thirty players are in view in open play, on average', () => expect(averageVisible(film)).toBeGreaterThan(15));
  test('never jerks, dips under 0.8 m or enters a stand', () => { expect(film.fastest).toBeLessThan(18); expect(film.sharpest).toBeLessThan(60); expect(film.lowest).toBeGreaterThan(0.8); expect(film.insideStand).toBe(0); }); // m/s, m/s²
});

test.each([[0, 0, 0], [-28, 40, 0], [28, -40, 1], [30, 44, 1], [-30, -44, 0]] as const)('at a scrum at %i, %i of team %i all sixteen are in the picture for as long as it lasts', (x, z, team) => {
  const m = pieceAt('scrum', x, z, team), who = [...m.state.setPiece!.who]; m.state.players.forEach(p => { p.thinks = 1e9; });
  for (const f of filmed(m, 3)) { expect(f.mode).toBe('scrum'); for (const i of who) { const [px, , pz] = f.players[i]; expect(shows(f, px, 0.1, pz) && shows(f, px, 1.4, pz), `player ${i} at ${f.at.toFixed(2)} s`).toBe(true); } expect(shows(f, ...f.ball)).toBe(true); }
});
test.each([[-34, 0, 0], [34, 0, 0], [-34, 45, 1], [34, -45, 1]] as const)('at a lineout at %i, %i of team %i both pods, the thrower and the ball are', (x, z, team) => {
  const m = pieceAt('lineout', x, z, team), { who, places } = m.state.setPiece!, pods = [0, 1, 2, 3, 9, 10, 11].map(n => who[n]); m.state.players.forEach(p => { p.thinks = 1e9; }); expect(HOLDS[places][2].role).toBe('jumper');
  for (const f of filmed(m, 2.8)) { expect(f.mode).toBe('line'); for (const i of pods) { const [px, , pz] = f.players[i]; expect(shows(f, px, 0.1, pz) && shows(f, px, 3.2, pz), `player ${i} at ${f.at.toFixed(2)} s`).toBe(true); } expect(shows(f, ...f.ball), `ball at ${f.at.toFixed(2)} s`).toBe(true); }
});
test('it goes from a set piece to open play without a cut', () => {
  for (const kind of ['scrum', 'lineout'] as const) { const film = filmed(pieceAt(kind, kind === 'scrum' ? 5 : -34, 0), 5); expect(new Set(film.map(f => f.mode)).size).toBeGreaterThan(1); expect(film.fastest).toBeLessThan(18); expect(film.sharpest).toBeLessThan(60); }
});

test.each([-30, 0, 30])('behind a conversion off the tee from x = %i ball and posts are in the picture', x => expect(inPicture(filmed(conversionFrom(x), 1), ['ball', 'postL', 'postR'])).toBe(true));
test.each([[0, -20], [-25, -10], [25, -28], [10, -1]] as const)('and behind a penalty from %i, %i', (x, z) => {
  const m = penaltyAt(x, z); choose(m.state, 'posts'); while (m.state.phase !== 'shot' || m.state.next) m.step(IDLE); const film = filmed(m, 1); expect(inPicture(film, ['ball', 'postL', 'postR'])).toBe(true);
  // The kicker as well, down to the boots.
  const f = film[film.length - 1], [kx, , kz] = f.players[m.state.shot!.kicker]; expect(shows(f, kx, 0.05, kz) && shows(f, kx, 1.8, kz)).toBe(true);
});
