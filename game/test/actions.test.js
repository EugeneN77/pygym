// Kick from hand, Intercept, Counter and the four levels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT, DIFFICULTY } from '../src/sim/match.js';
import { GOAL, dist } from '../src/sim/field.js';
import { teamById } from '../src/data/teams.js';

const ACT = { ...NO_INPUT, act: true }, make = (o = {}) => new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 3, ...o });
const run = (m, secs, input = NO_INPUT) => { for (let i = 0; i < secs / STEP; i++) m.step(input); };
const until = (m, f, secs = 12, input = NO_INPUT) => { for (let i = 0; i < secs / STEP; i++) { if (f(m)) return true; m.step(typeof input === 'function' ? input(m, i) : input); } return !!f(m); };
function open(m, no, x, z, team = 0) {
  m.clearActions(); m.setPhase('open'); m.poss = team; const c = m.man(team, no);
  for (const p of m.players) { p.x = -30 + p.no * 4; p.z = p.team === team ? z - m.dir(team) * 22 : z + m.dir(team) * 45; p.vx = p.vz = 0; p.goal = null; p.busy = 0; }
  c.x = x; c.z = z; m.give(c); m.control = team === 0 ? c : null; m.events.length = 0; return c;
}
const stick = (x, z) => ({ stick: { x, z, m: 1 }, run: z > .35, left: x > .42, right: x < -.42 });
/** he lets go of the button, swings, and the boot meets the ball a moment later */
const struck = (m, extra = {}) => assert.ok(until(m, () => m.ball.mode === 'kick', .6, { ...NO_INPUT, ...extra }), 'no kick');
/** hold Kick for a while, let go, and report where the ring was and where the ball came down */
function kick(m, hold, extra = {}) { run(m, .4); let ring; run(m, hold, { ...ACT, ...extra }); ring = m.aim && { x: m.aim.x, z: m.aim.z }; struck(m, extra); return { ring, land: m.ball.land }; }

test('holding Kick longer kicks further, and the ball lands where the ring showed', () => {
  const at = h => { const m = make(), c = open(m, 10, 0, -20), z = c.z, k = kick(m, h); assert.ok(dist(k.ring, k.land) < 1.5); for (const p of m.side(1)) p.busy = 99; until(m, () => m.ball.mode !== 'kick'); assert.ok(dist(m.ball, k.land) < 1.6, `landed ${m.ball.x} ${m.ball.z}`); return k.land.z - z; };
  const tap = at(.05), mid = at(.6), full = at(1.3); assert.ok(tap > 10 && tap < 18, `${tap}`); assert.ok(mid > tap + 8 && full > mid + 8, `${tap} ${mid} ${full}`); assert.ok(full < 52);
});

test('the joystick or the arrows aim the kick', () => {
  const x = e => { const m = make(); open(m, 10, 0, -20); return kick(m, .7, e).land.x; };
  assert.ok(Math.abs(x({})) < 1); assert.ok(x({ left: true }) > 5); assert.ok(x({ right: true }) < -5); assert.ok(x(stick(.7, .7)) > 10); assert.ok(x(stick(-.7, .7)) < -10);
});

test('after a kick the user chases it with an onside man, and can win a chip back', () => {
  let won = 0; for (let s = 0; s < 8; s++) { const m = make({ seed: 40 + s }), c = open(m, 10, 0, 0); c.vz = 7; run(m, .4, { ...NO_INPUT, run: true }); m.step({ ...ACT, run: true }); struck(m, { run: true }); m.man(0, 13).z = 12; m.step({ ...NO_INPUT, run: true }); assert.equal(m.control?.team, 0); assert.notEqual(m.control.no, 13, 'offside'); 
    until(m, () => m.ball.held, 4, { ...NO_INPUT, run: true }); if (m.ball.held?.team === 0) won++; } assert.ok(won >= 5, `won ${won}`);
});

test('kicking straight into touch: back to where it was kicked, unless kicked from your own 22', () => {
  const go = z => { const m = make(); const c = open(m, 10, 28, z), k = kick(m, .75, stick(.8, .6)); assert.ok(k.land.x > 35); const kz = c.z; until(m, () => m.phase === 'lineout', 6); return { m, kz }; };
  const a = go(0); assert.equal(a.m.phase, 'lineout'); assert.equal(a.m.poss, 1); assert.ok(Math.abs(a.m.spot.z - a.kz) < 2, `${a.m.spot.z} ${a.kz}`);
  const b = go(-38); assert.equal(b.m.poss, 1); assert.ok(b.m.spot.z > b.kz + 6);
});

test('50:22: a kick from your own half that bounces out in their 22 earns the throw', () => {
  const m = make(); open(m, 10, 20, -8); run(m, .4); m.step(ACT); struck(m); const b = m.ball; Object.assign(b, { mode: 'loose', x: 34.8, z: 36, y: .2, vx: 6, vy: 0, vz: 1 }); for (const p of m.players) p.busy = 9; until(m, () => m.phase === 'lineout', 3); assert.equal(m.phase, 'lineout'); assert.equal(m.poss, 0); assert.ok(m.spot.z > 28);
});

test('a kick that rolls dead brings play back for a scrum to the other side', () => {
  const m = make(); open(m, 10, 0, 8); run(m, .4); m.step(ACT); struck(m); const kz = m.ball.kick.z; Object.assign(m.ball, { mode: 'loose', x: 0, z: 58, y: .2, vx: 0, vy: 0, vz: 12 }); for (const p of m.players) p.busy = 9; until(m, () => m.phase === 'scrum', 3); assert.equal(m.poss, 1); assert.ok(Math.abs(m.spot.z - kz) < 2);
});

