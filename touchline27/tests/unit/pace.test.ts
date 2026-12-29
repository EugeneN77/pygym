import { expect, test } from 'vitest';
import type { Fps } from '../../src/config/phones';
import { createPacer } from '../../src/render/pace';

/** The gaps between the pictures that are drawn in five seconds on a screen of so many hertz, milliseconds. `late` shakes the times. */
function gaps(hz: number, fps?: Fps, late = (_: number): number => 0): number[] {
  const due = createPacer(), drawn: number[] = []; for (let i = 0; i < 5 * hz; i++) { const now = i * 1000 / hz; if (due(now + late(i), fps)) drawn.push(now); } return drawn.slice(1).map((t, i) => t - drawn[i]);
}

test.each([[60, 60, 60], [90, 60, 45], [120, 60, 60], [144, 60, 48], [60, 30, 30], [90, 30, 30], [120, 30, 30], [144, 30, 28.8], [30, 60, 30]] as [number, Fps, number][])('a screen of %i Hz that should give %i gives %f pictures a second, evenly', (hz, fps, wanted) => {
  const all = gaps(hz, fps); expect(all.length).toBeGreaterThan(100); for (const gap of all) expect(gap).toBeCloseTo(1000 / wanted, 6);
});
test('a screen that is a little early or late changes nothing', () => { for (const hz of [60, 90, 120]) for (const fps of [30, 60] as const) expect(gaps(hz, fps, i => [0, 0.9, -0.8, 0.5, -1][i % 5])).toEqual(gaps(hz, fps)); });
test('60 unless told otherwise, and never more', () => expect(gaps(120)).toEqual(gaps(120, 60)));
test('the first picture comes at once, and so does the first after a wait', () => { const due = createPacer(); expect(due(5000)).toBe(true); expect(due(5008)).toBe(false); expect(due(90_000)).toBe(true); });
