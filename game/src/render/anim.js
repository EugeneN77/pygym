// Turns simulation state (speed, heading, action) into a pose: recorded movement underneath, rugby actions on top.
import { K, NP, pose, mirror } from './rig.js';
import { Mover, FPS } from './motion.js';

const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

const READY = pose({ tilt: 16, lean: 18, npitch: -22, lLf: 38, lRf: 34, lLk: 44, lRk: 44, lLn: 14, lRn: 14, lLa: 12, lRa: 12, lLr: 12, lRr: 12, aLf: 30, aRf: 30, aLa: 20, aRa: 20, aLe: 62, aRe: 62, aLr: -10, aRr: -10 });
const STAND = pose({ lean: 3, lLa: 2.5, lRa: 2.5, lLr: 10, lRr: 10, lLf: 4, lRf: 2, lLk: 7, lRk: 5, lLn: 3, lRn: 3, aLa: 7, aRa: 7, aLe: 18, aRe: 20, aLf: 2, aRf: 1, aLt: -8, aRt: -8 });
const HIPS = pose({ ...{}, lean: 5, npitch: 4, lLa: 8, lRa: 8, lLr: 14, lRr: 14, lLk: 5, lRk: 4, lLf: 3, lRf: 2, aLa: 46, aRa: 46, aLf: -14, aRf: -14, aLe: 98, aRe: 98, aLr: -62, aRr: -62 });
const KNEES = pose({ tilt: 34, lean: 34, npitch: -34, lLa: 9, lRa: 9, lLf: 58, lRf: 58, lLk: 30, lRk: 30, lLn: 6, lRn: 6, aLf: 62, aRf: 62, aLa: 10, aRa: 10, aLe: 16, aRe: 16 });

