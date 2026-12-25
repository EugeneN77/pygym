// Offloads: the ball can be moved on while a man is being tackled, not once he is on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT, GROUND } from '../src/sim/match.js';
import { TEAMS, teamById } from '../src/data/teams.js';

const P = o => ({ ...NO_INPUT, ...o });
/** a man of side t is hit at the middle of the pitch, with a team-mate on his left (his 13) and his right (his 11); they come with him */
const hit = (seed = 5, t = 0, o = {}) => {
  const m = new Match({ teams: [teamById('RSA'), teamById('NZL')], seed, ...o }), d = m.dir(t); m.clearActions(); m.setPhase('open'); m.banner = null; m.shapeAt = 1e9;
  for (const p of m.players) { p.x = (p.team ? 1 : -1) * 30; p.z = (p.team ? 1 : -1) * 30 + p.no; p.vx = p.vz = 0; p.goal = p.lane = null; p.busy = 0; }
  const c = m.man(t, 12), put = (p, x, z, v) => { p.x = x; p.z = z; p.vz = v; }; put(c, 0, 0, d * 6); put(m.man(t, 13), 4 * d, -2 * d, d * 6); put(m.man(t, 11), -4 * d, -2 * d, d * 6); m.man(t, 13).lane = { dx: 4 * d, back: 2, w: 'back' }; m.man(t, 11).lane = { dx: -4 * d, back: 2, w: 'back' };
  m.give(c); m.poss = m.shapeTeam = t; m.control = t ? null : c; const q = m.man(1 - t, 7); put(q, 0, d * .9, 0); m.completeTackle(q, c); assert.equal(m.phase, 'tackled'); return { m, c };
};
const run = (m, s, i = NO_INPUT) => { for (let k = 0; k < Math.round(s / STEP); k++) m.step(i); };
const press = (m, k) => { m.step(P({ [k]: true })); m.step(); };

test('from the moment of contact until he is down, either pass button offloads to the man on that side', () => {
  for (const at of [.02, .2, .4, GROUND - .06]) for (const [k, no, sg] of [['passL', 13, 1], ['passR', 11, -1]]) {
    const { m, c } = hit(); run(m, at); assert.deepEqual(m.offers(), [true, true]); press(m, k); run(m, .15); assert.equal(m.phase, 'open', `${k} at ${at}`); assert.equal(m.ball.mode, 'pass'); assert.equal(m.ball.to.no, no); assert.ok(m.ball.vx * sg > 0); assert.ok(m.ball.target.z <= c.z + .01, 'forward');
    assert.equal(m.control.no, no); assert.equal(m.banner.text, 'Offload!'); for (let i = 0; i < 60 && m.ball.mode === 'pass'; i++) m.step(); assert.equal(m.ball.held?.no, no); assert.ok(c.busy > 0, 'he still goes to ground');
  }
});

test('once the tackle is completed it is too late: he keeps the ball and a ruck forms', () => {
  const { m, c } = hit(); run(m, GROUND + .03); assert.equal(m.phase, 'tackled'); assert.deepEqual(m.offers(), [false, false]); assert.deepEqual(m.targets(), [null, null]); press(m, 'passL'); assert.equal(m.ball.held, c); assert.equal(m.banner.sub, 'Too late to offload'); run(m, .6); assert.equal(m.phase, 'ruck'); assert.equal(m.offers()?.some(Boolean), false); press(m, 'passR'); assert.equal(m.phase, 'ruck');
});

test('the names of the men he can reach are shown only while he can still do it', () => {
  const { m } = hit(); m.step(); assert.deepEqual(m.targets().map(p => p?.no), [13, 11]); assert.deepEqual(m.offers(), [true, true]); run(m, GROUND); assert.deepEqual(m.targets(), [null, null]); m.setPhase('open'); assert.equal(m.offers(), null);
});

test('an offload is a short ball: nobody far away, nobody in front', () => {
  for (const [x, z] of [[14, -2], [4, 3], [4, -9]]) { const { m, c } = hit(), q = m.man(0, 13); q.lane = null; q.x = x; q.z = z; q.vz = 0; assert.equal(m.offers()[0], false, `${x} ${z}`); press(m, 'passL'); run(m, .2); assert.equal(m.ball.held, c); assert.equal(m.phase, 'tackled'); }
});

test('pressed a touch before support arrives, it goes as soon as he is there', () => {
  const { m } = hit(), q = m.man(0, 13); q.z = -7.4; q.vz = 8; assert.equal(m.offers()[0], false); press(m, 'passL'); run(m, .5); assert.equal(m.phase, 'open'); assert.equal(m.ball.to?.no ?? m.ball.held.no, 13);
});

test('good hands lose fewer offloads than poor ones, and most of them stick', () => {
  const lost = s => { let n = 0; for (let i = 1; i <= 300; i++) { const { m, c } = hit(i); c.skill = m.man(0, 13).skill = s; press(m, 'passL'); run(m, .12); for (let k = 0; k < 90 && m.phase === 'open' && m.ball.held?.no !== 13; k++) m.step(); if (m.ball.held?.no !== 13 || m.phase !== 'open') n++; } return n / 300; };
  const good = lost(.9), poor = lost(.5); assert.ok(good < poor, `${good} ${poor}`); assert.ok(good < .08 && poor > .03 && poor < .2, `${good} ${poor}`);
});

test('the other side offloads too: now and then, warned of by a mark, never from the ground', () => {
  let n = 0, all = 0; for (let s = 1; s <= 200; s++) { const { m } = hit(s, 1); let warned = 0, seen = false; all++; while (m.phase === 'tackled') { if (m.tell) { warned += STEP; seen = true; } m.step(); } if (m.phase === 'open') { n++; assert.ok(seen && warned > .15, `warned ${warned}`); assert.equal(m.ball.from, 1); } } assert.ok(n / all > .02 && n / all < .3, `${n}/${all}`);
  let off = 0, tk = 0; for (let s = 1; s <= 6; s++) { const m = new Match({ teams: [TEAMS[s], TEAMS[s + 5]], seed: s, auto: true, halfSeconds: 200 }); let T = null; while (!m.over && m.time < 1200) { m.step(); if (m.tackle && m.tackle !== T) { T = m.tackle; tk++; } for (const e of m.events) if (e.type === 'offload') off++; m.events.length = 0; } } assert.ok(off / tk > .01 && off / tk < .15, `${off}/${tk}`);
});

test('no offload from a man who is already in touch or over the try line: it is a lineout or a try', () => {
  let { m, c } = hit(); c.x = 35.2; c.vx = c.vz = 0; for (const n of [13, 11]) { m.man(0, n).lane = null; m.man(0, n).x = c.x + (n === 13 ? 3 : -3); } assert.deepEqual(m.offers(), [false, false]); press(m, 'passR'); run(m, .15); assert.equal(m.ball.held, c); run(m, 1); assert.equal(m.phase, 'lineout');
  ({ m, c } = hit()); for (const p of [c, m.man(0, 13), m.man(0, 11), m.tackle.d]) p.z += 50.6; assert.deepEqual(m.offers(), [false, false]); press(m, 'passL'); run(m, .15); assert.equal(m.ball.held, c); assert.notEqual(m.banner?.sub, 'Too late to offload'); run(m, 1); assert.equal(m.phase, 'try');
});
