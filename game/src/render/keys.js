// Keyframed poses: [time, partial pose] lists, and playing them back.
import { K, pose } from './rig.js';

const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const compile = keys => { const ks = [...new Set(keys.flatMap(k => Object.keys(k[1])))].map(k => K[k]); return { ks, fr: keys.map(([t, o]) => ({ t, p: pose(o) })) }; };

/** Actions run through their keys without stopping at each one (monotone-ish cubic), so limbs keep their swing. */
export function overlay(out, clip, t, w) {
  const f = clip.fr, n = f.length; let i = 0; while (i < n - 1 && f[i + 1].t <= t) i++;
  if (n === 1 || i >= n - 1) { const p = f[n - 1].p; for (const k of clip.ks) out[k] += (p[k] - out[k]) * w; return; }
  const a = f[i], b = f[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h), u2 = u * u, u3 = u2 * u, z = f[i - 1], c = f[i + 2];
  for (const k of clip.ks) {
    const d = (b.p[k] - a.p[k]) / h, s0 = z ? (a.p[k] - z.p[k]) / (a.t - z.t) : 0, s1 = c ? (c.p[k] - b.p[k]) / (c.t - b.t) : 0, m0 = z && s0 * d > 0 ? 2 * s0 * d / (s0 + d) : 0, m1 = c && s1 * d > 0 ? 2 * s1 * d / (s1 + d) : 0;
    const v = a.p[k] + (3 * u2 - 2 * u3) * (b.p[k] - a.p[k]) + ((u3 - 2 * u2 + u) * m0 + (u3 - u2) * m1) * h; out[k] += (v - out[k]) * w;
  }
}
