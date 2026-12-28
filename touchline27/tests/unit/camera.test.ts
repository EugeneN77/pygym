import { describe, expect, test, vi } from 'vitest';
import { averageVisible, cameraOver, conversionCamera, fullMatch, highBalls, inPicture, shareInside, cameraAt } from './helpers/camera';

vi.setConfig({ testTimeout: 60_000 });

describe('the match camera', () => {
  const first = cameraOver(fullMatch(1));
  test('always looks up the pitch', () => { for (const f of first) if (f.mode !== 'try') expect(f.target.z).toBeLessThan(f.eye.z); });
  test('the carrier stays in the middle of the picture', () => expect(shareInside(first, 'carrier', 0.7)).toBeGreaterThan(0.97));
  // Behind the dead-ball line it is out of play, and the seats are in the camera's way.
  test('a high ball never leaves the picture', () => expect(shareInside(cameraOver(highBalls()), 'ball', 0.95)).toBeGreaterThan(0.999));
  test('eight of the fourteen players are in view in open play, on average', () => expect(averageVisible(first)).toBeGreaterThan(8));
  test.each([[-30, 0], [0, 0], [30, 0], [-30, 1], [0, 1], [30, 1]] as const)('a conversion from x = %i of team %i shows ball and both posts', (x, team) => expect(inPicture(conversionCamera(x, team), ['ball', 'postL', 'postR'])).toBe(true));
  test('never jerks, dips under 0.8 m or enters a stand', () => {
    for (const c of [first, cameraOver(fullMatch(2))]) { expect(c.fastest).toBeLessThan(18); expect(c.sharpest).toBeLessThan(60); expect(c.lowest).toBeGreaterThan(0.8); expect(c.insideStand).toBe(0); } // m/s, m/s²
  });
  test('comes down low for a try', () => { const tries = first.filter(f => f.mode === 'try'); expect(tries.length).toBeGreaterThan(0); expect(Math.min(...tries.map(f => f.eye.y))).toBeLessThan(1.5); });
});

test('it looks up the pitch from every place in it, the corners of the own in-goal too', () => {
  for (const x of [-36, -30, -15, 0, 15, 30, 36]) for (const z of [-56, -20, 30, 45, 52, 56]) { const c = cameraAt(x, z); expect(Math.abs(c.yaw), `${x} ${z}`).toBeLessThan(55); expect(c.inPicture, `${x} ${z}`).toBe(true); }
});
test('at the end of a half it shows the pitch, wherever the ball has gone', () => { for (const [x, z] of [[-34, 60], [34, -60], [30, 66], [0, 0]]) expect(Math.abs(cameraAt(x, z, 'fullTime').yaw)).toBeLessThan(35); });
