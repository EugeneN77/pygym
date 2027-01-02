import { expect } from 'vitest';
import { Rules } from '../src/rules';
import { Sim } from '../src/sim';

/** Plays whole games automatically, from first ball to game over. */
export async function games(n: number) {
  const sim = await Sim.create(), r = new Rules(), log: string[] = [];
  for (let g = 0; g < n; g++) {
    sim.clear(); r.newGame(); let queue = 0, empty = 0, t = 0, deck = 0;
    for (; t < 1500 && r.playing; t += 1 / 60) {
      for (const f of r.fx.splice(0)) if (f.t === 'serve') queue++;
      if (queue && !sim.balls.some((b) => b.lane)) { queue--; sim.addBall(); }
      if (sim.ready) sim.launch(0.6 + Math.random() * 0.4);
      sim.left = sim.right = false;
      for (const b of sim.balls) { const p = b.body.translation(); if (!b.layer && p.y < 2.4 && p.y > 0 && Math.abs(p.x) > 0.3 && Math.abs(p.x) < 2.2) { if (p.x < 0) sim.left = true; else sim.right = true; } }
      deck = sim.balls.some((b) => b.layer) ? deck + 1 / 60 : 0;
      expect(deck, 'seconds on deck').toBeLessThan(25);
      r.tick(1 / 60);
      for (const e of sim.update(1 / 60 + 1e-9)) r.handle(e);
      empty = sim.balls.length || queue || r.fx.length ? 0 : empty + 1;
      expect(empty, 'no ball in play').toBeLessThan(5);
    }
    expect(r.playing).toBe(false); expect(sim.balls.length).toBe(0);
    log.push(`${Math.round(t)}s ${r.score} rank ${r.rank}`);
  }
  console.log('games', log.join(' | '));
}
