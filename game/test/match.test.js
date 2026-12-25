import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT } from '../src/sim/match.js';
import { HALF_W, GOAL, DEAD } from '../src/sim/field.js';
import { teamById } from '../src/data/teams.js';

const make = (o = {}) => new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 3, ...o });
const run = (m, secs, input = NO_INPUT) => { for (let i = 0; i < secs / STEP; i++) m.step(input); };
/** put one player in open play with the ball and everyone else out of the way */
function open(m, no, x, z, team = 0) {
  m.clearActions(); m.setPhase('open'); m.poss = team; const c = m.man(team, no);
  for (const p of m.players) { p.x = -30 + p.no * 4; p.z = p.team === team ? z - m.dir(team) * 25 : z - m.dir(team) * 30; p.vx = p.vz = 0; p.goal = null; p.busy = 0; }
  c.x = x; c.z = z; m.give(c); m.control = team === 0 ? c : null; m.events.length = 0; return c;
}

test('same seed gives the same match, and AI v AI always finishes', () => {
  const play = () => { const m = make({ auto: true, halfSeconds: 40 }); while (!m.over && m.time < 600) m.step(); return m; };
  const a = play(), b = play(); assert.ok(a.over); assert.deepEqual(a.score, b.score); assert.equal(a.time, b.time);
});

test('players and ball stay near the pitch and finite through a full match', () => {
  const m = make({ auto: true, halfSeconds: 60, seed: 11 });
  while (!m.over && m.time < 900) { m.step(); for (const p of m.players) assert.ok(Number.isFinite(p.x + p.z) && Math.abs(p.x) < HALF_W + 9 && Math.abs(p.z) < DEAD + 9, `${m.phase} ${p.x} ${p.z}`); }
  assert.ok(m.over);
});

test('Run goes up the pitch for the user; Left is +x (screen left)', () => {
  const m = make(), c = open(m, 14, 0, -20); run(m, 1, { ...NO_INPUT, run: true }); assert.ok(c.z > -15 && Math.abs(c.x) < .6);
  const x = c.x; run(m, .6, { ...NO_INPUT, run: true, left: true }); assert.ok(c.x > x + 1); const x2 = c.x; run(m, .9, { ...NO_INPUT, run: true, right: true }); assert.ok(c.x < x2 - 1);
});

test('passes go to the chosen side and never forward', () => {
  for (const [key, s] of [['passL', 1], ['passR', -1]]) for (let i = 0; i < 12; i++) {
    const m = make({ seed: 20 + i }), c = open(m, 10, 0, 0), q = m.man(0, 12); q.x = s * 7; q.z = -2 - i * .3; q.vz = i * .7; c.vz = 6;
    m.step({ ...NO_INPUT, run: true, [key]: true }); assert.equal(m.ball.mode, 'pass'); assert.equal(m.ball.to, q); assert.equal(Math.sign(m.ball.vx), s); assert.ok(m.ball.target.z <= c.z, 'forward pass');
  }
});

test('no team-mate behind on that side means no pass', () => {
  const m = make(), c = open(m, 10, 0, 0); m.man(0, 12).x = 6; m.man(0, 12).z = 4; for (const p of m.side(0)) if (p !== c && p.no !== 12) { p.x = 20; p.z = -40; }
  m.step({ ...NO_INPUT, passL: true }); assert.equal(m.ball.held, c);
});

test('crossing the line scores five, then a conversion worth two', () => {
  const m = make(), c = open(m, 14, 5, GOAL - 6); run(m, 2.5, { ...NO_INPUT, run: true }); assert.equal(m.score[0], 5); assert.equal(m.tryScorers[0].name, c.info.last);
  while (m.phase !== 'goalkick') m.step(); while (!m.kick.set) m.step(); while (Math.abs(m.kick.aim) > .05) m.step(); m.step({ ...NO_INPUT, run: true }); run(m, 4); assert.equal(m.score[0], 7);
});

test('a badly timed conversion misses', () => {
  const m = make(); open(m, 14, 30, GOAL - 3); run(m, 1.5, { ...NO_INPUT, run: true }); while (m.phase !== 'goalkick' || !m.kick.set) m.step(); while (Math.abs(m.kick.aim) < .9) m.step(); m.step({ ...NO_INPUT, run: true }); run(m, 5); assert.equal(m.score[0], 5);
});

test('running into touch gives the other side the lineout', () => {
  const m = make(); open(m, 11, HALF_W - 1.5, 0); run(m, 1.2, { ...NO_INPUT, left: true }); assert.equal(m.phase, 'lineout'); assert.equal(m.poss, 1);
});

test('tackle leads to a ruck and then the ball comes back to a scrum-half', () => {
  const m = make({ seed: 5 }), c = open(m, 12, 0, 0), d = m.man(1, 7); d.x = 0; d.z = .9; m.completeTackle(d, c); assert.equal(m.phase, 'tackled'); run(m, 1); assert.equal(m.phase, 'ruck');
  for (let i = 0; i < 600 && m.phase === 'ruck'; i++) m.step(); assert.ok(['base', 'goalkick', 'touchkick', 'open'].includes(m.phase), m.phase);
});

test('a pass in the tackle is an offload', () => {
  const m = make({ seed: 5 }), c = open(m, 12, 0, 0), q = m.man(0, 13), d = m.man(1, 7); q.x = 5; q.z = -2; d.x = 0; d.z = .9; m.completeTackle(d, c); run(m, .1); m.step({ ...NO_INPUT, passL: true }); run(m, .1); assert.equal(m.phase, 'open'); assert.equal(m.ball.to, q); assert.ok(m.events.some(e => e.type === 'offload'));
});

