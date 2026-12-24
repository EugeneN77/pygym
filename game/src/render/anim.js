// Turns simulation state (speed, heading, action) into a pose. Gait curves follow published running kinematics.
import { K, NP, pose, mirror } from './rig.js';

const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

/** periodic Catmull-Rom through [phase, value] keys */
function cyc(keys) {
  const n = keys.length;
  return ph => {
    ph -= Math.floor(ph); let i = n - 1; while (i >= 0 && keys[i][0] > ph) i--;
    const at = k => { const w = Math.floor(k / n), e = keys[((k % n) + n) % n]; return [e[0] + w, e[1]]; };
    const [t0, p0] = at(i - 1), [t1, p1] = at(i), [t2, p2] = at(i + 1), [t3, p3] = at(i + 2);
    const u = (ph - t1) / (t2 - t1), m1 = (p2 - p0) / (t2 - t0) * (t2 - t1), m2 = (p3 - p1) / (t3 - t1) * (t2 - t1), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2;
  };
}
// phase 0 = foot strike
const G = {
  walk: { hip: cyc([[0, 27], [.12, 22], [.3, 4], [.5, -13], [.62, -6], [.75, 17], [.88, 29]]), knee: cyc([[0, 4], [.13, 18], [.4, 5], [.52, 16], [.64, 48], [.74, 60], [.9, 14]]), ank: cyc([[0, 0], [.1, -6], [.42, 11], [.6, -18], [.75, 0], [.9, 2]]) },
  jog: { hip: cyc([[0, 32], [.12, 24], [.34, -8], [.42, -10], [.6, 16], [.76, 44], [.9, 41]]), knee: cyc([[0, 18], [.13, 42], [.34, 20], [.5, 68], [.62, 96], [.76, 74], [.92, 20]]), ank: cyc([[0, 6], [.16, 22], [.36, -24], [.5, -14], [.72, 2], [.9, 6]]) },
  sprint: { hip: cyc([[0, 30], [.1, 18], [.26, -16], [.34, -20], [.52, 26], [.7, 76], [.8, 74], [.92, 46]]), knee: cyc([[0, 24], [.1, 38], [.26, 16], [.42, 92], [.56, 126], [.7, 104], [.84, 42], [.94, 20]]), ank: cyc([[0, 0], [.12, 20], [.28, -30], [.42, -18], [.65, 6], [.88, 8]]) },
};
/** steps per second for a ground speed: longer AND faster strides as speed rises */
export const cadence = v => v < .2 ? 0 : v < 2 ? .75 + v * .22 : 1.19 + (v - 2) * .075; // strides/s

export function locomotion(out, v, ph, dirF = 1) {
  out.fill(0);
  const j = smooth((v - 1.6) / 1.6), s = smooth((v - 4.2) / 4), wW = 1 - j, wJ = j * (1 - s), wS = j * s;
  const amp = clamp(v / 1.3, 0, 1), back = dirF < -.2;
  const p = back ? 1 - ph : ph;
  for (const [S, o] of [['L', 0], ['R', .5]]) {
    const q = p + o, mix = k => G.walk[k](q) * wW + G.jog[k](q) * wJ + G.sprint[k](q) * wS;
    out[K['l' + S + 'f']] = (mix('hip') * amp + (1 - amp) * 8) * (back ? .7 : 1); out[K['l' + S + 'k']] = mix('knee') * amp + (1 - amp) * 12; out[K['l' + S + 'n']] = mix('ank') * amp + (1 - amp) * 4;
    out[K['l' + S + 'a']] = 2 + (1 - s) * 2; out[K['l' + S + 'r']] = 6;
    const sw = Math.cos((q + .02) * Math.PI * 2), A = 16 * wW + 30 * wJ + 50 * wS; // arm swings against its leg
    out[K['a' + S + 'f']] = (-sw * A + 4 * wJ + 6 * wS) * amp; out[K['a' + S + 'a']] = 11 + 5 * wS; out[K['a' + S + 'e']] = 18 * wW + 82 * wJ + 92 * wS - sw * (6 * wW + 12 * wJ + 24 * wS) + (1 - amp) * 6;
    out[K['a' + S + 'r']] = -12 * wJ - 18 * wS; out[K['a' + S + 't']] = -10;
  }
  const c = Math.cos(p * Math.PI * 2);
  out[K.yaw] = c * (4 * wW + 7 * wJ + 10 * wS) * amp * -1; out[K.twist] = c * (8 * wW + 16 * wJ + 24 * wS) * amp; out[K.nyaw] = -(out[K.yaw] + out[K.twist]);
  out[K.roll] = Math.sin(p * Math.PI * 2) * (3 * wW + 5 * wJ + 5 * wS) * amp; out[K.side] = -out[K.roll] * .9;
  out[K.tilt] = 2 + 5 * wJ + 9 * wS; out[K.lean] = 3 + 5 * wJ + 9 * wS; out[K.npitch] = -(3 * wJ + 10 * wS);
  // flight phase after each push-off
  const fl = x => { x -= Math.floor(x); const a = .37 - .08 * s; return x > a && x < .5 ? Math.sin((x - a) / (.5 - a) * Math.PI) : 0; };
  out[K.air] = (fl(p) + fl(p + .5)) * (.03 * wJ + .055 * wS);
  return out;
}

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
  getup: [[0, { tilt: 84, lean: 0, npitch: -20, aLf: 84, aRf: 84, aLa: 16, aRa: 16, aLe: 50, aRe: 50, lLf: 20, lRf: 10, lLk: 40, lRk: 40, lLn: -20, lRn: -20 }], [.45, { tilt: 58, lean: 22, npitch: -20, aLf: 78, aRf: 74, aLa: 12, aRa: 12, aLe: 14, aRe: 14, lLf: 96, lRf: 30, lLk: 104, lRk: 96, lLn: 16, lRn: -20 }], [.8, { tilt: 24, lean: 24, npitch: -12, aLf: 34, aRf: 20, aLa: 14, aRa: 14, aLe: 40, aRe: 40, lLf: 70, lRf: 12, lLk: 76, lRk: 44, lLn: 14, lRn: -14 }], [1, { tilt: 10, lean: 10, npitch: -6, aLf: 10, aRf: 10, aLa: 12, aRa: 12, aLe: 40, aRe: 40, lLf: 24, lRf: 10, lLk: 28, lRk: 18, lLn: 6, lRn: 4 }]],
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
const compile = keys => { const ks = [...new Set(keys.flatMap(k => Object.keys(k[1])))].map(k => K[k]); return { ks, fr: keys.map(([t, o]) => ({ t, p: pose(o) })) }; };
const CLIPS = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, compile(v)]));
{ const P = CLIPS.passL, m = P.fr.map(f => ({ t: f.t, p: mirror(f.p) })); CLIPS.passR = { ks: compile(A.passL.map(([t, o]) => [t, Object.fromEntries(Object.keys(o).map(k => [k.replace(/^([al])L/, '$1#').replace(/^([al])R/, '$1L').replace('#', 'R'), 1]))])).ks, fr: m }; }
{ const P = CLIPS.fall, D = CLIPS.down; const mk = c => ({ ks: [...new Set([...c.ks, ...c.ks])], fr: c.fr.map(f => ({ t: f.t, p: mirror(f.p) })) }); CLIPS.fallL = mk(P); CLIPS.downL = mk(D); }
export const hasClip = n => n in CLIPS;

