// The geometry and timing of a kick, shared by the match (where the ball and the kicker are) and the picture (his body).
// Times are seconds from the moment the boot meets the ball: minus = before. Everything is written for a right-footed man
// and mirrored for a left-footed one (foot = -1).
import { clamp, lerp } from './field.js';

/* hip: where his hips are over the ground when he strikes, [to his left, forwards] from the ball. plant: the same for the standing foot.
   y: height of the ball at the strike. angle: how far from the side he runs in (degrees). let go: when the ball leaves his hands. */
export const KICKS = {
  place: { hip: [.36, -.30], plant: [.31, -.06], y: .2, angle: 36, letGo: null },
  drop: { hip: [.27, -.40], plant: [.24, -.20], y: .185, angle: 16, letGo: -.42 },
  punt: { hip: [.06, -.70], plant: [.14, -.50], y: .56, angle: 6, letGo: -.20 },
};
export const RUNUP = 1.4, QUICK = .35, PLANT = -.1, THROUGH = .58; // seconds: with a run-up, on the move, standing foot down, follow-through
/** metres still to run, every tenth of a second from RUNUP to the strike: the pace of a recorded man setting off */
const TO_GO = [3.02, 2.99, 2.93, 2.84, 2.71, 2.55, 2.35, 2.11, 1.83, 1.53, 1.21, .88, .55, .26, 0];
export function toGo(t) { const f = clamp((t + RUNUP) * 10, 0, 14), i = Math.min(13, Math.floor(f)), g = f - i, a = TO_GO[i], b = TO_GO[i + 1], m0 = ((b - (TO_GO[i - 1] ?? a)) / 2), m1 = ((TO_GO[i + 2] ?? 2 * b - a) - a) / 2, g2 = g * g, g3 = g2 * g; return a + (3 * g2 - 2 * g3) * (b - a) + (g3 - 2 * g2 + g) * m0 + (g3 - g2) * m1; }
export const ARRIVE = 2.6; // m/s, his speed as he strikes after a run-up

/** left = to his left when facing h (screen left is +x for a man facing up the screen) */
export const at = (o, h, left, fwd) => ({ x: o.x + Math.cos(h) * left + Math.sin(h) * fwd, z: o.z - Math.sin(h) * left + Math.cos(h) * fwd });
/** the ball is at c and goes towards h: where his hips and standing foot are at the strike, which way he runs in, and where he starts */
export function lineUp(kind, c, h, foot = 1) {
  const k = KICKS[kind], hip = at(c, h, k.hip[0] * foot, k.hip[1]), plant = at(c, h, k.plant[0] * foot, k.plant[1]), run = h - k.angle * Math.PI / 180 * foot;
  return { hip, plant, run, start: at(hip, run, 0, -toGo(-RUNUP)) };
}
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
/** where a man with a run-up is t seconds from the strike, and which way he faces */
export function runUp(k, t) { const p = at(k.hip, k.run, 0, -toGo(t)), w = 1 - smooth((t + RUNUP) / 1.1); return { x: p.x + (k.off?.x || 0) * w, z: p.z + (k.off?.z || 0) * w, h: k.run + (k.h - k.run) * smooth((t + .24) / .3) }; }
/** the ball on its way from his hands (a: where he let go) to the strike at k.c. A drop kick touches the grass first. */
export function falling(k, a, t) {
  const s = KICKS[k.kind], T = -s.letGo, e = clamp((t + T) / T, 0, 1), x = lerp(a.x, k.c.x, e), z = lerp(a.z, k.c.z, e); let y;
  if (k.kind === 'drop') { const T1 = T - .05, u = t + T, g = 9.81, v = (.15 - a.y + g * T1 * T1 / 2) / T1; y = u < T1 ? a.y + v * u - g * u * u / 2 : lerp(.15, k.c.y, (u - T1) / .05); }
  else { const u = t + T, g = 9.81, v = (k.c.y - a.y + g * T * T / 2) / T; y = a.y + v * u - g * u * u / 2; }
  return { x, y, z };
}
