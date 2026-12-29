import { expect, test } from 'vitest';
import { stadium } from '../../src/config/stadium';
import { fitPixels } from '../../src/render/resolution';
import { sunDirection } from '../../src/render/sun';
import { depthOf, planStadium, ROOF_CLEARANCE, seatingTop } from '../../src/world/stadiumPlan';

test('stand shade ends near the middle of the pitch', () => {
  for (let seed = 0; seed < 30; seed++) {
    const plan = planStadium(seed, stadium), sun = sunDirection(plan, 22), west = plan.sections.find(s => s.side === 'west')!;
    // Walk from the roof edge down the sun's rays to the grass.
    const height = seatingTop(west) + (west.roof ? ROOF_CLEARANCE + 1.6 : 1.2), back = west.roof ? depthOf(west) * 0.12 : depthOf(west);
    const edge = -(plan.inner.x + back) - sun.x * (height / sun.y);
    expect(Math.abs(edge)).toBeLessThan(15);
    expect(Math.asin(sun.y) * 180 / Math.PI).toBeCloseTo(22, 5);
    expect(sun.length()).toBeCloseTo(1, 5);
  }
});

test('the picture never has more pixels than the preset allows, nor more than the screen', () => {
  const s24 = { width: 1040, height: 480, ratio: 3 };
  for (const most of [650_000, 1_550_000, 3_000_000, 4_500_000]) {
    const { width, height } = fitPixels(s24.width, s24.height, s24.ratio, most);
    expect(width * height).toBeLessThanOrEqual(most);
    expect(width / height).toBeCloseTo(s24.width / s24.height, 1);
  }
  expect(fitPixels(800, 400, 1, 3_000_000)).toEqual({ width: 800, height: 400 });
  expect(fitPixels(0, 0, 3, 3_000_000)).toEqual({ width: 1, height: 1 });
});
