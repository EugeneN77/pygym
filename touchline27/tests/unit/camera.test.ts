import { describe, expect, test, vi } from 'vitest';
import { averageVisible, cameraOver, conversionCamera, fullMatch, highBalls, inPicture, shareInside } from './helpers/camera';

vi.setConfig({ testTimeout: 60_000 });

describe('the match camera', () => {
  const first = cameraOver(fullMatch(1));
  test('always looks up the pitch', () => { for (const f of first) if (f.mode !== 'try') expect(f.target.z).toBeLessThan(f.eye.z); });
  test('the carrier stays in the middle of the picture', () => expect(shareInside(first, 'carrier', 0.7)).toBeGreaterThan(0.97));
  test('a high ball never leaves the picture', () => expect(shareInside(cameraOver(highBalls()), 'ball', 0.95)).toBeGreaterThan(0.99));
  test('eight of the fourteen players are in view in open play, on average', () => expect(averageVisible(first)).toBeGreaterThan(8));
  test.each([[-30, 0], [0, 0], [30, 0], [-30, 1], [0, 1], [30, 1]] as const)('a conversion from x = %i of team %i shows ball and both posts', (x, team) => expect(inPicture(conversionCamera(x, team), ['ball', 'postL', 'postR'])).toBe(true));
  test('never jerks, dips under 0.8 m or enters a stand', () => {
    for (const c of [first, cameraOver(fullMatch(2))]) { expect(c.fastest).toBeLessThan(18); expect(c.sharpest).toBeLessThan(60); expect(c.lowest).toBeGreaterThan(0.8); expect(c.insideStand).toBe(0); } // m/s, m/s²
  });
  test('comes down low for a try', () => { const tries = first.filter(f => f.mode === 'try'); expect(tries.length).toBeGreaterThan(0); expect(Math.min(...tries.map(f => f.eye.y))).toBeLessThan(1.5); });
});
