// Converts motion-capture recordings (ACCAD Open Motion Project, BVH) into the game's anatomical pose vectors.
//   node tools/build_motion.mjs <folder with Male1_bvh and Male2_bvh> game/assets/motion.bin
// Output: uint32 header length, JSON header, int16 pose frames (1/100 degree or 1/10 mm), int16 features (1/1000).
import fs from 'node:fs';
import path from 'node:path';
import { K, NP, NB, Rig, BONE as B } from '../game/src/render/rig.js';

const [src, out] = process.argv.slice(2), FPS = 30, D = Math.PI / 180;
// name, first and last second (0 = whole clip), tag
const W = 'walk', L = 'loco', R = 'ready', I = 'idle', C = 'carry', A = 'act';
const LIST = [
  ['Male1_A1_Stand', I], ['Male1_A2_Sway', I], ['Male1_A4_LookAround', I], ['Male2_A1_Stand', I], ['Male2_A2_Sway', I, 0, 12], ['Male2_A4_LookAround', I, 0, 14],
  ...['B1_StandToWalk', 'B2_WalkToStand', 'B3_Walk', 'B4_StandToWalkBack', 'B5_WalkBackToStand', 'B6_WalkBackwards', 'B7_WalkBackTurnForward', 'B8_WalkBackToForward', 'B9_WalkToTurnLeft90', 'B10_WalkTurnLeft45', 'B11_WalkTurnLeft135', 'B12_WalkTurnRight90', 'B14_WalkTurnRight135', 'B15_WalkTurnAround', 'B16_WalkTrunChange', 'B22_SideStepLeft', 'B23_SideStepRight'].map(n => ['Male1_' + n, W]),
  ...['C01_StandToRun', 'C02_RunToStand', 'C03_Run', 'C04_RunToWalk', 'C05_WalkToRun', 'C06_StandToRunBack', 'C07_RunBack', 'C08_RunBackToStand', 'C09_RunBackTurnRunForward', 'C10_RunBackStopRunForward', 'C11_RunTurnLeft90', 'C12_RunTurnLeft45', 'C13_RunTurnLeft135', 'C14_RunTurnRight90', 'C15_RunTurnRight45', 'C16_RunTurnRight135', 'C17_RunTurnAround', 'C18_RunTurnChangeDirection', 'C24_QuickSideStepLeft', 'C25_QuickSideStepRight'].map(n => ['Male1_' + n, L]),
  ['Male1_C22_RunWithBox', C], ['Male2_C22_RunWithBox', C],
  ...['B1_StandToWalk', 'B2_WalkToStand', 'B3_Walk', 'B4_StandToWalkBackwards', 'B5_WalkBackwards', 'B6_WalkBackwardsToStand', 'B7_WalkBackwardsTurnForward', 'B8_WalkBackwardsStopForward', 'B9_WalkTurnLeft90', 'B11_WalkTurnLeft135', 'B12_WalkTurnRight90', 'B13_WalkTurnRight135', 'B15_WalkTurnAround', 'B22_SideStepLeft', 'B23_SideStepRight'].map(n => ['Male2_' + n, W]),
  ...['C1_StandToRun', 'C2_RunToStand', 'C3_Run', 'C4_RunToWalk', 'C5_WalkToRun', 'C6_StandToRunBackwards', 'C7_RunBackwards', 'C8_RunBackwardsToStand', 'C9_RunBackwardsTurnRunForward', 'C10_RunBackwardsStopRunForward', 'C11_RunTurnLeft90', 'C12_RunTurnLeft45', 'C13_RunTurnLeft135', 'C14_RunTurnRight90', 'C15_RunTurnRight45', 'C16_RunTurnRight135', 'C16_RunTurnAround', 'C17_RunChangeDirection', 'C24_QuickSidestepLeft', 'C25_QuickSidestepRight'].map(n => ['Male2_' + n, L]),
  ...['D3_RunToReady', 'D6_ReadyToRun', 'E3_Advance', 'E4_QuickAdvance', 'E5_Retreat', 'E6_QuickRetreat', 'E7_SuperFastAdvance', 'E8_Bounce', 'E9_SideStepLeft', 'E10_SideStepRight', 'E1_TurnAroundRight', 'E2_TurnAroundLeft'].map(n => ['Male2_' + n, R]),
  // one-off actions, played on demand
  ['Male1_A10_LieToCrouch', A], ['Male2_A10_LieToCrouch', A], ['Male1_C27_CrouchToRun', A], ['Male2_C27_CrouchToRun', A], ['Male1_C20_Run2Jump2Walk', A], ['Male1_C21_RunToPickupBox', A], ['Male2_D9_Victory1', A], ['Male2_D10_Victory2', A], ['Male2_G2_FrontKick', A], ['Male1_A8_CrouchToLie', A], ['Male2_A8_CrouchToLie', A], ['Male2_E19_DodgeLeft', A], ['Male2_E20_DodgeRight', A],
];

