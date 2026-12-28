import { expect, test } from 'vitest';
import { createPacer } from '../../src/render/pace';

/** The gaps between the pictures that are drawn in five seconds on a screen of so many hertz, milliseconds. */
const gaps = (hz: number): number[] => { const due = createPacer(), drawn: number[] = []; for (let i = 0; i < 5 * hz; i++) if (due(i * 1000 / hz)) drawn.push(i * 1000 / hz); return drawn.slice(1).map((t, i) => t - drawn[i]); };

test.each([[30, 30], [60, 60], [90, 90], [120, 60], [144, 72]])('a screen of %i Hz gets %i pictures a second, evenly', (hz, wanted) => { for (const gap of gaps(hz)) expect(gap).toBeCloseTo(1000 / wanted, 6); });
test('the first picture comes at once, and so does the first after a wait', () => { const due = createPacer(); expect(due(5000)).toBe(true); expect(due(5008)).toBe(false); expect(due(90_000)).toBe(true); });
