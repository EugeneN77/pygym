// The body of a man kicking. A recorded run-up brings him to the ball; from the last stride on the limbs follow keys timed
// from the strike (t = 0), the standing foot is pinned to the grass and the kicking leg is solved so that the laces meet the ball.
import { K, NP, pose, mirror } from './rig.js';
import { compile, overlay } from './keys.js';
import { runUp } from '../sim/kick.js';

const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const HOLD = { aLf: 34, aRf: 34, aLa: 2, aRa: 2, aLe: 46, aRe: 46, aLr: -22, aRr: -22, aLt: -20, aRt: -20 }, OUT = { aLt: 0, aRt: 0 };
// keys are for a right-footed man: tilt/lean forwards, yaw/twist to his left, roll/side to his right
const KEYS = {
  // off the tee: long last stride, left foot beside the ball, right hip held back, arm out, body leaning away; then hip, knee and boot come through in turn
  place: [
    [-.30, { tilt: 8, roll: 0, yaw: -8, lean: 10, side: 0, twist: 6, npitch: 14, nyaw: 4, lLf: 52, lLa: 2, lLr: 6, lLk: 56, lLn: 10, lRf: -14, lRa: 4, lRr: 6, lRk: 22, lRn: -30, aLf: 16, aLa: 40, aLr: 0, aLe: 26, aRf: 14, aRa: 24, aRr: 0, aRe: 48, ...OUT }],
    [-.19, { tilt: 0, roll: -5, yaw: -22, lean: 7, side: -3, twist: 18, npitch: 26, nyaw: 4, lLf: 46, lLa: 2, lLr: 4, lLk: 22, lLn: 10, lRf: -26, lRa: 8, lRr: 8, lRk: 58, lRn: -30, aLf: 0, aLa: 84, aLe: 14, aRf: 20, aRa: 26, aRe: 44 }],
    [-.10, { tilt: -6, roll: -10, yaw: -28, lean: 8, side: -6, twist: 24, npitch: 32, nyaw: 4, lLf: 34, lLa: 4, lLr: 4, lLk: 24, lLn: 6, lRf: -24, lRa: 8, lRr: 10, lRk: 100, lRn: -34, aLf: -8, aLa: 102, aLe: 10, aRf: 14, aRa: 28, aRe: 40 }],
    [-.045, { tilt: -8, roll: -15, yaw: -14, lean: 12, side: -7, twist: 16, npitch: 34, nyaw: 2, lLf: 28, lLa: 5, lLr: 4, lLk: 32, lLn: 12, lRf: 6, lRa: 8, lRr: 8, lRk: 96, lRn: -38, aLf: 4, aLa: 100, aLe: 10, aRf: 2, aRa: 34, aRe: 36 }],
    [0, { tilt: -10, roll: -18, yaw: 2, lean: 17, side: -6, twist: 4, npitch: 32, nyaw: 0, lLf: 22, lLa: 7, lLr: 4, lLk: 32, lLn: 12, lRf: 30, lRa: 4, lRr: 4, lRk: 52, lRn: -40, aLf: 30, aLa: 84, aLe: 12, aRf: -14, aRa: 40, aRe: 30 }],
    [.05, { tilt: -12, roll: -17, yaw: 14, lean: 21, side: -5, twist: -8, npitch: 28, nyaw: 0, lLf: 12, lLa: 7, lLk: 24, lLn: 6, lRf: 62, lRa: 0, lRr: 0, lRk: 18, lRn: -40, aLf: 52, aLa: 62, aLe: 16, aRf: -26, aRa: 44, aRe: 24 }],
    [.13, { tilt: -13, roll: -12, yaw: 26, lean: 25, side: -2, twist: -20, npitch: 18, nyaw: -4, lLf: 0, lLa: 5, lLk: 12, lLn: -10, lRf: 92, lRa: -9, lRr: -4, lRk: 8, lRn: -36, aLf: 66, aLa: 34, aLe: 24, aRf: -34, aRa: 44, aRe: 22 }],
    [.26, { tilt: -6, roll: -5, yaw: 26, lean: 19, side: 0, twist: -18, npitch: 2, nyaw: -6, lLf: 0, lLa: 0, lLk: 16, lLn: -22, lRf: 72, lRa: -12, lRr: -4, lRk: 24, lRn: -18, aLf: 44, aLa: 24, aLe: 34, aRf: -18, aRa: 36, aRe: 32, air: .04 }],
    [.42, { tilt: 5, roll: 0, yaw: 10, lean: 12, side: 0, twist: -8, npitch: -6, nyaw: 0, lLf: -8, lLa: 2, lLk: 34, lLn: -22, lRf: 30, lRa: 0, lRr: 4, lRk: 22, lRn: 4, aLf: 16, aLa: 18, aLe: 40, aRf: 0, aRa: 24, aRe: 44, air: 0 }],
    [.58, { tilt: 5, roll: 0, yaw: 0, lean: 8, side: 0, twist: 0, npitch: -4, nyaw: 0, lLf: 14, lLa: 3, lLr: 6, lLk: 40, lLn: 0, lRf: 4, lRa: 3, lRr: 6, lRk: 14, lRn: 6, aLf: 4, aLa: 12, aLe: 40, aRf: 6, aRa: 14, aRe: 44, air: 0 }]],
  // from the hands: the ball is laid on the boot, the leg swings straight up through it
  punt: [
    [-.36, { npitch: 20, lean: 12, twist: 0, side: 0, roll: 0, ...HOLD }],
    [-.24, { tilt: 4, roll: 0, yaw: -10, lean: 12, side: 0, twist: 8, npitch: 28, nyaw: 0, ...HOLD, aLf: 40, aRf: 42, aLe: 34, aRe: 34, lLf: 46, lLa: 2, lLr: 4, lLk: 30, lLn: 10, lRf: -20, lRa: 3, lRr: 4, lRk: 44, lRn: -30 }],
    [-.16, { tilt: 0, roll: -2, yaw: -16, lean: 12, side: -2, twist: 14, npitch: 32, aLf: 44, aLa: 26, aLe: 28, aLr: -8, aRf: 48, aRa: 6, aRe: 24, aRr: -12, aLt: 0, aRt: 0, lLf: 40, lLa: 2, lLr: 4, lLk: 20, lLn: 8, lRf: -26, lRa: 4, lRr: 4, lRk: 78, lRn: -34 }],
    [-.09, { tilt: -5, roll: -4, yaw: -14, lean: 13, side: -3, twist: 14, npitch: 34, aLf: 40, aLa: 54, aLe: 20, aLr: 0, aRf: 34, aRa: 18, aRe: 24, aRr: 0, lLf: 28, lLa: 0, lLk: 20, lLn: 4, lRf: -8, lRa: 5, lRr: 3, lRk: 96, lRn: -40 }],
    [-.04, { tilt: -9, roll: -6, yaw: -4, lean: 16, side: -3, twist: 6, npitch: 32, aLf: 44, aLa: 72, aLe: 16, aRf: 10, aRa: 28, aRe: 24, lLf: 18, lLa: -1, lLk: 20, lLn: 6, lRf: 26, lRa: 0, lRr: 2, lRk: 74, lRn: -42 }],
    [0, { tilt: -12, roll: -7, yaw: 6, lean: 19, side: -2, twist: -4, npitch: 28, aLf: 54, aLa: 70, aLe: 14, aRf: -8, aRa: 34, aRe: 24, lLf: 10, lLa: 3, lLk: 18, lLn: 4, lRf: 52, lRa: -4, lRr: 0, lRk: 34, lRn: -42 }],
    [.05, { tilt: -15, roll: -7, yaw: 14, lean: 22, side: -1, twist: -12, npitch: 20, aLf: 68, aLa: 54, aLe: 12, aRf: -24, aRa: 40, aRe: 22, lLf: 2, lLa: -2, lLk: 12, lLn: -4, lRf: 88, lRa: -4, lRr: 0, lRk: 10, lRn: -40 }],
    [.13, { tilt: -18, roll: -5, yaw: 20, lean: 24, side: 0, twist: -20, npitch: 2, aLf: 84, aLa: 28, aLe: 14, aRf: -36, aRa: 40, aRe: 20, lLf: -8, lLa: -1, lLk: 6, lLn: -20, lRf: 124, lRa: -7, lRr: 0, lRk: 6, lRn: -36 }],
    [.26, { tilt: -8, roll: -2, yaw: 14, lean: 18, side: 0, twist: -14, npitch: -8, aLf: 50, aLa: 22, aLe: 28, aRf: -20, aRa: 34, aRe: 30, lLf: -4, lLa: 0, lLk: 14, lLn: -24, lRf: 86, lRa: -4, lRr: 0, lRk: 30, lRn: -14, air: .03 }],
    [.42, { tilt: 4, roll: 0, yaw: 4, lean: 12, side: 0, twist: -4, npitch: -8, aLf: 16, aLa: 16, aLe: 44, aRf: 0, aRa: 20, aRe: 48, lLf: -10, lLa: 1, lLk: 30, lLn: -24, lRf: 34, lRa: 0, lRr: 4, lRk: 26, lRn: 4, air: 0 }],
    [.58, { tilt: 5, roll: 0, yaw: 0, lean: 8, side: 0, twist: 0, npitch: -4, aLf: 4, aLa: 12, aLe: 44, aRf: 6, aRa: 14, aRe: 48, lLf: 14, lLa: 3, lLk: 40, lLn: 0, lRf: 4, lRa: 3, lRk: 14, lRn: 6, air: 0 }]],
};
// a drop kick: let go early, follow the ball down with the eyes, then the same swing as off the tee but straighter and lower
KEYS.drop = [[-1.4, { npitch: 6, lean: 8, ...HOLD }], [-.62, { npitch: 20, lean: 12, twist: 0, ...HOLD }], [-.42, { npitch: 30, lean: 16, twist: 0, ...HOLD, aLf: 40, aRf: 42, aLe: 30, aRe: 30 }], [-.32, { tilt: 8, roll: 0, yaw: -6, lean: 16, side: 0, twist: 6, npitch: 34, nyaw: 0, aLf: 42, aLa: 24, aLr: -8, aLe: 26, aRf: 42, aRa: 10, aRr: -12, aRe: 28, ...OUT, lLf: 50, lLa: 2, lLr: 6, lLk: 56, lLn: 10, lRf: -14, lRa: 4, lRr: 6, lRk: 22, lRn: -30 }],
  ...KEYS.place.slice(1).map(([t, o]) => [t, { ...o, roll: (o.roll || 0) * .55, side: (o.side || 0) * .6, yaw: (o.yaw || 0) * .7, twist: (o.twist || 0) * .8, lRa: (o.lRa || 0) * .6, lean: o.lean + (t < .1 ? 5 : 0), npitch: o.npitch + (t < .06 ? 4 : 0) }])];