// ------------------------------------------------------------ small linear algebra (matrices are rows)
const mul = (a, b) => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])), tr = a => [0, 1, 2].map(i => a.map(r => r[i])), ap = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const RX = d => { const c = Math.cos(d * D), s = Math.sin(d * D); return [[1, 0, 0], [0, c, -s], [0, s, c]]; }, RY = d => { const c = Math.cos(d * D), s = Math.sin(d * D); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }, RZ = d => { const c = Math.cos(d * D), s = Math.sin(d * D); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b), deg = r => r / D, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const yxz = m => ({ y: deg(Math.atan2(m[0][2], m[2][2])), x: deg(Math.asin(clamp(-m[1][2], -1, 1))), z: deg(Math.atan2(m[1][0], m[1][1])) }); // R = Ry Rx Rz

function readBVH(file) {
  const [head, motion] = fs.readFileSync(file, 'utf8').split('MOTION'), t = head.trim().split(/\s+/), names = [], parent = [], off = [], ch = [], st = []; let end = false, i = 0;
  while (i < t.length) {
    const k = t[i];
    if (k === 'ROOT' || k === 'JOINT') { names.push(t[i + 1]); parent.push(st.length ? st.at(-1) : -1); off.push(null); ch.push([]); i += 2; } else if (k === 'End') { end = true; i += 2; }
    else if (k === '{') { st.push(end ? -9 : names.length - 1); i++; } else if (k === '}') { if (st.pop() === -9) end = false; i++; }
    else if (k === 'OFFSET') { if (!end) off[st.at(-1)] = t.slice(i + 1, i + 4).map(Number); i += 4; } else if (k === 'CHANNELS') { const n = +t[i + 1]; ch[st.at(-1)] = t.slice(i + 2, i + 2 + n); i += 2 + n; } else i++;
  }
  const lines = motion.trim().split('\n'), dt = +lines[1].split(':')[1], step = Math.round(1 / dt / FPS), rows = lines.slice(2).filter(l => l.trim()).filter((_, k) => k % step === 0).map(l => l.trim().split(/\s+/).map(Number));
  const frames = rows.map(r => {
    let c = 0; const W = {}, P = {};
    names.forEach((n, j) => { let T = off[j].slice(), Q = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (const k of ch[j]) { const v = r[c++]; if (k.endsWith('position')) T['XYZ'.indexOf(k[0])] = v; else Q = mul(Q, k[0] === 'X' ? RX(v) : k[0] === 'Y' ? RY(v) : RZ(v)); }
      const p = names[parent[j]]; W[n] = p ? mul(W[p], Q) : Q; P[n] = p ? ap(W[p], T).map((v, k) => v + P[p][k]) : T; });
    for (const k in P) P[k] = P[k].map(v => v / 100); return { W, P };
  });
  return frames;
}
const gauss = (a, sec) => { const s = sec * FPS, r = Math.ceil(s * 2.5); return a.map((_, i) => { let w = 0, v = 0; for (let k = -r; k <= r; k++) { const j = clamp(i + k, 0, a.length - 1), g = Math.exp(-k * k / (2 * s * s)); w += g; v += g * a[j]; } return v / w; }); };
const unwrap = a => { for (let i = 1; i < a.length; i++) { while (a[i] - a[i - 1] > 180) a[i] -= 360; while (a[i] - a[i - 1] < -180) a[i] += 360; } return a; };
const facing = f => { const h = sub(f.P.LeftUpLeg, f.P.RightUpLeg), s = sub(f.P.LeftArm, f.P.RightArm), a = nrm([h[0], 0, h[2]]), b = nrm([s[0], 0, s[2]]); return deg(Math.atan2(-(a[2] * .6 + b[2] * .4), a[0] * .6 + b[0] * .4)); }; // left = +x when facing +z