/** keyframed actions: [time 0..1, partial pose]. Only listed keys are overridden. */
const A = {
  carry1: [[0, { aRf: 6, aRa: 13, aRe: 104, aRr: -30, aRt: -60 }]],                                  // ball tucked under the right arm
  carry1L: [[0, { aLf: 6, aLa: 13, aLe: 104, aLr: -30, aLt: -60 }]],
  carry2: [[0, { aLf: 26, aRf: 26, aLa: 8, aRa: 8, aLe: 78, aRe: 78, aLr: -28, aRr: -28, aLt: -30, aRt: -30 }]], // two hands, ready to pass
  catch: [[0, { aLf: 40, aRf: 40, aLa: 4, aRa: 4, aLe: 40, aRe: 40, aLr: -14, aRr: -14, twist: 0 }], [.5, { aLf: 62, aRf: 62, aLa: 2, aRa: 2, aLe: 34, aRe: 34, aLr: -14, aRr: -14, twist: 0 }], [1, { aLf: 30, aRf: 30, aLa: 6, aRa: 6, aLe: 76, aRe: 76, aLr: -26, aRr: -26, twist: 0 }]],
  // pass to the player's left; passR is the mirror image
  passL: [[0, { twist: -34, aLf: 24, aRf: 6, aLa: -22, aRa: 26, aLe: 52, aRe: 66, aLr: -30, aRr: -10, nyaw: 40, side: 0, lean: 16 }], [.32, { twist: -46, aLf: 22, aRf: -4, aLa: -30, aRa: 34, aLe: 50, aRe: 62, aLr: -30, aRr: -10, nyaw: 74, side: 6, lean: 18 }],
    [.62, { twist: 38, aLf: 52, aRf: 60, aLa: 34, aRa: -24, aLe: 14, aRe: 18, aLr: 0, aRr: -10, nyaw: 26, side: -8, lean: 18 }], [1, { twist: 30, aLf: 62, aRf: 58, aLa: 30, aRa: -18, aLe: 12, aRe: 16, aLr: 0, aRr: -10, nyaw: 24, side: -4, lean: 14 }]],
  tackle: [[0, { tilt: 22, lean: 24, npitch: -34, aLf: 48, aRf: 48, aLa: 34, aRa: 34, aLe: 34, aRe: 34 }], [.35, { tilt: 48, lean: 22, npitch: -48, aLf: 84, aRf: 84, aLa: 30, aRa: 30, aLe: 22, aRe: 22, lLf: 40, lRf: -8, lLk: 34, lRk: 18, lLn: 0, lRn: -30, air: .02 }],
    [.7, { tilt: 74, lean: 12, npitch: -42, aLf: 100, aRf: 100, aLa: 6, aRa: 6, aLe: 62, aRe: 62, aLr: -40, aRr: -40, lLf: 14, lRf: -8, lLk: 30, lRk: 26, lLn: -30, lRn: -30 }], [1, { tilt: 88, lean: 2, npitch: -30, aLf: 104, aRf: 104, aLa: 4, aRa: 4, aLe: 66, aRe: 66, aLr: -40, aRr: -40, lLf: 8, lRf: -4, lLk: 24, lRk: 34, lLn: -34, lRn: -34, air: 0 }]],
  // ball carrier taken to ground: hips fold, falls on his side facing back
  fall: [[0, { tilt: 14, lean: 24, lLf: 30, lRf: 10, lLk: 44, lRk: 40 }], [.4, { tilt: 26, roll: 30, lean: 34, side: 12, yaw: 20, lLf: 62, lRf: 30, lLk: 80, lRk: 70, npitch: 14 }], [.75, { tilt: 34, roll: 74, lean: 26, side: 4, yaw: 50, lLf: 58, lRf: 40, lLk: 72, lRk: 62, npitch: 10 }], [1, { tilt: 20, roll: 88, lean: 22, side: 0, yaw: 66, lLf: 50, lRf: 34, lLk: 66, lRk: 50, npitch: 8 }]],
  down: [[0, { tilt: 20, roll: 88, lean: 22, side: 0, yaw: 66, twist: 0, lLf: 50, lRf: 34, lLk: 66, lRk: 50, npitch: 8, aLf: 96, aRf: 104, aLa: 4, aRa: 4, aLe: 14, aRe: 14, aLr: 0, aRr: 0 }]],
  prone: [[0, { tilt: 88, lean: -4, npitch: -26, aLf: 120, aRf: 120, aLa: 20, aRa: 20, aLe: 60, aRe: 60, aLr: -30, aRr: -30, lLf: 4, lRf: -2, lLk: 14, lRk: 24, lLn: -34, lRn: -34 }]],
  getup: [[0, { tilt: 70, lean: 26, npitch: -20, aLf: 80, aRf: 80, aLa: 16, aRa: 16, aLe: 50, aRe: 50, lLf: 80, lRf: 50, lLk: 100, lRk: 90, lLn: 0, lRn: -20 }], [.38, { tilt: 58, lean: 22, npitch: -20, aLf: 78, aRf: 74, aLa: 12, aRa: 12, aLe: 14, aRe: 14, lLf: 96, lRf: 30, lLk: 104, lRk: 96, lLn: 16, lRn: -20 }], [.8, { tilt: 24, lean: 24, npitch: -12, aLf: 34, aRf: 20, aLa: 14, aRa: 14, aLe: 40, aRe: 40, lLf: 70, lRf: 12, lLk: 76, lRk: 44, lLn: 14, lRn: -14 }], [1, { tilt: 10, lean: 10, npitch: -6, aLf: 10, aRf: 10, aLa: 12, aRa: 12, aLe: 40, aRe: 40, lLf: 24, lRf: 10, lLk: 28, lRk: 18, lLn: 6, lRn: 4 }]],
  ruck: [[0, { tilt: 56, lean: 26, npitch: -44, aLf: 74, aRf: 74, aLa: 26, aRa: 26, aLe: 56, aRe: 56, aLr: -24, aRr: -24, lLf: 92, lRf: 58, lLk: 78, lRk: 44, lLn: 12, lRn: -16, lLa: 10, lRa: 10 }]],
  scrum: [[0, { tilt: 72, lean: 10, npitch: -40, aLf: 92, aRf: 92, aLa: 44, aRa: 44, aLe: 36, aRe: 36, aLr: -30, aRr: -30, lLf: 104, lRf: 92, lLk: 84, lRk: 74, lLn: 6, lRn: -4, lLa: 9, lRa: 9 }]],
  crouch: [[0, { tilt: 46, lean: 34, npitch: -40, aLf: 66, aRf: 66, aLa: 4, aRa: 4, aLe: 26, aRe: 26, lLf: 84, lRf: 74, lLk: 74, lRk: 74, lLn: 18, lRn: 10, lLa: 12, lRa: 12 }]],
  jump: [[0, { tilt: 4, lean: 8, npitch: -30, aLf: 60, aRf: 60, aLe: 60, aRe: 60, aLa: 8, aRa: 8, lLf: 30, lRf: 30, lLk: 50, lRk: 50 }], [.35, { tilt: 0, lean: -4, npitch: -34, aLf: 168, aRf: 168, aLe: 16, aRe: 16, aLa: 8, aRa: 8, lLf: 4, lRf: 4, lLk: 14, lRk: 10, lLn: -30, lRn: -30, air: .95 }], [.6, { tilt: 0, lean: -4, npitch: -24, aLf: 160, aRf: 160, aLe: 24, aRe: 24, aLa: 4, aRa: 4, lLf: 4, lRf: 4, lLk: 14, lRk: 10, lLn: -30, lRn: -30, air: 1.05 }], [1, { tilt: 4, lean: 12, npitch: 0, aLf: 40, aRf: 40, aLe: 86, aRe: 86, aLa: 8, aRa: 8, lLf: 24, lRf: 24, lLk: 40, lRk: 40, lLn: 8, lRn: 8, air: 0 }]],
  lift: [[0, { tilt: 20, lean: 20, npitch: -20, aLf: 60, aRf: 60, aLe: 30, aRe: 30, aLa: 6, aRa: 6, lLf: 60, lRf: 60, lLk: 80, lRk: 80, lLn: 16, lRn: 16, lLa: 12, lRa: 12 }], [.35, { tilt: 0, lean: 0, npitch: -36, aLf: 158, aRf: 158, aLe: 14, aRe: 14, aLa: 6, aRa: 6, lLf: 6, lRf: 6, lLk: 8, lRk: 8, lLn: 4, lRn: 4, lLa: 12, lRa: 12 }], [.65, { tilt: 0, lean: 0, npitch: -36, aLf: 160, aRf: 160, aLe: 12, aRe: 12, aLa: 6, aRa: 6, lLf: 6, lRf: 6, lLk: 8, lRk: 8, lLn: 4, lRn: 4 }], [1, { tilt: 8, lean: 10, npitch: -6, aLf: 50, aRf: 50, aLe: 50, aRe: 50, aLa: 8, aRa: 8, lLf: 24, lRf: 24, lLk: 40, lRk: 40, lLn: 8, lRn: 8 }]],
  throw: [[0, { lean: -8, npitch: -10, aLf: 172, aRf: 172, aLe: 56, aRe: 56, aLa: 6, aRa: 6, aLr: -10, aRr: -10, lLf: 14, lRf: -8, lLk: 12, lRk: 10 }], [.5, { lean: -16, npitch: -8, aLf: 178, aRf: 178, aLe: 84, aRe: 84, aLa: 6, aRa: 6, aLr: -10, aRr: -10, lLf: 18, lRf: -12, lLk: 16, lRk: 14 }], [.7, { lean: 14, npitch: -10, aLf: 130, aRf: 130, aLe: 12, aRe: 12, aLa: 6, aRa: 6, aLr: 0, aRr: 0, lLf: 24, lRf: -14, lLk: 24, lRk: 16 }], [1, { lean: 18, npitch: -10, aLf: 90, aRf: 90, aLe: 14, aRe: 14, aLa: 6, aRa: 6, aLr: 0, aRr: 0, lLf: 24, lRf: -10, lLk: 24, lRk: 20 }]],
  // right-footed strike
  kick: [[0, { tilt: 6, lean: 10, npitch: 24, yaw: -16, lRf: -30, lRk: 60, lRn: -20, lLf: 20, lLk: 20, lLn: 10, aLf: 40, aLa: 70, aRf: -20, aRa: 30, aLe: 14, aRe: 30 }], [.36, { tilt: 2, lean: 10, npitch: 34, yaw: -22, lRf: -34, lRk: 100, lRn: -30, lLf: 18, lLk: 26, lLn: 10, aLf: 30, aLa: 92, aRf: -34, aRa: 34, aLe: 10, aRe: 26 }],
    [.55, { tilt: -6, lean: 20, npitch: 34, yaw: 8, lRf: 34, lRk: 24, lRn: -34, lLf: 8, lLk: 20, lLn: 8, aLf: 40, aLa: 60, aRf: 0, aRa: 40, aLe: 10, aRe: 20 }], [.75, { tilt: -10, lean: 22, npitch: 10, yaw: 24, lRf: 96, lRk: 8, lRn: -26, lLf: 0, lLk: 10, lLn: -14, aLf: 80, aLa: 20, aRf: -30, aRa: 40, aLe: 14, aRe: 16 }], [1, { tilt: 0, lean: 14, npitch: -8, yaw: 10, lRf: 40, lRk: 30, lRn: 0, lLf: 4, lLk: 12, lLn: 4, aLf: 30, aLa: 24, aRf: -6, aRa: 26, aLe: 24, aRe: 24 }]],
  punt: [[0, { npitch: 20, lean: 8, aLf: 50, aRf: 50, aLe: 30, aRe: 30, lRf: -26, lRk: 70, lLf: 22, lLk: 22 }], [.4, { npitch: 28, lean: 8, aLf: 40, aRf: 24, aLe: 20, aRe: 20, aLa: 30, aRa: 30, lRf: -24, lRk: 92, lRn: -30, lLf: 14, lLk: 24 }], [.6, { npitch: 20, lean: 16, tilt: -8, aLf: 60, aRf: -10, aLa: 60, aRa: 46, aLe: 10, aRe: 10, lRf: 62, lRk: 14, lRn: -34, lLf: 4, lLk: 14 }], [.8, { npitch: -10, lean: 18, tilt: -14, aLf: 80, aRf: -30, aLa: 30, aRa: 40, aLe: 10, aRe: 10, lRf: 118, lRk: 6, lRn: -30, lLf: -4, lLk: 8, lLn: -20 }], [1, { npitch: -14, lean: 10, tilt: 0, aLf: 30, aRf: 0, aLa: 20, aRa: 20, aLe: 30, aRe: 30, lRf: 40, lRk: 30, lRn: 0, lLf: 4, lLk: 12, lLn: 2 }]],
  dive: [[0, { tilt: 30, lean: 20, npitch: -40, aLf: 60, aRf: 40, aLe: 40, aRe: 80 }], [.45, { tilt: 78, lean: 0, npitch: -50, aLf: 140, aRf: 120, aLe: 16, aRe: 40, aLa: 12, aRa: 6, lLf: -6, lRf: 6, lLk: 30, lRk: 50, lLn: -30, lRn: -30, air: .45 }], [.75, { tilt: 92, lean: -8, npitch: -46, aLf: 150, aRf: 130, aLe: 10, aRe: 30, aLa: 12, aRa: 6, lLf: -8, lRf: 2, lLk: 30, lRk: 40, lLn: -34, lRn: -34, air: .02 }], [1, { tilt: 92, lean: -10, npitch: -44, aLf: 150, aRf: 130, aLe: 10, aRe: 30, aLa: 12, aRa: 6, lLf: -6, lRf: 2, lLk: 14, lRk: 22, lLn: -34, lRn: -34, air: 0 }]],
  cheer: [[0, { lean: -4, npitch: -16, aLf: 160, aRf: 164, aLa: 26, aRa: 26, aLe: 26, aRe: 22 }], [.5, { lean: -8, npitch: -22, aLf: 172, aRf: 174, aLa: 30, aRa: 30, aLe: 10, aRe: 10 }], [1, { lean: -4, npitch: -16, aLf: 160, aRf: 164, aLa: 26, aRa: 26, aLe: 26, aRe: 22 }]],
  fist: [[0, { aRf: 60, aRa: 20, aRe: 120, npitch: -8 }], [.5, { aRf: 84, aRa: 14, aRe: 104, npitch: -12 }], [1, { aRf: 60, aRa: 20, aRe: 120, npitch: -8 }]],
  fend: [[0, { aLf: 74, aLa: 44, aLe: 10, aLr: 0, lean: 16, twist: 16, aRf: 6, aRa: 13, aRe: 104, aRr: -30 }]],
  anthem: [[0, { lean: 0, npitch: -4, aLa: 12, aRa: 12, aLf: -20, aRf: -20, aLe: 40, aRe: 40, aLr: -70, aRr: -70, lLa: 7, lRa: 7, lLk: 2, lRk: 2, lLf: 0, lRf: 0, lLn: 0, lRn: 0 }]],
};
// what the muscles aim for once a body is in contact (the trunk's angle in space is up to the physics)
export const TONE = {
  carrier: pose({ lean: 34, npitch: 16, lLf: 52, lRf: 34, lLk: 62, lRk: 58, lLa: 6, lRa: 6, aLf: 34, aRf: 30, aLa: 6, aRa: 6, aLe: 96, aRe: 100, aLr: -34, aRr: -34, aLt: -30, aRt: -30 }),
  present: pose({ lean: 12, npitch: 4, twist: 10, lLf: 46, lRf: 26, lLk: 60, lRk: 44, lLa: 4, lRa: 6, aLf: 104, aRf: 112, aLa: 2, aRa: 2, aLe: 22, aRe: 18, aLt: -20, aRt: -20 }),
  tackler: pose({ lean: 6, npitch: -30, nroll: 14, lLf: 34, lRf: -12, lLk: 46, lRk: 24, lLn: -20, lRn: -34, lLa: 8, lRa: 8, aLf: 78, aRf: 78, aLa: 22, aRa: 22, aLe: 48, aRe: 48, aLr: -34, aRr: -34 }),
  dive: pose({ lean: -4, npitch: -30, lLf: 4, lRf: -6, lLk: 26, lRk: 44, lLn: -34, lRn: -34, lLa: 5, lRa: 5, aLf: 140, aRf: 132, aLa: 8, aRa: 6, aLe: 20, aRe: 34, aLr: -10, aRr: -14, aLt: -20, aRt: -20 }),
  spent: pose({ lean: 10, npitch: -16, lLf: 26, lRf: 8, lLk: 44, lRk: 26, lLn: -30, lRn: -34, lLa: 10, lRa: 10, aLf: 70, aRf: 92, aLa: 24, aRa: 20, aLe: 70, aRe: 50, aLr: -20, aRr: -20 }),
};
const compile = keys => { const ks = [...new Set(keys.flatMap(k => Object.keys(k[1])))].map(k => K[k]); return { ks, fr: keys.map(([t, o]) => ({ t, p: pose(o) })) }; };
const CLIPS = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, compile(v)]));
{ const P = CLIPS.passL, m = P.fr.map(f => ({ t: f.t, p: mirror(f.p) })); CLIPS.passR = { ks: compile(A.passL.map(([t, o]) => [t, Object.fromEntries(Object.keys(o).map(k => [k.replace(/^([al])L/, '$1#').replace(/^([al])R/, '$1L').replace('#', 'R'), 1]))])).ks, fr: m }; }
{ const P = CLIPS.fall, D = CLIPS.down; const mk = c => ({ ks: [...new Set([...c.ks, ...c.ks])], fr: c.fr.map(f => ({ t: f.t, p: mirror(f.p) })) }); CLIPS.fallL = mk(P); CLIPS.downL = mk(D); }
export const hasClip = n => n in CLIPS;

