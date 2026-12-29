/** Metres at which a player drops to far detail, and how much leeway stops flicker. */
const FAR = 30, LEEWAY = 0.1;

/**
 * Chooses each player's detail: 0 near, 1 middle, 2 far.
 *
 * Near detail is scarce. Players with `priority` (the ball carrier and anyone tackling)
 * get it first, then whoever is closest. Players keep their level until clearly past the edge.
 */
export function pickLevels(distances: Float32Array, priority: Uint8Array, nearCap: number, previous: Uint8Array, out: Uint8Array): void {
  const n = distances.length;
  for (let i = 0; i < n; i++) out[i] = distances[i] > FAR * (previous[i] === 2 ? 1 - LEEWAY : 1 + LEEWAY) ? 2 : 1;
  for (let places = Math.min(nearCap, n); places > 0; places--) {
    let best = -1, score = Infinity;
    for (let i = 0; i < n; i++) {
      if (out[i] !== 1) continue;
      const s = distances[i] * (previous[i] === 0 ? 1 - LEEWAY : 1) - (priority[i] ? 1000 : 0);
      if (s < score) { score = s; best = i; }
    }
    if (best < 0) return;
    out[best] = 0;
  }
}