// ------------------------------------------------------------ calibration: how each performer stands
const LIMB = { u: ['Arm', 'ForeArm'], f: ['ForeArm', 'Hand'], t: ['UpLeg', 'Leg'], k: ['Leg', 'Foot'] }, SIDE = { L: 'Left', R: 'Right' };
function calibrate(who) {
  const f = readBVH(path.join(src, `${who}_bvh`, `${who}_A1_Stand.bvh`))[40], H = RY(facing(f)), cal = { ref: {}, hinge: {}, y: {} };
  for (const n of ['Hips', 'Spine1', 'Head']) cal.ref[n] = mul(tr(f.W[n]), H);
  for (const s of ['L', 'R']) {
    cal.y[s] = [f.P[SIDE[s] + 'Foot'][1], f.P[SIDE[s] + 'ToeBase'][1]]; const c = sub(f.P[SIDE[s] + 'Arm'], f.P[SIDE[s] + 'Shoulder']); cal['clav' + s] = deg(Math.atan2(c[1], Math.hypot(c[0], c[2])));
    // average hinge axis of elbow and knee, in the frame of the upper bone, from frames where the joint is clearly bent
    for (const [up, lo, clips, sg] of [['u', 'f', ['C3_Run', 'C03_Run', 'C05_WalkToRun', 'C5_WalkToRun'], -1], ['t', 'k', ['C3_Run', 'C03_Run', 'A7_Crouch'], 1]]) {
      let sum = [0, 0, 0]; const [a, b] = LIMB[up], c2 = LIMB[lo][1];
      for (const cl of clips) { const p = path.join(src, `${who}_bvh`, `${who}_${cl}.bvh`); if (!fs.existsSync(p)) continue; for (const g of readBVH(p)) { const x = cross(nrm(sub(g.P[SIDE[s] + b], g.P[SIDE[s] + a])), nrm(sub(g.P[SIDE[s] + c2], g.P[SIDE[s] + b]))); if (len(x) > .6) sum = ap(tr(g.W[SIDE[s] + a]), x.map(v => v * sg)).map((v, k) => v + sum[k]); } }
      cal.hinge[up + s] = nrm(sum);
    }
    cal.foot = cal.foot || {};
  }
  cal.leg = f.P.Hips[1]; return cal;
}

const basis = (dir, x0) => { const y = dir.map(v => -v), x = nrm(sub(x0, y.map(v => v * dot(x0, y)))), z = cross(x, y); return tr([x, y, z]); }; // canonical limb: hangs down -y, bends about x
const limb = (C, sg) => { const d = ap(C, [0, -1, 0]), a = Math.asin(clamp(sg * d[0], -1, 1)), f = Math.atan2(d[2], -d[1]), q = mul(tr(mul(RX(-deg(f)), RZ(sg * deg(a)))), C); return { f: deg(f), a: deg(a), r: sg * deg(Math.atan2(-q[2][0], q[0][0])) }; };