/** Actions run through their keys without stopping at each one (monotone-ish cubic), so limbs keep their swing. */
function overlay(out, clip, t, w) {
  const f = clip.fr, n = f.length; let i = 0; while (i < n - 1 && f[i + 1].t <= t) i++;
  if (n === 1 || i >= n - 1) { const p = f[n - 1].p; for (const k of clip.ks) out[k] += (p[k] - out[k]) * w; return; }
  const a = f[i], b = f[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h), u2 = u * u, u3 = u2 * u, z = f[i - 1], c = f[i + 2];
  for (const k of clip.ks) {
    const d = (b.p[k] - a.p[k]) / h, s0 = z ? (a.p[k] - z.p[k]) / (a.t - z.t) : 0, s1 = c ? (c.p[k] - b.p[k]) / (c.t - b.t) : 0, m0 = z && s0 * d > 0 ? 2 * s0 * d / (s0 + d) : 0, m1 = c && s1 * d > 0 ? 2 * s1 * d / (s1 + d) : 0;
    const v = a.p[k] + (3 * u2 - 2 * u3) * (b.p[k] - a.p[k]) + ((u3 - 2 * u2 + u) * m0 + (u3 - u2) * m1) * h; out[k] += (v - out[k]) * w;
  }
}
const ARM = { L: ['aLf', 'aLa', 'aLr', 'aLe'].map(k => K[k]), R: ['aRf', 'aRa', 'aRr', 'aRe'].map(k => K[k]) }, ARMS = [...ARM.L, ...ARM.R];
const MEAN = { aLf: -6, aLa: 16, aLr: 0, aLe: 80, aRf: -6, aRa: 16, aRr: 0, aRe: 80 }, SWAY = { aLf: .16, aLa: .3, aLr: .12, aLe: .1, aRf: .16, aRa: .3, aRr: .12, aRe: .1 };
/** whole actions taken from the recordings: [clip, first second, last second] */
const TAKES = { getup: ['M1 LieToCrouch', 'M2 LieToCrouch'] };

