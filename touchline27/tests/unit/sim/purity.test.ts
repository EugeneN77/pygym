import { expect, test } from 'vitest';
import { importsOf, sources } from './drive';

test('the simulation reaches for nothing outside itself', () => {
  expect(sources('src/sim').length).toBeGreaterThan(2);
  for (const [file, text] of sources('src/sim')) {
    expect(text, file).not.toMatch(/Math\.random|Date\b|performance|document|window|from 'three'/);
    for (const target of importsOf(file)) expect(target, file).toMatch(/^src\/(sim|config|core)\//);
  }
});