const flip = c => ({ ks: [...new Set(c.ks.map(k => K[NAMES[k].replace(/^([al]|clav)([LR])/, (_, a, s) => a + (s === 'L' ? 'R' : 'L'))]))], fr: c.fr.map(f => ({ t: f.t, p: mirror(f.p) })) });
const NAMES = Object.keys(K), CLIPS = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => { const c = compile(v); return [k, { 1: c, '-1': flip(c) }]; }));
const LEGS = NAMES.map(n => /^l[LR]|^air|^tilt|^yaw|^roll/.test(n)), LAND = 2.67; // seconds into the recorded run at which the strike comes: his left foot lands a tenth before
const B = new Float32Array(NP);

/** Fills P with his pose t seconds from the strike. P comes in as his ordinary running pose, used again as the kick dies away. standing: he has no run-up at all, and these feet are on the ground. Returns which feet are down. */
export function kickPose(P, db, kind, t, foot = 1, standing = -1) {
  const c = CLIPS[kind][foot], end = kind === 'place' ? .60 : .58, on = kind === 'punt' ? smooth((t + .33) / .13) : smooth((t + .34) / .12), off = 1 - smooth((t - .36) / (end - .36)); let contact = 0;
  if (standing >= 0) contact = t < -.26 ? standing : 0;
  else if (t < 0) { const k = db.byName['M1 StandToRun' + (foot < 0 ? ' mirrored' : '')], f = k.a + (LAND + t) * 30; db.sample(f, P); P[K.px] = P[K.pz] = 0; if (t < -.26) contact = db.contact[Math.floor(f)]; }
  B.set(P); overlay(B, c, Math.max(t, c.fr[0].t), 1); const legs = on * off, top = (kind === 'place' ? on : 1) * off;
  for (let i = 0; i < NP; i++) P[i] += (B[i] - P[i]) * (LEGS[i] ? legs : top); return contact;
}

