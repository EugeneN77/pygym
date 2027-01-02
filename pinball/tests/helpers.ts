import { Sim, type SimEvent } from '../src/sim';
export const run = (s: Sim, secs: number, each?: (e: SimEvent[], t: number) => boolean | void) => {
  const all: SimEvent[] = [];
  for (let t = 0; t < secs; t += 1 / 60) { const e = s.update(1 / 60 + 1e-9); all.push(...e); if (each?.(e, t)) break; }
  return all;
};