function overlay(out, clip, t, w) {
  const f = clip.fr; let i = 0; while (i < f.length - 1 && f[i + 1].t <= t) i++;
  const a = f[i], b = f[Math.min(i + 1, f.length - 1)], u = b.t > a.t ? smooth((t - a.t) / (b.t - a.t)) : 0;
  for (const k of clip.ks) { const v = a.p[k] + (b.p[k] - a.p[k]) * u; out[k] += (v - out[k]) * w; }
}

/** Per-player animation memory: gait phase and smooth hand-over between actions. */
export class Animator {
  constructor(seed = 0) { this.ph = seed; this.seed = seed; this.cur = new Float32Array(NP); this.tmp = new Float32Array(NP); this.first = true; this.t = seed * 10; }

  /**
   * s: {speed, fwd (cos of travel vs facing), strafe, action, at (0..1), carry: 0|1|2, ready, tired, lean (turn)}
   */
  update(dt, s) {
    this.t += dt; const P = this.tmp, v = s.speed;
    this.ph = (this.ph + dt * cadence(v)) % 1;
    locomotion(P, v, this.ph, s.fwd);
    const still = 1 - smooth((v - .15) / 1.1);
    if (still > 0) {
      const idle = s.ready ? READY : s.tired ? (this.seed % .3 > .15 ? HIPS : KNEES) : STAND, br = Math.sin(this.t * (s.tired ? 3.4 : 1.9)), sway = Math.sin(this.t * .7 + this.seed * 9);
      for (let i = 0; i < NP; i++) P[i] += (idle[i] - P[i]) * still;
      P[K.lean] += br * 1.1 * still; P[K.clavL] += br * 1.4 * still; P[K.clavR] += br * 1.4 * still; P[K.nyaw] += sway * 9 * still * (s.ready ? .3 : 1); P[K.px] += sway * .012 * still; P[K.roll] += sway * 1.2 * still;
    } else if (s.ready && v < 5) { P[K.tilt] += 6; P[K.aLf] += 14; P[K.aRf] += 14; }
    if (s.lean) { P[K.roll] += s.lean; P[K.side] += s.lean * .25; }
    if (s.strafe) { P[K.lLa] += Math.abs(s.strafe) * 12; P[K.lRa] += Math.abs(s.strafe) * 12; }
    if (s.carry && !s.action) overlay(P, CLIPS[s.carry === 1 ? 'carry1' : s.carry === 3 ? 'carry1L' : 'carry2'], 0, 1);
    if (s.look) P[K.nyaw] += s.look;
    if (s.action && CLIPS[s.action]) overlay(P, CLIPS[s.action], s.at, 1);
    // critically damped blend hides every transition; gait itself stays crisp
    const fast = s.action ? 16 : 14, k = this.first ? 1 : 1 - Math.exp(-dt * (s.action || this.last !== s.action ? fast : 26)); this.first = false; this.last = s.action;
    for (let i = 0; i < NP; i++) this.cur[i] += (P[i] - this.cur[i]) * k;
    return this.cur;
  }
}