test('being tackled while winding up loses the kick', () => {
  const m = make(), c = open(m, 10, 0, 0); run(m, .5); run(m, .3, ACT); assert.ok(m.aim); m.completeTackle(m.man(1, 7), c); assert.ok(!m.aim); run(m, .2); assert.notEqual(m.ball.mode, 'kick');
});

/** their 10 runs with a man outside him; our 13 stands off the passing lane */
function passing(m, near = true) { const c = open(m, 10, 0, 14, 1), q = m.man(1, 12), d = m.man(0, 13); q.x = -10; q.z = 16.5; q.vz = -5; c.vz = -5; for (const p of m.side(0)) { p.z = -45; } if (near) { d.x = -5; d.z = 7.5; } m.control = d; m.pickUntil = m.time + 9; m.tell = { from: c, s: -1, to: q, at: m.time + m.diff.tell }; return { c, q, d }; }

test('Intercept lights up before a pass he can reach, and pressing it then takes the ball', () => {
  let got = 0, not = 0; for (let s = 0; s < 20; s++) for (const press of [true, false]) { const m = make({ seed: 60 + s, difficulty: 'easy' }), { d } = passing(m); m.step(); assert.equal(m.action().id, 'intercept'); assert.ok(m.action().hot, 'should be lit');
    if (press) m.step(ACT); until(m, () => m.ball.held && m.ball.held !== m.man(1, 10), 1.5); const w = m.ball.held?.team === 0; if (press) { got += w; if (w) { assert.equal(m.ball.held, d); assert.equal(m.control, d); assert.equal(m.action().id, 'kick'); } } else not += w; }
  assert.ok(got >= 14, `pressed: ${got} of 20`); assert.ok(not <= 6, `not pressed: ${not} of 20`);
});

test('Intercept stays dark when nobody can get there, and a wild guess takes the man out of the defence', () => {
  const m = make(), { d } = passing(m, false); m.step(); assert.ok(!m.action().hot);
  const n = make(), c = open(n, 10, 0, 14, 1); for (const p of n.side(0)) p.z = -45; const g = n.man(0, 13); g.x = -4; g.z = 8; n.control = g; n.pickUntil = n.time + 9; n.script = () => {}; n.step(); n.step(ACT); run(n, .8); assert.ok(c.immune[g.id] > n.time, 'should be beaten for a moment'); assert.ok(d);
});

const ruck = (level, taps, seed) => { const m = make({ seed, difficulty: level }), c = open(m, 12, 0, 5, 1); for (const p of m.side(0)) { p.z = -3; p.x = -28 + p.no * 3.6; } for (const p of m.side(1)) if (p !== c) { p.z = 9; p.x = -28 + p.no * 3.6; } m.completeTackle(m.man(0, 7), c); assert.equal(m.action().id, 'counter'); let n = 0; for (let i = 0; i < 400 && ['tackled', 'ruck'].includes(m.phase); i++) m.step(i % 14 < 5 && n < taps * 14 ? (n++, ACT) : NO_INPUT); return m; };
test('tapping Counter wins rucks: more on Easy than on Expert, hardly ever without tapping', () => {
  const rate = (l, t) => { let w = 0; for (let s = 0; s < 120; s++) { const m = ruck(l, t, 200 + s); if (m.phase === 'base' && m.poss === 0) w++; } return w / 120; };
  const none = rate('medium', 0), easy = rate('easy', 9), med = rate('medium', 9), exp = rate('expert', 9); assert.ok(none < .15, `none ${none}`); assert.ok(easy > med && med > exp && exp > none, `${easy} ${med} ${exp} ${none}`); assert.ok(easy < .6);
});

test('still tapping Counter when the ball is won does not kick it straight away', () => {
  for (let s = 0; s < 60; s++) { const m = ruck('easy', 9, 400 + s); if (m.phase !== 'base' || m.poss !== 0) continue; for (let i = 0; i < 40; i++) m.step(i % 12 < 5 ? ACT : NO_INPUT); assert.ok(!m.aim && m.ball.mode !== 'kick'); return; } assert.fail('never won');
});

test('four levels, each harder than the last', () => {
  const l = ['easy', 'medium', 'hard', 'expert'].map(k => DIFFICULTY[k]); assert.equal(Object.keys(DIFFICULTY).length, 4);
  for (let i = 1; i < 4; i++) { for (const k of ['speed', 'tackle', 'rush', 'pass']) assert.ok(l[i][k] > l[i - 1][k], k); for (const k of ['userTackle', 'tell', 'pick', 'counter']) assert.ok(l[i][k] < l[i - 1][k], k); }
});

test('the action button names what it does in every phase', () => {
  const m = make(); open(m, 10, 0, 0); run(m, .5); assert.equal(m.action().id, 'kick'); m.startScrum(0, 0, 0); assert.equal(m.action().id, 'push'); m.startGoalKick(0, 0, 20, 3); until(m, () => m.kick.set); assert.equal(m.action().id, 'goal'); m.startGoalKick(1, 0, -20, 3); assert.equal(m.action(), null);
  open(m, 10, 0, 0, 1); assert.equal(m.action().id, 'intercept'); assert.equal(make({ auto: true }).action(), null); assert.ok(GOAL);
});

test('Kick pressed right after a catch still works if it is held', () => {
  const m = make(); open(m, 10, 0, -20); m.step(); run(m, .6, ACT); assert.ok(m.aim, 'not winding up'); struck(m);
});
