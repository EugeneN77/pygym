import { expect, test } from 'vitest';
import type { Fps } from '../../src/config/phones';
import { createPacer } from '../../src/render/pace';
import { ResolutionScaler } from '../../src/render/resolution';

/** The gaps between the pictures that are drawn in five seconds on a screen of so many hertz, milliseconds. `late` shakes the times. */
function gaps(hz: number, fps?: Fps, late = (_: number): number => 0): number[] {
  const { due } = createPacer(), drawn: number[] = []; for (let i = 0; i < 5 * hz; i++) { const now = i * 1000 / hz; if (due(now + late(i), fps)) drawn.push(now); } return drawn.slice(1).map((t, i) => t - drawn[i]);
}

test.each([[60, 60, 60], [90, 60, 45], [120, 60, 60], [144, 60, 48], [60, 30, 30], [90, 30, 30], [120, 30, 30], [144, 30, 28.8], [30, 60, 30]] as [number, Fps, number][])('a screen of %i Hz that should give %i gives %f pictures a second, evenly', (hz, fps, wanted) => {
  const all = gaps(hz, fps); expect(all.length).toBeGreaterThan(100); for (const gap of all) expect(gap).toBeCloseTo(1000 / wanted, 6);
});
test('a screen that is a little early or late changes nothing', () => { for (const hz of [60, 90, 120]) for (const fps of [30, 60] as const) expect(gaps(hz, fps, i => [0, 0.9, -0.8, 0.5, -1][i % 5])).toEqual(gaps(hz, fps)); });
test('60 unless told otherwise, and never more', () => expect(gaps(120)).toEqual(gaps(120, 60)));
test('the first picture comes at once, and so does the first after a wait', () => { const { due } = createPacer(); expect(due(5000)).toBe(true); expect(due(5008)).toBe(false); expect(due(90_000)).toBe(true); });
/** What a phone that never misses a refresh ends up with after a minute in the menu, at 30, and two of play. */
function flawless(hz: number, fps: Fps, late = (_: number): number => 0): { sharp: number; strained: boolean } {
  const pacer = createPacer(), scaler = new ResolutionScaler(1000 / fps); let last = NaN, strained = false;
  for (let i = 0; i < 180 * hz; i++) { const now = i * 1000 / hz + late(i), pace = i < 60 * hz ? 30 : fps; if (!pacer.due(now, pace)) continue; scaler.aim(pacer.gap(pace), 1); scaler.push(now - last || 16); last = now; strained ||= scaler.strained; }
  return { sharp: scaler.now, strained };
}
test.each([48, 60, 60.000004, 59.9, 90, 96, 120, 144, 165])('a phone that never misses a refresh stays sharp on a screen of %f Hz', hz => {
  for (const fps of [30, 60] as const) { expect(flawless(hz, fps)).toEqual({ sharp: 1, strained: false }); expect(flawless(hz, fps, i => [0, 0.3, -0.2, 0.1, -0.3][i % 5])).toEqual({ sharp: 1, strained: false }); }
});
test('the time that a picture may take is known at once, and fits the screen as soon as that is known', () => {
  const pacer = createPacer(); expect(pacer.gap(60)).toBeCloseTo(1000 / 60, 6); for (let i = 0; i < 90; i++) pacer.due(i * 1000 / 90, 30); expect(pacer.gap(60)).toBeCloseTo(1000 / 45, 6); expect(pacer.gap(30)).toBeCloseTo(1000 / 30, 6);
});
test('a phone that misses most refreshes does not pass for one with a slow screen', () => {
  const pacer = createPacer(); let now = 0; for (let i = 0; i < 300; i++) pacer.due(now += 1000 / 60, 30);
  // From here on every picture takes three refreshes, at 60 and then at 30, and one in three comes back in time.
  for (const fps of [60, 30] as const) { for (let i = 0; i < 600; i++) pacer.due(now += (i % 3 ? 3 : 1) * 1000 / 60, fps); expect(pacer.gap(60)).toBeCloseTo(1000 / 60, 6); }
});
