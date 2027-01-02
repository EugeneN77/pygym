import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim';
import { run } from './helpers';

describe('launch', () => {
  it('full power reaches the playfield', async () => {
    const s = await Sim.create(); s.addBall(); run(s, 0.3);
    expect(s.launch(1)).toBe(true);
    run(s, 4, (e) => e.some((x) => x.t === 'field'));
    expect(s.balls[0].body.translation().x).toBeLessThan(-3);
    expect(run(s, 6, (e) => e.some((x) => x.t === 'bumper')).some((e) => e.t === 'bumper')).toBe(true);
  });
  it('a weak launch rolls back to the plunger', async () => {
    const s = await Sim.create(); s.addBall(); run(s, 0.3); s.launch(0.05); run(s, 6);
    expect(s.ready).toBeTruthy();
  });
});