/** Per-player animation memory: recorded movement, the action on top, and a hand-over that carries momentum. */
export class Animator {
  constructor(db, seed = 0) { this.db = db; this.seed = seed; this.mover = new Mover(db, seed); this.cur = new Float32Array(NP); this.tmp = new Float32Array(NP); this.off = new Float32Array(NP); this.vel = new Float32Array(NP); this.was = new Float32Array(NP); this.first = true; this.t = seed * 10; this.yaw = this.pitch = 0; this.key = ''; this.grip = 0; }

  /**
   * s: {vx, vz (speed to his left and forwards), turn, action, at (0..1), carry: 0|1|2|3, ready, tired, lean, look: {yaw, pitch} in degrees}
   */
  update(dt, s) {
    this.t += dt; const P = this.tmp, vx = s.vx || 0, vz = s.vz ?? s.speed ?? 0, v = Math.hypot(vx, vz), M = this.mover, db = this.db;
    M.update(dt, { vx, vz, turn: s.turn, ready: !!s.ready && !s.action, carry: !!s.carry }); db.sample(M.t, P); this.contact = db.contact[Math.floor(M.t)];
    const fast = smooth((v - 4.6) / 4), amp = M.amp + fast * .05; // sprinting: bigger stride, higher heels, more lean than the performers needed
    for (const S of ['L', 'R']) { const f = K[`l${S}f`], k = K[`l${S}k`]; P[f] = 12 + (P[f] - 12) * amp; if (fast) P[k] *= 1 + fast * .12 * clamp((P[k] - 40) / 50); }
    P[K.lean] += fast * 4; P[K.npitch] -= fast * 3; P[K.air] *= 1 + fast * .3; P[K.px] = P[K.pz] = 0;
    const still = 1 - smooth((v - .15) / 1.1);
    if (s.ready && !s.action) { const w = .5 + .25 * still; for (let i = 0; i < NP; i++) P[i] += (READY[i] - P[i]) * w * (ARMS.includes(i) ? 1 : v < 3 ? .75 : .15); }
    else if (s.tired && still > 0 && !s.action) { const idle = this.seed % .3 > .15 ? HIPS : KNEES, w = still * .9; for (let i = 0; i < NP; i++) P[i] += (idle[i] - P[i]) * w; const br = Math.sin(this.t * 3.4); P[K.lean] += br * 1.6 * w; P[K.clavL] += br * 2 * w; P[K.clavR] += br * 2 * w; }
    if (s.lean) { P[K.roll] += s.lean * .6; P[K.side] += s.lean * .15; }
    if (s.carry && !s.action) { // the ball is held, but the shoulders still work with the legs
      const sw = ARMS.map(k => P[k]), c = CLIPS[s.carry === 1 ? 'carry1' : s.carry === 3 ? 'carry1L' : 'carry2']; overlay(P, c, 0, 1); ARMS.forEach((k, i) => { if (c.ks.includes(k)) { const n = NAMES[k]; P[k] += clamp(sw[i] - MEAN[n], -50, 50) * SWAY[n]; } }); if (s.carry === 2) P[K.twist] *= .75; }
    if (s.action && CLIPS[s.action]) {
      const joy = s.action === 'cheer' || s.action === 'fist', r = this.seed; overlay(P, CLIPS[s.action], joy ? (s.at + r) % 1 : s.at, 1);
      if (joy) { P[K.aLf] *= .72 + .3 * ((r * 7) % 1); P[K.aRf] *= .8 + .24 * ((r * 11) % 1); P[K.aLe] += 40 * ((r * 5) % 1); P[K.twist] += Math.sin(this.t * 5 + r * 9) * 9; }
      if (s.action === 'ruck' || s.action === 'scrum') { // legs drive, backs heave
        const a = Math.sin(this.t * 6.1 + r * 40), b = Math.sin(this.t * 4.3 + r * 23), c = Math.sin(this.t * 2.1 + r * 11); P[K.lLf] += a * 7; P[K.lLk] += a * 10; P[K.lRf] -= b * 7; P[K.lRk] -= b * 10; P[K.tilt] += c * 3; P[K.lean] -= c * 3; P[K.roll] += b * 2.5; P[K.twist] += c * 5; P[K.npitch] += a * 4; P[K.lLa] += 6 * r; P[K.lRa] += 6 * (1 - r); }
    }
    if (s.look) { // eyes on the ball: neck first, a little help from the chest
      const k = 1 - Math.exp(-dt * 7), body = P[K.yaw] + P[K.twist]; this.yaw += (clamp(s.look.yaw - body, -72, 72) - this.yaw) * k; this.pitch += (clamp(s.look.pitch, -28, 34) - this.pitch) * k; const w = s.look.w ?? .85;
      P[K.nyaw] += (this.yaw * .86 - P[K.nyaw]) * w; P[K.twist] += this.yaw * .14 * w; P[K.npitch] += (-this.pitch - (P[K.tilt] + P[K.lean]) * .8 - P[K.npitch]) * w;
    }
    // hand-over: any jump between sources becomes an offset that dies away smoothly, keeping the speed of the limbs
    const key = (s.action || '') + '|' + (s.carry || 0) + (s.ready ? 'r' : '') + (s.tired && still > .5 ? 't' : ''), O = this.off, V = this.vel;
    if (this.first) { O.fill(0); V.fill(0); this.first = false; } else if (M.jumped || key !== this.key) for (let i = 0; i < NP; i++) { O[i] = this.cur[i] - P[i]; V[i] = dt > 0 ? clamp((this.cur[i] - this.was[i]) / dt, -500, 500) * .5 : 0; }
    this.key = key; const y = (s.action ? 13 : 9), e = Math.exp(-y * dt); this.was.set(this.cur);
    for (let i = 0; i < NP; i++) { const j = V[i] + O[i] * y; O[i] = e * (O[i] + j * dt); V[i] = e * (V[i] - j * y * dt); this.cur[i] = P[i] + O[i]; }
    this.cur[K.air] = Math.max(0, this.cur[K.air]); for (const S of ['L', 'R']) { const k = K[`l${S}k`]; if (this.cur[k] < 1) this.cur[k] = 1; }
    return this.cur;
  }
}
const NAMES = Object.keys(K);
void TAKES; void FPS;
