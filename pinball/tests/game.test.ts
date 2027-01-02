import { expect, it } from 'vitest';
import { Rules } from '../src/rules';
import { Sim } from '../src/sim';

it('whole games run from first ball to game over without stalling', async () => {
  const sim = await Sim.create(), r = new Rules(), log: string[] = [];
  for (let g = 0; g < 4; g++) {
    sim.clear(); r.newGame(); let queue = 0, empty = 0, t = 0;
    for (; t < 1500 && r.playing; t += 1 / 60) {
      for (const f of r.fx.splice(0)) if (f.t === 'serve') queue++;
      if (queue && !sim.balls.some((b) => b.lane)) { queue--; sim.addBall(); }
      if (sim.ready) sim.launch(0.6 + Math.random() * 0.4);
      sim.left = sim.right = false;
      for (const b of sim.balls) { const p = b.body.translation(); if (!b.layer && p.y < 2.4 && p.y > 0 && Math.abs(p.x) > 0.3 && Math.abs(p.x) < 2.2) { if (p.x < 0) sim.left = true; else sim.right = true; } }
      r.tick(1 / 60);
      for (const e of sim.update(1 / 60 + 1e-9)) r.handle(e);
      empty = sim.balls.length || queue || r.fx.length ? 0 : empty + 1;
      expect(empty, 'no ball in play').toBeLessThan(5);
    }
    expect(r.playing).toBe(false); expect(sim.balls.length).toBe(0);
    log.push(`${Math.round(t)}s ${r.score} rank ${r.rank}`);
  }
  console.log('games', log.join(' | '));
}, 90000);