function convert(frames, cal) {
  const F = frames.length, P = Array.from({ length: F }, () => new Float32Array(NP)), raw = {}, put = (k, i, v) => { (raw[k] ||= new Array(F))[i] = v; };
  const yaw = gauss(unwrap(frames.map(facing)), .16), rx = gauss(frames.map(f => f.P.Hips[0]), .1), rz = gauss(frames.map(f => f.P.Hips[2]), .1);
  frames.forEach((f, i) => {
    const Hi = RY(-yaw[i]), hips = mul(f.W.Hips, cal.ref.Hips), chest = mul(f.W.Spine1, cal.ref.Spine1), head = mul(f.W.Head, cal.ref.Head);
    let e = yxz(mul(Hi, hips)); put('yaw', i, e.y); put('tilt', i, e.x); put('roll', i, e.z);
    e = yxz(mul(tr(hips), chest)); put('twist', i, e.y); put('lean', i, e.x); put('side', i, e.z);
    e = yxz(mul(tr(chest), head)); put('nyaw', i, e.y); put('npitch', i, e.x); put('nroll', i, e.z);
    const lp = ap(Hi, sub(f.P.Hips, [rx[i], 0, rz[i]])); put('px', i, lp[0]); put('pz', i, lp[2]);
    for (const s of ['L', 'R']) {
      const S = SIDE[s], sg = s === 'L' ? 1 : -1, c = ap(tr(chest), sub(f.P[S + 'Arm'], f.P[S + 'Shoulder'])), cl = clamp(deg(Math.atan2(c[1], Math.hypot(c[0], c[2]))) - cal['clav' + s], -25, 40); put('clav' + s, i, cl);
      const pair = (up, lo, sgn, parent, keys) => {
        const [a, b] = LIMB[up], c2 = LIMB[lo][1], d1 = nrm(sub(f.P[S + b], f.P[S + a])), d2 = nrm(sub(f.P[S + c2], f.P[S + b])), x = cross(d1, d2).map(v => v * sgn), avg = ap(f.W[S + a], cal.hinge[up + s]), w = ss(.25, .6, len(x));
        const hx = nrm(nrm(x).map((v, k) => v * w + avg[k] * (1 - w))), C = basis(d1, dot(hx, avg) < -.3 ? avg : hx), l = limb(mul(tr(parent), C), sg), flex = deg(Math.acos(clamp(dot(d1, d2), -1, 1))); put(keys[0], i, l.f); put(keys[1], i, l.a); put(keys[2], i, l.r); put(keys[3], i, flex); return { C, d2, hx: nrm(tr(C)[0]) };
      };
      const clavM = mul(chest, RZ(sg * cl)), arm = pair('u', 'f', -1, clavM, [`a${s}f`, `a${s}a`, `a${s}r`, `a${s}e`]);
      const hw = f.W[S + 'Hand'], u = tr(hw)[2], d2 = arm.d2, up = nrm(sub(u, d2.map(v => v * dot(u, d2)))), ref = arm.hx, y2 = cross(d2, ref); put(`t${s}`, i, deg(Math.atan2(dot(up, y2), dot(up, ref))));
      const leg = pair('t', 'k', 1, hips, [`l${s}f`, `l${s}a`, `l${s}r`, `l${s}k`]), Ck = basis(leg.d2, leg.hx), ft = ap(tr(Ck), nrm(sub(f.P[S + 'ToeBase'], f.P[S + 'Foot']))); put(`l${s}n`, i, deg(Math.atan2(ft[1], ft[2])));
    }
  });
  for (const k in raw) if (k in K) { if (!/^(p[xyz])$/.test(k)) unwrap(raw[k]); for (let i = 0; i < F; i++) P[i][K[k]] = raw[k][i]; }
  for (const s of ['L', 'R']) { unwrap(raw['t' + s]); const m = [...raw['t' + s]].sort((a, b) => a - b)[F >> 1]; for (let i = 0; i < F; i++) P[i][K[`a${s}t`]] = -8 + clamp((raw['t' + s][i] - m) * (s === 'L' ? 1 : -1), -45, 45) * .6; }
  return { P, yaw, rx, rz };
}

