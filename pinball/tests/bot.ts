import { expect } from 'vitest';
import { Sim } from '../src/sim';
import type { P } from '../src/table';
import { run } from './helpers';

const inBounds = (s: Sim) => s.balls.every((b) => { const p = b.body.translation(); return p.x > -9.8 && p.x < 9.3 && p.y > -1.6 && p.y < 31.9; });

/** Five minutes of simple automatic play. */
export async function bot() {
    const s = await Sim.create(); const n: Record<string, number> = {}; let balls = 0, t0 = 0, lengths: number[] = [], prev: P = [0, 0], still = 0, maxStill = 0, bad = '';
    run(s, 300, (ev, t) => {
      if (!s.balls.length) { if (balls) lengths.push(t - t0); balls++; t0 = t; s.addBall(); }
      if (s.ready) s.launch(0.6 + Math.random() * 0.4);
      for (const e of ev) { const k = e.t === 'roll' || e.t === 'hole' ? e.id : e.t === 'target' ? e.bank : e.t; n[k] = (n[k] ?? 0) + 1; }
      s.left = s.right = false;
      for (const b of s.balls) {
        const p = b.body.translation(), v = b.body.linvel();
        if (!b.layer && p.y < 2.6 && p.y > 0 && v.y < 4) { if (p.x < -0.9 - Math.random() * 1.5 === false && p.x < 0) s.left = true; if (p.x > 0 && p.x < 0.9 + Math.random() * 1.5) s.right = true; }
        still = Math.hypot(p.x - prev[0], p.y - prev[1]) < 0.02 && !b.hole ? still + 1 / 60 : 0; maxStill = Math.max(maxStill, still); prev = [p.x, p.y];
      }
      if (!inBounds(s)) { const p = s.balls[0].body.translation(); bad = `${p.x},${p.y}`; return true; }
    });
    console.log('bot', balls, 'balls, avg s', (lengths.reduce((a, b) => a + b, 0) / lengths.length).toFixed(1), 'maxStill', maxStill.toFixed(1), JSON.stringify(n));
    expect(n.ramp, 'ramp').toBeGreaterThan(0); expect(n.drop, 'drops').toBeGreaterThan(n.ramp - 3);
  expect(bad).toBe(''); expect(maxStill).toBeLessThan(3.5); 
}
