// Players in the game are as quick, as strong and as good at kicking as they are in real life.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT, topSpeed, legRange } from '../src/sim/match.js';
import { TEAMS, teamById, goalKicker } from '../src/data/teams.js';

const who = (id, no) => teamById(id).players[no - 1], run = (m, secs, input = NO_INPUT) => { for (let i = 0; i < secs / STEP; i++) m.step(input); };
/** metres covered in a straight sprint with the ball, nobody in the way */
function sprint(id, no, secs = 5) {
  const m = new Match({ teams: [teamById(id), teamById(id === 'NZL' ? 'RSA' : 'NZL')], seed: 3 }); m.clearActions(); m.setPhase('open'); m.poss = 0; const c = m.man(0, no); for (const p of m.players) { p.x = p.team ? 34 : -33; p.z = -40; p.vx = p.vz = 0; p.goal = null; p.busy = p === c ? 0 : 1e6; } c.x = 0; c.z = -45; m.give(c); m.control = c; m.still = true;
  run(m, secs, { ...NO_INPUT, run: true }); return c.z + 45;
}
const shoot = (id, x = 12, z = 22) => { const m = new Match({ teams: [teamById(id), teamById(id === 'NZL' ? 'RSA' : 'NZL')], seed: 3 }); m.startGoalKick(0, x, z, 3); return m; };

test('the fastest men in real life are the fastest in the game', () => {
  const all = TEAMS.flatMap(t => t.players).sort((a, b) => topSpeed(b) - topSpeed(a)); assert.equal(all[0].name, 'Louis Rees-Zammit');
  for (const n of ['Louis Bielle-Biarrey', 'Rieko Ioane', 'Kurt-Lee Arendse']) assert.ok(all.slice(0, 6).some(p => p.name === n), n);
  assert.ok(sprint('WAL', 14) > sprint('RSA', 14) + .8); assert.ok(sprint('RSA', 14) > sprint('RSA', 11) + .5); assert.ok(sprint('RSA', 11) > sprint('RSA', 3) + 6);
  assert.ok(sprint('IRE', 6) > sprint('AUS', 6) + 3, 'Ryan Baird outruns other blindsides');
});

test('the best kicker in the side takes the kicks at goal', () => {
  const names = Object.fromEntries(TEAMS.map(t => [t.id, goalKicker(t).last])); assert.equal(names.FRA, 'Ramos'); assert.equal(names.RSA, 'Feinberg-Mngomezulu'); assert.equal(names.WAL, 'Costelow'); assert.equal(names.IRE, 'Prendergast');
  for (const t of TEAMS) assert.equal(shoot(t.id).kicker.info.name, goalKicker(t).name);
});

test('a kick at goal is harder for a man who misses more in real life', () => {
  const best = shoot('WAL'), good = shoot('FRA'), fair = shoot('IRE'), poor = shoot('AUS'), green = m => .97 / m.kickSpread(m.kick);
  assert.ok(green(best) > green(fair) * 1.15 && green(good) > green(fair) * 1.15 && green(fair) > green(poor) * 1.05, [best, good, fair, poor].map(green).join(' '));
  assert.ok(best.kick.speed < fair.kick.speed && fair.kick.speed < poor.kick.speed); assert.ok(best.kick.shake < poor.kick.shake);
  assert.ok(green(poor) > .16, 'but never hopeless');
});

test('the other side\'s kickers score about as often as they do in real life', () => {
  const rate = id => { let n = 0, k = 0; for (let s = 0; s < 260; s++) { const m = new Match({ teams: [teamById('NZL'), teamById(id)], seed: s, auto: true }); m.startGoalKick(1, (s % 13 - 6) * 3.6, -(14 + s % 5 * 5), 3); n++; k += m.rng.chance(m.kick.shot.chance); } return k / n; };
  const w = rate('WAL'), i = rate('IRE'), a = rate('AUS'); assert.ok(w > .8 && w < .95, `${w}`); assert.ok(i > .6 && i < .77, `${i}`); assert.ok(a < i, `${a}`);
});

test('a big boot sends the ball further than a forward can', () => {
  assert.ok(legRange(who('NZL', 12)) > legRange(who('NZL', 1)) + 18); assert.ok(legRange(who('RSA', 15)) > 48);
});

test('a strong tackler stops more runners, and good footwork beats more tackles', () => {
  const made = (tk, car, n = 500) => { let k = 0; for (let s = 0; s < n; s++) { const m = new Match({ teams: [teamById(car[0]), teamById(tk[0])], seed: s + 1, auto: true }), c = m.man(0, car[1]), d = m.man(1, tk[1]); m.clearActions(); m.setPhase('open'); for (const p of m.players) { p.x = 30; p.z = -30; } c.x = 0; c.z = 0; c.vz = 6; d.x = .3; d.z = .9; m.give(c); m.hands = 3; if (car[2]) c.stepAt = m.time; k += !!m.tryTackle(d, c); } return k / n; };
  assert.ok(made(['SCO', 7], ['FRA', 11]) > made(['IRE', 10], ['FRA', 11]) + .08); assert.ok(made(['SCO', 7], ['ENG', 8]) < made(['SCO', 7], ['FRA', 11])); assert.ok(made(['IRE', 3], ['WAL', 15, true]) < made(['IRE', 3], ['WAL', 1, true]));
});