// ------------------------------------------------------------ run
const bin = fs.readFileSync(path.join(path.dirname(out), 'players.bin')), hn = bin.readUInt32LE(0), meta = JSON.parse(bin.subarray(4, 4 + hn)), js = meta.sections.joints, joints = new Float32Array(new Uint8Array(bin.subarray(4 + hn + js[1], 4 + hn + js[1] + js[2] * 4)).buffer);
const rig = new Rig(joints), bones = new Float32Array(NB * 3 * 4), cals = { Male1: calibrate('Male1'), Male2: calibrate('Male2') };
// ankle angle and toes: the standing frame counts as flat on the ground
for (const who in cals) { const c = cals[who], f = convert(readBVH(path.join(src, `${who}_bvh`, `${who}_A1_Stand.bvh`)), c).P[40]; c.foot = { L: f[K.lLn] - 2, R: f[K.lRn] - 2 }; }
const clips = [], poses = [], feats = [];
for (const [name, tag, a = 0, b = 0] of LIST) {
  const who = name.slice(0, 5), cal = cals[who], file = path.join(src, `${who}_bvh`, name + '.bvh'); if (!fs.existsSync(file)) { console.warn('missing', name); continue; }
  let fr = readBVH(file); if (b) fr = fr.slice(a * FPS, b * FPS); const { P, yaw, rx, rz } = convert(fr, cal), F = fr.length, ft = [];
  P.forEach((p, i) => {
    for (const s of ['L', 'R']) { const k = K[`l${s}n`]; let n = p[k] - cal.foot[s]; while (n > 180) n -= 360; while (n < -180) n += 360; p[k] = clamp(n < 0 ? n / .85 : n, -62, 40); }
    // height above the ground, for the airborne part of running and jumping
    const low = Math.min(...['L', 'R'].flatMap(s => [fr[i].P[SIDE[s] + 'Foot'][1] - cal.y[s][0], fr[i].P[SIDE[s] + 'ToeBase'][1] - cal.y[s][1]])); p[K.air] = fr[i].P.Hips[1] < .55 ? 0 : Math.max(0, low - .012); p[K.py] = 0;
    rig.solve(p, 0, 0, 0, bones, 0); const j = rig.p, at = q => [j[q * 3], j[q * 3 + 1], j[q * 3 + 2]]; ft.push([at(B.aL), at(B.aR), at(B.bL), at(B.bR)]);
  });
  const ofs = poses.length, world = i => q => { const c = Math.cos(yaw[i] * D), s = Math.sin(yaw[i] * D); return [q[0] * c + q[2] * s + rx[i], q[1], -q[0] * s + q[2] * c + rz[i]]; }, local = (i, v) => { const c = Math.cos(yaw[i] * D), s = Math.sin(yaw[i] * D); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; };
  const WF = ft.map((f, i) => f.map(world(i))), idx = i => clamp(i, 0, F - 1), vel = (g, i) => { const a = idx(i - 1), b = idx(i + 1); return g(b).map((v, k) => (v - g(a)[k]) / ((b - a) / FPS)); }, root = i => { if (i < F) return [rx[i], 0, rz[i]]; const n = i - F + 1, m = Math.max(0, F - 4); return [rx[F - 1] + (rx[F - 1] - rx[m]) / (F - 1 - m) * n, 0, rz[F - 1] + (rz[F - 1] - rz[m]) / (F - 1 - m) * n]; };
  for (let i = 0; i < F; i++) {
    const x = [...ft[i][0], ...ft[i][1], ...local(i, vel(k => WF[k][0], i)), ...local(i, vel(k => WF[k][1], i))], hv = local(i, vel(root, i)); x.push(hv[0], hv[2]);
    for (const n of [6, 12, 18]) { const t = local(i, sub(root(i + n), root(i))); x.push(t[0], t[2]); } for (const n of [6, 12, 18]) { const d = (yaw[idx(i + n)] - yaw[i]) * D; x.push(Math.sin(d), Math.cos(d)); }
    const con = s => { const v = vel(k => WF[k][2 + s], i), w = vel(k => WF[k][s], i), h = Math.min(ft[i][s][1] - .078, ft[i][2 + s][1] - .032); return h < .035 && Math.min(Math.hypot(v[0], v[2]), Math.hypot(w[0], w[2])) < .9 ? 1 : 0; }; x.push(con(0), con(1)); feats.push(x);
  }
  poses.push(...P); clips.push({ n: name.replace(/^Male(\d)_\w+?_/, 'M$1 '), tag, o: ofs, f: F });
}
const n = poses.length, NF = feats[0].length, pb = new Int16Array(n * NP), fb = new Int16Array(n * NF), mm = new Set([K.px, K.py, K.pz, K.air]);
poses.forEach((p, i) => p.forEach((v, k) => { pb[i * NP + k] = clamp(Math.round(v * (mm.has(k) ? 10000 : 100)), -32767, 32767); })); feats.forEach((x, i) => x.forEach((v, k) => { fb[i * NF + k] = clamp(Math.round(v * 1000), -32767, 32767); }));
let h = Buffer.from(JSON.stringify({ fps: FPS, n, np: NP, nf: NF, clips })); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const hl = Buffer.alloc(4); hl.writeUInt32LE(h.length);
fs.writeFileSync(out, Buffer.concat([hl, h, Buffer.from(pb.buffer), Buffer.from(fb.buffer)]));
const sp = clips.map(c => { let m = 0; for (let i = c.o; i < c.o + c.f; i++) m = Math.max(m, Math.hypot(feats[i][12], feats[i][13])); return `${c.n} ${(c.f / FPS).toFixed(1)}s ${m.toFixed(1)}`; });
console.log(`${clips.length} clips, ${n} frames (${(n / FPS).toFixed(0)} s), ${fs.statSync(out).size} bytes`); if (process.env.V) console.log(sp.join('\n'));
const rng = K => { let lo = 1e9, hi = -1e9; poses.forEach((p, i) => { lo = Math.min(lo, p[K]); hi = Math.max(hi, p[K]); }); return `${lo.toFixed(0)}..${hi.toFixed(0)}`; }; console.log(Object.entries(K).map(([k, i]) => k + ' ' + rng(i)).join(' | '));
