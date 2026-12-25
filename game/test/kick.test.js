// The boot really meets the ball: the finished pose is measured at the moment of the strike, for every kind of kick.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Match, STEP, NO_INPUT } from '../src/sim/match.js';
import { GOAL } from '../src/sim/field.js';
import { teamById } from '../src/data/teams.js';
import { Rig } from '../src/render/rig.js';
import { Animator } from '../src/render/anim.js';
import { MotionDB } from '../src/render/motion.js';
import { kickFeet, LACES, UP, axis, touch } from '../src/render/kick.js';

const file = f => { const b = fs.readFileSync(new URL('../assets/' + f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const db = new MotionDB(file('motion.bin')), bin = file('players.bin'), n = new DataView(bin).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), J = new Float32Array(bin.slice(4 + n + meta.sections.joints[1]), 0, 66);
/** plays the match with one man's body on, from the moment he starts to kick; f(t, rig, kick, match, player) after every step */
function watch(m, p, f, input = NO_INPUT) {
  const sc = p.info.cm / 100 / meta.height, rig = new Rig(Float32Array.from(J, v => v * sc)), an = new Animator(db, .3), mem = {}; let seen = null;
  for (let i = 0; i < 60 * 12; i++) {
    m.step(typeof input === 'function' ? input(m, i) : input); const k = p.kick, sh = Math.sin(p.h), ch = Math.cos(p.h); if (!k && seen) return true; if (k) seen = k; const t = k ? m.time - k.at : 0;
    const P = an.update(STEP, { vx: p.vx * ch - p.vz * sh, vz: p.vx * sh + p.vz * ch, turn: p.turn || 0, kick: k ? { kind: k.kind, foot: k.foot, t, k } : null }); rig.place(P, p.x, p.z, p.h); if (k) { kickFeet(rig, k, t, db, mem); f(t, rig, k, m, p); }
  }
  return !!seen;
}
/** gap between the laces and the skin of the ball (m) with the ball where it is struck */
function gap(rig, k) { const a = k.foot > 0 ? 20 : 16, sc = rig.j[16 * 3 + 1] / .0723, l = rig.point(a, LACES[0], LACES[1] * sc, LACES[2] * sc, {}), c = touch(rig.dir(a, UP), axis(k.kind, k.h)); return Math.hypot(k.c.x + c[0] - l.x, k.c.y + c[1] - l.y, k.c.z + c[2] - l.z); }
const make = (a = 'RSA', b = 'NZL', o = {}) => new Match({ teams: [teamById(a), teamById(b)], seed: 3, ...o });
const KINDS = {
  'goal kick': id => { const m = make(id, id === 'NZL' ? 'RSA' : 'NZL'); m.startGoalKick(0, 9, 24, 3); return [m, m.kicker, m => ({ ...NO_INPUT, act: m.kick?.set && Math.abs(m.kick.aim) < .2 })]; },
  'kick-off': id => { const m = make(id, id === 'NZL' ? 'RSA' : 'NZL', { kickoff: 0 }); return [m, m.kicker]; },
  punt: (id, no = 10, v = 0) => { const m = make(id, id === 'NZL' ? 'RSA' : 'NZL'), c = m.man(0, no); m.clearActions(); m.setPhase('open'); m.poss = 0; for (const p of m.players) { p.x = -30 + p.no * 4; p.z = p.team ? 45 : -30; p.goal = null; } c.x = 0; c.z = 0; c.vz = v; m.give(c); m.control = c; return [m, c, (m, i) => ({ ...NO_INPUT, run: v > 0, act: i > 12 && i < 40 })]; },
};

for (const [name, mk] of Object.entries(KINDS)) test(`${name}: the laces are on the ball at the strike, and the standing foot does not slide`, () => {
  for (const id of ['RSA', 'FRA', 'WAL', 'JPN', 'IRE']) {
    const [m, p, input] = mk(id), st = []; let best = 9, before = 9, ankle; assert.ok(watch(m, p, (t, rig, k) => { const g = gap(rig, k); if (Math.abs(t) < STEP * .6) best = Math.min(best, g); if (t < -.08 && t > -.1) before = Math.min(before, g); const s = (k.foot > 0 ? 16 : 20) * 3; if (t > -.09 && t < .13) st.push([rig.p[s], rig.p[s + 1], rig.p[s + 2]]); }, input), `${id}: no kick`);
    assert.ok(best < .012, `${id} ${name}: boot ${(best * 100).toFixed(1)} cm from the ball`); assert.ok(before > .25, `${id} ${name}: no swing (${before})`);
    for (const a of st) assert.ok(Math.hypot(a[0] - st[0][0], a[2] - st[0][2]) < .02 && Math.abs(a[1] - st[0][1]) < .03, `${id} ${name}: standing foot slides`); void ankle;
  }
});

test('a left-footer kicks with the left, and a punt on the run still meets the ball', () => {
  let b = 9; const [m, p, input] = KINDS.punt('ENG', 13); assert.equal(p.foot, -1); watch(m, p, (t, rig, k) => { if (Math.abs(t) < STEP * .6) b = Math.min(b, gap(rig, k)); }, input); assert.ok(b < .012, `${b}`);
  b = 9; const [m2, p2, i2] = KINDS.punt('NZL', 10, 7); watch(m2, p2, (t, rig, k) => { if (Math.abs(t) < STEP * .6) b = Math.min(b, gap(rig, k)); }, i2); assert.ok(b < .02, `${b}`);
});
void GOAL;
