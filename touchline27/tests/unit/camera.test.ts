import { describe, expect, test, vi } from 'vitest';
import { POSTS_FADE } from '../../src/world/stadium';
import { averageVisible, cameraOver, conversionCamera, fromPosts, fullMatch, highBalls, inPicture, shareInside, shareWithYou, strays, cameraAt } from './helpers/camera';

vi.setConfig({ testTimeout: 60_000 });

describe('the match camera', () => {
  const first = cameraOver(fullMatch(1)), kicks = cameraOver(highBalls());
  test('always looks up the pitch', () => { for (const f of first) if (f.mode !== 'try') expect(f.target.z).toBeLessThan(f.eye.z); });
  test('the carrier stays in the middle of the picture', () => expect(shareInside(first, 'carrier', 0.7)).toBeGreaterThan(0.97));
  // Behind the dead-ball line it is out of play, and the seats are in the camera's way.
  test('a high ball never leaves the picture', () => expect(shareInside(kicks, 'ball', 0.95)).toBeGreaterThan(0.999));
  test('the user sees their own player while a kick is in the air', () => expect(shareWithYou(kicks, 'kick')).toBeGreaterThan(0.97));
  test('and in play, but for the moment after control changes', () => expect(shareWithYou(kicks, 'play')).toBeGreaterThan(0.99));
  test('and while the other side gets ready to kick off', () => expect(shareWithYou(kicks, 'theirRestart')).toBeGreaterThan(0.97));
  test('it waits where it is after a conversion', () => { const { most, times } = strays(kicks, 'converted'); expect(times).toBeGreaterThan(5); expect(most).toBeLessThan(1); });
  test('it cuts to the wide picture at the end of a half and stays there', () => { const { most, times } = strays(kicks, 'end'); expect(times).toBe(12); expect(most).toBeLessThan(3); });
  test('eight of the fourteen players are in view in open play, on average', () => expect(averageVisible(first)).toBeGreaterThan(8));
  test.each([[-30, 0], [0, 0], [30, 0], [-30, 1], [0, 1], [30, 1]] as const)('a conversion from x = %i of team %i shows ball and both posts', (x, team) => expect(inPicture(conversionCamera(x, team), ['ball', 'postL', 'postR'])).toBe(true));
  test.each([-30, 0, 30])('from behind the posts, for a kick by the others from x = %i, it is far enough away for them to be whole', x => expect(fromPosts(conversionCamera(x, 1))).toBeGreaterThan(POSTS_FADE[1]));
  test('never jerks, dips under 0.8 m or enters a stand', () => {
    for (const c of [first, cameraOver(fullMatch(2))]) { expect(c.fastest).toBeLessThan(18); expect(c.sharpest).toBeLessThan(60); expect(c.lowest).toBeGreaterThan(0.8); expect(c.insideStand).toBe(0); } // m/s, m/s²
  });
  test('comes down low for a try', () => { const tries = first.filter(f => f.mode === 'try'); expect(tries.length).toBeGreaterThan(0); expect(Math.min(...tries.map(f => f.eye.y))).toBeLessThan(1.5); });
});

test('it looks up the pitch from every place in it, the corners of the own in-goal too', () => {
  for (const x of [-36, -30, -15, 0, 15, 30, 36]) for (const z of [-56, -20, 30, 45, 52, 56]) { const c = cameraAt(x, z); expect(Math.abs(c.yaw), `${x} ${z}`).toBeLessThan(55); expect(c.inPicture, `${x} ${z}`).toBe(true); }
});
test('at the end of a half it shows the pitch, wherever the ball has gone', () => { for (const [x, z] of [[-34, 60], [34, -60], [30, 66], [0, 0]]) expect(Math.abs(cameraAt(x, z, 'fullTime').yaw)).toBeLessThan(35); });
