// A restart is a fresh start: nobody kicks until all thirty men are back in their places and standing still.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT } from '../src/sim/match.js';
import { GOAL, dist } from '../src/sim/field.js';
import { TEAMS, teamById } from '../src/data/teams.js';

const speed = p => Math.hypot(p.vx, p.vz);
/** men who are away from their place, or still moving */
const adrift = (m, k) => m.players.filter(p => p !== k && p.goal && (dist(p, p.goal) > .6 || speed(p) > .6));
/** the user's winger scores under the posts and the conversion goes over (or wide) */
function score(good = true) {
  const m = new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 3 }), c = m.man(0, 14); m.clearActions(); m.setPhase('open'); m.poss = 0; for (const p of m.players) { p.x = -30 + p.no * 4; p.z = p.team ? 20 : 22; p.vx = p.vz = 0; p.goal = null; p.busy = 0; } c.x = 4; c.z = GOAL - 4; m.give(c); m.control = c;
  for (let i = 0; i < 60 * 40 && !(m.phase === 'goalkick' && m.kick.set); i++) m.step({ ...NO_INPUT, run: m.phase === 'open' }); assert.equal(m.phase, 'goalkick'); assert.equal(m.score[0], 5);
  for (let i = 0; i < 600 && (good ? Math.abs(m.kick.aim) > .1 : Math.abs(m.kick.aim) < .95); i++) m.step(); m.step({ ...NO_INPUT, act: true }); return m;
}

test('after a try and conversion both teams line up as at the start of the match before the other side kicks off', () => {
  for (const good of [true, false]) {
    const m = score(good), first = new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 5, kickoff: 1 }); for (let i = 0; i < 60 * 20 && m.phase !== 'kickoff'; i++) m.step(); assert.equal(m.phase, 'kickoff'); assert.equal(m.score[0], good ? 7 : 5); assert.equal(m.kickTeam, 1, 'the side that conceded kicks off');
    for (let i = 0; i < 60 * 20 && !m.kicker.kick; i++) m.step(); assert.ok(m.kicker.kick, 'never kicked off'); assert.deepEqual(adrift(m, m.kicker).map(p => p.info.last), []);
    for (const p of m.players) if (p !== m.kicker) { const q = first.players[p.id]; assert.ok(dist(p, q) < .8, `${p.info.last} is not at his starting place`); assert.ok(p.z * m.dir(p.team) < 0, `${p.info.last} is in the wrong half`); if (p.team === 0) assert.ok(Math.abs(p.z) >= 10, 'less than ten metres back'); }
    assert.ok(m.pt > 3, 'no breather'); for (let i = 0; i < 120 && m.phase === 'kickoff'; i++) m.step(); assert.equal(m.ball.mode, 'kick'); assert.ok(m.players.filter(p => p.team === 0).every(p => p.z < -8));
  }
});

test('after the conversion the teams walk back, they do not race', () => {
  const m = score(); for (let i = 0; i < 900 && !m.kick.done; i++) m.step(); for (let i = 0; i < 60; i++) m.step(); assert.equal(m.phase, 'goalkick'); let top = 0, moving = 0; for (let i = 0; i < 60; i++) { m.step(); if (m.phase === 'goalkick') top = Math.max(top, ...m.players.map(speed)); moving = Math.max(moving, m.players.filter(p => speed(p) > .8).length); } assert.ok(top < 2.6, `${top} m/s`); assert.ok(moving > 20, `${moving} walking`);
});

test('in whole matches nobody is out of place when a restart or a penalty is taken', () => {
  const n = {}; for (let s = 1; s <= 10; s++) { const m = new Match({ teams: [TEAMS[s % 12], TEAMS[(s + 5) % 12]], seed: s, auto: true, halfSeconds: 200 }); let seen = null, ph = '';
    while (!m.over && m.time < 1500) { ph = m.phase; m.step(); m.events.length = 0; const k = m.kicker; if (!k?.kick?.run || k.kick === seen) continue; seen = k.kick; n[ph] = (n[ph] || 0) + 1; const a = adrift(m, k); assert.equal(a.length, 0, `seed ${s} ${ph} at ${m.time.toFixed(1)}: ${a.map(p => `${p.no}/${p.team} ${dist(p, p.goal).toFixed(1)} m ${speed(p).toFixed(1)} m/s`)}`); assert.ok(m.pt < 9, `${ph} took ${m.pt.toFixed(1)} s`); } assert.ok(m.over); }
  for (const k of ['kickoff', 'goalkick', 'touchkick']) assert.ok(n[k] > 3, `${k} ${n[k]}`);
});

test('a 22 drop-out waits for everyone too, and no two men are given the same place', () => {
  const m = new Match({ teams: [teamById('IRE'), teamById('FIJ')], seed: 2, auto: true }); for (let i = 0; i < 60 * 30; i++) m.step(); m.startScrumOrDrop(1); for (const a of m.players) for (const b of m.players) if (a.id < b.id) assert.ok(dist(a.goal, b.goal) > 1, `${a.info.last} and ${b.info.last}`);
  for (let i = 0; i < 600 && !m.kicker.kick; i++) m.step(); assert.ok(m.kicker.kick); assert.equal(adrift(m, m.kicker).length, 0); assert.ok(m.side(1).every(p => p.z * m.dir(1) < -27));
});