test('on defence the user always controls a free defender and Run closes the runner down', () => {
  const m = make(), c = open(m, 11, 0, 10, 1); for (const p of m.side(0)) { p.z = -15; p.x = p.no * 4 - 32; } m.control = null; run(m, .2, { ...NO_INPUT, run: true }); assert.equal(m.control.team, 0);
  const d0 = Math.hypot(m.control.x - c.x, m.control.z - c.z); run(m, .5, { ...NO_INPUT, run: true }); assert.ok(Math.hypot(m.control.x - c.x, m.control.z - c.z) < d0);
});

test('half-time swaps the kick-off and the match ends after two halves', () => {
  const m = make({ halfSeconds: 5, auto: false }); let g = 0; while (m.phase !== 'halftime' && g++ < 2e4) m.step(); assert.equal(m.phase, 'halftime'); const first = m.firstKick; m.secondHalf(); assert.equal(m.kickTeam, 1 - first); assert.equal(m.half, 2);
  while (!m.over && g++ < 6e4) m.step(); assert.ok(m.over);
});

test('random button mashing never leaves the match stuck', () => {
  for (let seed = 1; seed <= 6; seed++) {
    let r = seed, n = 0, inp = NO_INPUT; const rnd = () => (r = (r * 16807 + 7) % 2147483647) / 2147483647, m = make({ seed, halfSeconds: 60 });
    while (!m.over && m.time < 900) { if (n++ % 14 === 0) inp = { run: rnd() < .8, left: rnd() < .25, right: rnd() < .25, passL: rnd() < .15, passR: rnd() < .15 }; m.step(inp); if (m.phase === 'halftime') m.secondHalf(); assert.ok(m.pt < 60, `seed ${seed} stuck in ${m.phase}`); }
    assert.ok(m.over);
  }
});

test('everyone is in place before the ball is thrown into a lineout', () => {
  const m = make({ auto: true });
  for (const x of [35, -35]) for (const team of [0, 1]) {
    m.startLineout(team, x, 10); while (!m.thrown) m.step();
    for (const p of m.players) if (p.no <= 8) assert.ok(Math.hypot(p.x - p.goal.x, p.z - p.goal.z) < .8, `no. ${p.no} is out of place`);
  }
});

// ---- joystick: x is towards the left touchline, z is up-field, m is how far it is pushed
const stick = (x, z, m = 1) => { const l = Math.hypot(x, z); return { ...NO_INPUT, run: z / l > .35, left: x / l > .42, right: x / l < -.42, stick: { x: x / l, z: z / l, m } }; };
const clear = m => { for (const p of m.side(1)) p.z = -46; };
const carry = (input, secs = 1.2) => { const m = make(), c = open(m, 12, 0, 0); clear(m); run(m, secs, input); return { m, c, x: c.x, z: c.z }; };

test('joystick runs the carrier in exactly the direction it points', () => {
  for (const deg of [0, 20, 45, 80, 130, 180, -30, -60, -110]) {
    const a = deg * Math.PI / 180, { x, z } = carry(stick(Math.sin(a), Math.cos(a))), got = Math.atan2(x, z) * 180 / Math.PI, off = Math.abs(((got - deg + 540) % 360) - 180);
    assert.ok(off < 8, `asked for ${deg}, went ${got.toFixed(0)}`); assert.ok(Math.hypot(x, z) > 3, `${deg}: only ${Math.hypot(x, z).toFixed(1)} m`);
  }
});

test('pushing the joystick further runs faster, and letting go stops', () => {
  const jog = carry(stick(0, 1, .4)), full = carry(stick(0, 1)); assert.ok(jog.z > .8 && full.z > jog.z * 1.6, `${jog.z} ${full.z}`);
  run(full.m, 1.2); assert.ok(Math.hypot(full.c.vx, full.c.vz) < .5);
});

test('a joystick still held from the last carry leaves time to pass from the ruck; a fresh push runs at once', () => {
  const base = held => { const m = make(); open(m, 12, 0, 0); clear(m); m.step(held ? stick(0, 1) : NO_INPUT); m.ball.held = null; m.halfback(0, 0, 0); const up = stick(0, 1); while (m.ball.held !== m.half9) m.step(held ? up : NO_INPUT); return [m, up]; };
  const [a, up] = base(true); run(a, .8, up); assert.equal(a.phase, 'base'); run(a, .8, up); assert.equal(a.phase, 'open');
  const [b] = base(false); run(b, .1); run(b, .5, up); assert.equal(b.phase, 'open');
});

test('only the Kick button takes a kick at goal, never the joystick', () => {
  const m = make(); m.startGoalKick(0, 0, 25, 2); while (!m.kick.set) m.step(); run(m, .3, stick(0, 1)); assert.ok(!m.kick.locked);
  m.step({ ...stick(0, 1), act: true }); assert.ok(m.kick.locked);
});

test('in defence the joystick moves the chosen man, and homes in when pushed at the ball', () => {
  const go = s => { const m = make(), c = open(m, 12, 0, 20, 1); for (const p of m.side(0)) { p.z = -30; } const d = m.man(0, 7); d.x = 6; d.z = 4; m.control = d; m.pickUntil = m.time + 9; for (let i = 0; i < 40; i++) m.step(s); return { d, c }; };
  const away = go(stick(1, 0)); assert.ok(away.d.x > 8, `x ${away.d.x}`); const at = go(stick(-.35, 1)); assert.ok(Math.hypot(at.d.x - at.c.x, at.d.z - at.c.z) < 14);
});
