import { expect, test, vi } from 'vitest';
import { loadFalls, MAX_FALLS } from '../../src/anim/falls';
import { createDrill } from '../../src/bench/drill';
import { clips, moves, players } from './helpers/run';

vi.setConfig({ testTimeout: 60_000 });

test('six players fall through the physics at the same moment every ten seconds, and are up again before the next time', async () => {
  const falls = await loadFalls(players), drill = createDrill({ clips, moves, players }, falls), counts: number[] = [];
  for (let i = 0; i < 25 * 60; i++) { drill.update(1 / 60); counts.push(drill.falling); }
  const starts = counts.flatMap((n, i) => (n > 0 && !counts[i - 1] ? [i / 60] : []));
  expect(Math.max(...counts)).toBe(MAX_FALLS); expect(starts).toHaveLength(3); expect(starts[1] - starts[0]).toBeCloseTo(10, 1); expect(starts[2] - starts[1]).toBeCloseTo(10, 1);
  // All six at once, not one after another.
  for (const at of starts) expect(counts[Math.round(at * 60) + 2]).toBe(MAX_FALLS);
  expect(counts[Math.round((starts[1] - 1) * 60)]).toBe(0);
});
