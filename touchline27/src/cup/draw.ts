/** Who meets whom. */

/** Everybody against everybody in as few rounds as there can be. With an odd number somebody rests in every round. They take turns at being named first. */
export function roundRobin<T>(teams: readonly T[]): [T, T][][] {
  const ring: (T | null)[] = teams.length % 2 ? [...teams, null] : [...teams], n = ring.length;
  return Array.from({ length: n - 1 }, (_, r) => {
    const at = (i: number): T | null => (i === 0 ? ring[0] : ring[1 + (i - 1 + r) % (n - 1)]), pairs: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) { const a = at(i), b = at(n - 1 - i); if (a !== null && b !== null) pairs.push((i ? i : r) % 2 ? [b, a] : [a, b]); }
    return pairs;
  });
}
/** Everybody of one group against everybody of the other. */
export const across = <T>(a: readonly T[], b: readonly T[]): [T, T][][] => a.map((_, r) => a.map((x, i) => { const y = b[(i + r) % b.length]; return (i + r) % 2 ? [y, x] : [x, y]; }));

/** The places of a knockout by how good they are, so that the best two can only meet in the final. */
function places(size: number): number[] { let order = [0]; while (order.length < size) order = order.flatMap((s, i) => (i % 2 ? [order.length * 2 - 1 - s, s] : [s, order.length * 2 - 1 - s])); return order; }
/** The first round of a knockout. The best team comes first in `teams`. Nobody meets somebody of their own pool, for which as few as possible change places. */
export function bracket<T>(teams: readonly T[], poolOf: (team: T) => number): [T, T][] {
  const half = teams.length / 2, low = teams.slice(half), taken = low.map(() => false), now: number[] = []; let best: number[] = low.map((_, i) => i), least = Infinity;
  const go = (i: number, cost: number): void => {
    if (cost >= least) return; if (i === half) { least = cost; best = [...now]; return; }
    // The opponent of the team in place s is the one in place size − 1 − s.
    for (let k = 0; k < half; k++) if (!taken[k]) { taken[k] = true; now[i] = k; go(i + 1, cost + (i - k) ** 2 + (poolOf(low[k]) === poolOf(teams[half - 1 - i]) ? 1000 : 0)); taken[k] = false; }
  };
  go(0, 0); const all = [...teams.slice(0, half), ...best.map(k => low[k])], order = places(teams.length);
  return Array.from({ length: half }, (_, i) => [all[order[i * 2]], all[order[i * 2 + 1]]]);
}