// ------------------------------------------------------------ feet and ball
export const LACES = [0, .008, .085], UP = [0, .96, .28]; // where the ball is struck, from the ankle of an upright 1.75 m man, and the way the laces face
const R = .096, L = .145;
/** the ball as an ellipsoid with its long axis along a: from its centre to where a boot whose laces face n touches it */
export function touch(n, a) { const c = n[0] * a[0] + n[1] * a[1] + n[2] * a[2], h = Math.hypot(R * Math.sqrt(Math.max(0, 1 - c * c)), L * c); return n.map((v, i) => -(R * R * (v - a[i] * c) + L * L * c * a[i]) / h); }
/** which way the ball points as it is struck */
export function axis(kind, h) { return kind === 'punt' ? [Math.sin(h) * .94, -.34, Math.cos(h) * .94] : kind === 'drop' ? [-Math.sin(h) * .2, .98, -Math.cos(h) * .2] : [-Math.sin(h) * .16, .987, -Math.cos(h) * .16]; }

const S = pose(), O = {};
/** Move the finished pose P (already placed by the rig) so that the standing foot is pinned and the laces reach the ball at t = 0. k is the kick, h where he faces. */
export function kickFeet(rig, k, t, db, mem) {
  const f = k.foot, st = f > 0 ? 14 : 18, kt = f > 0 ? 18 : 14, p = rig.p, sa = (st + 2) * 3, ka = (kt + 2) * 3, sc = rig.j[16 * 3 + 1] / .0723;
  const pin = smooth((t + .2) / .1) * (1 - smooth((t - .15) / .13));
  if (pin > 0) { const y = rig.j[16 * 3 + 1]; rig.raise((y - p[sa + 1]) * pin); rig.flat(st + 2, k.h + f * .12, pin); rig.reach(st, p[sa] + (k.plant.x - p[sa]) * pin, p[sa + 1] + (y - p[sa + 1]) * pin, p[sa + 2] + (k.plant.z - p[sa + 2]) * pin); }
  const w = t < 0 ? smooth((t + .1) / .1) : 1 - smooth(t / .12); if (w <= 0) return;
  if (!mem.D || mem.k !== k) { // how far the keys alone would miss the ball: worked out once, with him standing where he will strike
    const me = rig.save(), h = k.run ? runUp({ ...k, run: k.way }, 0).h : k.h; S.fill(0); kickPose(S, db, k.kind, 0, f); rig.place(S, k.hip.x, k.hip.z, h); rig.raise(rig.j[16 * 3 + 1] - p[sa + 1]);
    const n = rig.dir(kt + 2, UP), lace = rig.point(kt + 2, LACES[0], LACES[1] * sc, LACES[2] * sc, O), c = touch(n, axis(k.kind, k.h)); mem.k = k; mem.D = [k.c.x + c[0] - lace.x, k.c.y + c[1] - lace.y, k.c.z + c[2] - lace.z]; rig.load(me);
  }
  const D = mem.D; rig.reach(kt, p[ka] + D[0] * w, Math.max(p[ka + 1] + D[1] * w, .1), p[ka + 2] + D[2] * w);
}
