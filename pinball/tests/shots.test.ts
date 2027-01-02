import { expect, it } from 'vitest';
import { Sim } from '../src/sim';
import { run } from './helpers';

// Roll a ball down a resting flipper and flip at many moments: which shots can be made?
it('every main shot can be made from the flippers', async () => {
    const s = await Sim.create(); const made = new Map<string, number>();
    for (const side of [0, 1]) for (let d = 0.14; d < 0.46; d += 0.004) {
      s.clear(); s.left = s.right = false; run(s, 0.25);
      const x = side ? 3.9 : -3.9;
      s.addBall([x, 2.6], false, [side ? -5 : 5, 0]);
      run(s, Math.floor(d * 60) / 60); s.update(d % (1 / 60)); if (side) s.right = true; else s.left = true;
      const seen = new Set<string>();
      run(s, 1.6, (e) => { for (const x of e) { if (x.t === 'roll') seen.add(x.id); if (x.t === 'hole') seen.add(x.id); if (x.t === 'target') seen.add(x.bank); } return e.some((x) => x.t === 'drain' || x.t === 'bumper' || x.t === 'sling'); });
      for (const k of seen) made.set(k, (made.get(k) ?? 0) + 1);
    }
    console.log('shots', JSON.stringify([...made]));
    for (const k of ['ramp', 'orbit', 'mission', 'hyper', 'wormB', 'cargo', 'shield']) expect(made.get(k) ?? 0, k).toBeGreaterThan(0);
}, 60000);
