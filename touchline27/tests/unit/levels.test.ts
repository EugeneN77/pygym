import { expect, test } from 'vitest';
import { pickLevels } from '../../src/render/levels';

function levelsFor({ distances, priority, nearCap, previous }: { distances: number[]; priority: number[]; nearCap: number; previous?: number[] }): number[] {
  const out = new Uint8Array(distances.length);
  pickLevels(Float32Array.from(distances), Uint8Array.from(priority), nearCap, Uint8Array.from(previous ?? distances.map(() => 1)), out);
  return [...out];
}
function changesWhile(path: number[]): number {
  let level = levelsFor({ distances: [path[0]], priority: [0], nearCap: 0 }), changes = 0;
  for (const d of path) {
    const next = levelsFor({ distances: [d], priority: [0], nearCap: 0, previous: level });
    if (next[0] !== level[0]) changes++;
    level = next;
  }
  return changes;
}

test('near detail goes to priority players first, then the closest, never above the cap', () => {
  expect(levelsFor({ distances: [5, 6, 7, 28, 60], priority: [0, 0, 0, 1, 0], nearCap: 2 })).toEqual([0, 1, 1, 0, 2]);
});
test('a player hovering at 30 m does not flicker between levels', () => {
  expect(changesWhile([29.5, 30.5, 29.5, 30.5, 29.5])).toBe(0);
  expect(changesWhile([20, 40, 20])).toBe(2);
});
test('two players swapping places by a few centimetres do not swap detail every frame', () => {
  expect(levelsFor({ distances: [10.1, 10], priority: [0, 0], nearCap: 1, previous: [0, 1] })).toEqual([0, 1]);
  expect(levelsFor({ distances: [14, 10], priority: [0, 0], nearCap: 1, previous: [0, 1] })).toEqual([1, 0]);
});
test('nobody gets near detail when it is switched off, and far players never take a near place', () => {
  expect(levelsFor({ distances: [3, 50], priority: [0, 1], nearCap: 0 })).toEqual([1, 2]);
  expect(levelsFor({ distances: [50, 60], priority: [1, 0], nearCap: 2 })).toEqual([2, 2]);
});
