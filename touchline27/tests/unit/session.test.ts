import { expect, test } from 'vitest';
import { STEP } from '../../src/sim/match';
import { blank, digest, digestAt, pictures, run, SCRIPT, session, steps, stepsAfter, told, unevenness } from './helpers/session';

test.each([30, 60, 90, 120])('at %i Hz ten seconds are 600 steps', hz => expect(Math.abs(stepsAfter(10, hz) - 600)).toBeLessThanOrEqual(1));
test('the same inputs give the same match at any frame rate', () => expect(digestAt(120, SCRIPT)).toBe(digestAt(24, SCRIPT)));
test('movement is even at 120 Hz', () => expect(unevenness(pictures(120))).toBeLessThan(0.05));
test('at most six steps a picture: a slow phone slows the game', () => { const s = session(); s.frame(0.9); expect(steps(s)).toBe(6); s.frame(1 / 60); expect(steps(s)).toBe(7); });
test('no step runs while paused, and none is made up for afterwards', () => { const s = session(); s.pause(); s.frame(5); s.resume(); s.frame(1 / 60); expect(steps(s)).toBe(1); });
test('a pause calls off a kick that is being held', () => { const s = session(); s.match.state.power = 0.45; s.pause(); expect(s.match.state.power).toBe(0); });
test('while paused the picture stands still', () => { const p = blank(), s = session(SCRIPT, p); run(s, 1); s.pause(); s.frame(1); expect(p.shown.at(-1)).toMatchObject({ dt: 0, events: [], x: p.shown.at(-2)!.x }); });
test('a new picture carries on with the same match', () => { const old = blank(), s = session(SCRIPT, old); run(s, 3); const d = digest(s.match.state); s.replacePicture(blank()); expect(digest(s.match.state)).toBe(d); expect(old.gone).toBe(true); run(s, 1); expect(steps(s)).toBe(240); });
test('every event reaches the picture once, however slow it is', () => { for (const hz of [120, 60, 24]) { const t = told(hz); expect(t.match.length).toBeGreaterThan(8); expect(t.picture).toEqual(t.match); } });
test('pictures tell how much of the match has gone by, not how long the phone took', () => { for (const hz of [120, 60, 24, 4]) { const all = pictures(hz, 5); for (let i = 1; i < all.length; i++) expect(all[i].dt).toBeCloseTo(all[i].at - all[i - 1].at, 6); } });
test('nobody slides over the pitch when all are put in their places', () => {
  const all = pictures(120, 60, { autoplay: true }), at = all.findIndex((f, i) => i > 200 && f.events.includes('setPiece')); expect(at).toBeGreaterThan(0);
  // From one picture to the next everybody is there, and nobody is seen half way.
  for (let i = 0; i < 14; i++) expect(Math.abs(all[at + 1].x[i] - all[at].x[i])).toBeLessThan(12 * STEP);
});
