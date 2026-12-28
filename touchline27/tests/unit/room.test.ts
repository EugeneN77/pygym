import { expect, test } from 'vitest';
import { Room } from '../../src/game/room';
import { Live, trunksOverlap } from './helpers/live';

/** Two players who are drawn with a body between them that keeps its room. */
function crowded(agents: ConstructorParameters<typeof Live>[0], seconds: number, yields: number[], then?: (w: Live) => void) {
  const w = new Live(agents), room = new Room(w.animator), at = w.agents.map(a => [a.x, a.z]), deep: number[] = [], steps: number[] = [], ready = Uint8Array.from(yields); let was: number[] | null = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (t > seconds / 2 && then) { then(w); w.agents.forEach((a, i) => { at[i] = [a.x, a.z]; }); then = undefined; }
    w.agents.forEach((a, i) => { [a.x, a.z] = at[i]; }); room.apply(w.agents, 1 / 60); const now = w.agents.flatMap(a => [a.x, a.z]);
    if (was) steps.push(Math.max(...now.map((v, i) => Math.abs(v - was![i])))); was = now;
    w.step(); room.look(w.agents, ready, 1 / 60); deep.push(trunksOverlap(w, 0, 1));
  }
  return { deep, steps, aside: Array.from({ length: agents.length }, (_, i) => Math.hypot(room.aside[i * 2], room.aside[i * 2 + 1])), w };
}
test('two who stand in each other move apart, gently, and then stand still', () => {
  const c = crowded([{}, { x: 0.25, z: 0.05, build: 1 }], 2, [1, 1]);
  expect(c.deep[1]).toBeGreaterThan(0.08); expect(Math.max(...c.deep.slice(40))).toBeLessThan(0.02); expect(Math.max(...c.steps)).toBeLessThan(0.031); expect(Math.max(...c.steps.slice(60))).toBeLessThan(0.004);
  expect(c.aside[0]).toBeCloseTo(c.aside[1], 1);
});
test('whoever cannot make room stays where they are', () => { const c = crowded([{}, { x: 0.25, build: 1 }], 1, [0, 1]); expect(c.aside[0]).toBe(0); expect(c.deep.at(-1)).toBeLessThan(0.02); });
test('nobody is moved further than a step, however crowded it is', () => { const c = crowded([{}, { x: 0.02 }, { x: -0.02, z: 0.02 }, { z: -0.03 }], 2, [1, 1, 1, 1]); expect(Math.max(...c.aside)).toBeLessThan(0.361); });
test('once there is room again everybody comes back to their place', () => { const c = crowded([{}, { x: 0.25 }], 5, [1, 1], w => { w.agents[1].x = 3; }); expect(Math.max(...c.aside)).toBeLessThan(0.01); });
