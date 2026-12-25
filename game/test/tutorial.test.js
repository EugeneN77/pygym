import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT } from '../src/sim/match.js';
import { Tutorial, LESSONS } from '../src/sim/tutorial.js';
import { teamById } from '../src/data/teams.js';

const start = (seed = 5) => new Tutorial(new Match({ teams: [teamById('RSA'), teamById('NZL')], seed }));
const point = (dx, dz) => { const l = Math.hypot(dx, dz) || 1, x = dx / l, z = dz / l; return { ...NO_INPUT, stick: { x, z, m: 1 }, run: z > .35, left: x > .42, right: x < -.42 }; };
const tap = T => Math.floor(T.time * 8) % 2 === 0;
/** what a sensible beginner does in each lesson */
const pupil = {
  run: (m) => m.mark && m.control ? point(m.mark.x - m.control.x, m.mark.z - m.control.z) : NO_INPUT,
  pass: (m, T) => ({ ...NO_INPUT, [T.stage ? 'passR' : 'passL']: T.t > .5 && T.t < .6 }),
  score: (m) => { const c = m.ball.held; if (!c || c.team) return NO_INPUT; const f = m.man(1, 15), near = Math.hypot(f.x - c.x, f.z - c.z) < 4.5 && f.z > c.z; return { ...point(0, 1), passL: near && !!m.targets()[0] }; },
  offload: (m) => m.phase === 'open' && !m.tackle ? point(m.man(1, 7).x - m.man(0, 12).x, 9) : { ...NO_INPUT, passL: !!m.offers()?.[0] && m.pt > .15 },
  kick: (m, T) => { if (!m.mark || T.t < .5) return NO_INPUT; const c = m.ball.held, D = m.mark; if (!c) return NO_INPUT; const o = T.stage ? { ...NO_INPUT, left: true } : { ...NO_INPUT }; o.act = !m.aim || Math.hypot(m.aim.x - D.x, m.aim.z - D.z) > D.r * .6; return o; },
  goal: (m) => ({ ...NO_INPUT, act: !!m.kick?.set && Math.abs(m.kick.aim) < .2 }),
  tackle: (m) => { const c = m.ball.held, p = m.control; return c && p && c !== p ? point(c.x - p.x, c.z - p.z) : NO_INPUT; },
  intercept: (m) => ({ ...NO_INPUT, act: !!m.action()?.hot }),
  counter: (m, T) => ({ ...NO_INPUT, act: tap(T) }),
  scrum: (m, T) => ({ ...NO_INPUT, act: tap(T) }),
  lineout: (m, T) => { const L = m.lineout, to = T.stage ? (L.watch + 1) % 3 : L.call; if (T.held || !m.tell || L.at && T.stage) return NO_INPUT; if (L.pick !== to && !(T.stage && L.pick !== L.watch)) return tap(T) ? { ...NO_INPUT, [m.lineout.pods[0][to].x > m.control.x ? 'left' : 'right']: true } : NO_INPUT; return { ...NO_INPUT, act: !!m.action()?.hot }; },
};

test('a beginner who does what each lesson says gets through the whole tutorial', () => {
  assert.deepEqual(LESSONS.map(l => l.id), Object.keys(pupil));
  for (let seed = 1; seed <= 6; seed++) { const T = start(seed), seen = new Set(); let rest = 0;
    for (let i = 0; i < 240 / STEP && !T.finished; i++) { const id = T.lesson.id; seen.add(id); rest = T.t < .45 || T.result ? 1 : 0; T.step(rest ? NO_INPUT : pupil[id](T.m, T)); T.m.events.length = 0; }
    assert.ok(T.finished, `seed ${seed} stuck in "${T.lesson.id}" (${T.note})`); assert.equal(seen.size, LESSONS.length); assert.ok(T.tries <= 5, `seed ${seed}: ${T.tries} retries`); }
});

test('nothing passes by itself: without input no lesson is ever completed', () => {
  LESSONS.forEach((l, i) => { const T = start(); T.begin(i); for (let k = 0; k < 25 / STEP; k++) { T.step(NO_INPUT); T.m.events.length = 0; } assert.equal(T.i, i, l.id); assert.ok(!T.finished); });
});

test('mistakes explain themselves and start the lesson again', () => {
  const at = id => { const T = start(); T.begin(LESSONS.findIndex(l => l.id === id)); return T; }, go = (T, f, s = 12) => { for (let k = 0; k < s / STEP && !T.result; k++) T.step(T.t < .45 ? NO_INPUT : f(T.m, T)); return T.result; };
  let T = at('pass'); assert.equal(go(T, () => ({ ...NO_INPUT, passR: true })), 'again'); assert.match(T.note, /left/i);
  T = at('offload'); assert.equal(go(T, m => m.tackle ? NO_INPUT : point(0, 1)), 'again'); assert.match(T.note, /too late/i); T = at('offload'); assert.equal(go(T, (m, T) => T.t < 1 ? point(0, 1) : { ...NO_INPUT, passL: true }), 'again'); assert.match(T.note, /too early/i);
  T = at('kick'); assert.equal(go(T, (m, T) => ({ ...NO_INPUT, act: T.t < .5 })), 'again'); assert.match(T.note, /longer/i);
  T = at('intercept'); assert.equal(go(T, () => ({ ...NO_INPUT, act: true })), 'again'); assert.match(T.note, /early/i);
  for (let k = 0; k < 4 / STEP && T.result; k++) T.step(NO_INPUT); assert.equal(T.lesson.id, 'intercept'); assert.equal(T.result, null); assert.equal(T.tries, 1);
});

test('Skip moves on, and skipping the last lesson ends the tutorial', () => { const T = start(); for (let i = 0; i < LESSONS.length; i++) { assert.equal(T.i, i); assert.ok(T.text(true).length > 10 && T.text(false).length > 10); T.skip(); } assert.ok(T.finished); });

test('the aimed kick can be hit with any reasonable push up and left, joystick or keys', () => {
  for (const deg of [20, 28, 36, 45, 'keys']) { const T = start(); T.begin(LESSONS.findIndex(l => l.id === 'kick')); T.stage = 1; T.scene(); const a = deg * Math.PI / 180, dir = deg === 'keys' ? { ...NO_INPUT, left: true, run: true } : point(Math.sin(a), Math.cos(a));
    for (let k = 0; k < 8 / STEP && !T.result; k++) { const m = T.m, k1 = m.aim; T.step(T.t < .4 ? NO_INPUT : { ...dir, act: T.t > .6 && !(k1 && Math.hypot(k1.x - m.mark.x, k1.z - m.mark.z) < m.mark.r * .8) }); } assert.equal(T.result, 'done', `${deg}: ${T.note}`); }
});
