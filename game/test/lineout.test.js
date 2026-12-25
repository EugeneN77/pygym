// Lineouts are a contest: on their throw you go up against their jumper, on yours you find the man they do not mark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, NO_INPUT, DIFFICULTY } from '../src/sim/match.js';
import { TEAMS, teamById } from '../src/data/teams.js';
import { dist } from '../src/sim/field.js';

const make = (seed = 1, difficulty = 'medium') => new Match({ teams: [teamById('RSA'), teamById('NZL')], seed, difficulty });
const P = o => ({ ...NO_INPUT, ...o }), line = (m, team, x = 35) => { m.startLineout(team, x, 5); return m.lineout; };
/** play the lineout out; f says what the user does at each step */
const play = (m, f = () => NO_INPUT) => { for (let i = 0; i < 12 / STEP && m.phase === 'lineout'; i++) m.step(f(m, m.lineout) || NO_INPUT); assert.notEqual(m.phase, 'lineout'); return m.poss; };
/** move to the marked man (or away from him), one push at a time; k(L) = the pod wanted */
const towards = (m, L, want) => { if (L.pick === want || m.prev.left || m.prev.right) return null; const x = p => L.pods[0][p].goal.x; return x(want) > x(L.pick) ? P({ left: true }) : P({ right: true }); };
const good = m => { const L = m.lineout; if (!m.tell) return; return towards(m, L, L.call) || P({ act: !!m.action().hot }); };
const wins = (n, level, f, team = 1) => { let w = 0; for (let s = 1; s <= n; s++) { const m = make(s, level); line(m, team, s % 2 ? 35 : -35); if (play(m, f) === 0) w++; } return w / n; };

test('their throw: go up opposite the man they throw to, in time, and you steal it; less often on harder levels', () => {
  const w = Object.keys(DIFFICULTY).map(l => wins(80, l, good)); assert.ok(w[0] > .65 && w[0] < .95, `easy ${w}`); assert.ok(w[3] > .18 && w[3] < .5, `expert ${w}`); assert.ok(w[0] > w[1] && w[1] > w[3], `${w}`);
  let m; for (let s = 1; ; s++) { m = make(s, 'easy'); line(m, 1); if (play(m, good) === 0) break; } assert.equal(m.phase, 'base'); assert.equal(m.ball.held?.team ?? m.half9.team, 0); assert.equal(m.control, m.half9); assert.equal(m.banner.text, 'Turnover!'); assert.equal(m.stats[0].turnovers, 1);
});

test('without a jump, or with a bad one, it is their ball, and you are told why', () => {
  assert.equal(wins(30, 'easy', () => NO_INPUT), 0);
  const said = f => { const out = new Set(); for (let s = 1; s <= 12; s++) { const m = make(s, 'easy'), L = line(m, 1); assert.equal(play(m, f), 1); out.add(L.why); } return [...out]; };
  assert.deepEqual(said((m, L) => towards(m, L, (L.call + 1) % 3) || P({ act: m.pt > L.at })), ['Wrong man']); assert.deepEqual(said((m, L) => towards(m, L, L.call) || P({ act: m.pt > L.at - .7 })), ['Too early']); assert.deepEqual(said((m, L) => towards(m, L, L.call) || P({ act: m.pt > L.land - .15 })), ['Too late']);
});

test('you can go up once, and only when the lines have formed', () => {
  const m = make(), L = line(m, 1); m.step(P({ act: true })); assert.equal(L.up[0], null); assert.ok(m.action().off); while (m.pt < 1.8) m.step(); assert.equal(m.action().id, 'jump'); assert.ok(!m.action().off); m.step(P({ act: true })); const u = L.up[0]; assert.ok(u); assert.ok(m.action().off); m.step(); m.step(P({ act: true })); assert.equal(L.up[0], u);
});

test('left is left and right is right, on both touchlines, with the joystick, the arrows or the switch buttons', () => {
  for (const x of [35, -35]) for (const team of [0, 1]) for (const [l, r] of [['left', 'right'], ['passL', 'passR']]) {
    const m = make(), L = line(m, team, x); m.step(); assert.equal(m.control, L.pods[0][1]); const go = k => { const a = m.control.goal.x; m.step(P({ [k]: true })); m.step(); return m.control.goal.x - a; };
    assert.ok(go(l) > 2); assert.equal(go(l), 0, 'end of the line'); assert.ok(go(r) < -2); assert.ok(go(r) < -2); assert.equal(go(r), 0);
  }
});

test('your throw: a man they do not mark is safe, a marked man is not', () => {
  const free = m => m.action().hot && m.pt > 2 ? P({ act: true }) : null, marked = (m, L) => m.pt > 2 && L.watch === L.pick ? P({ act: true }) : null;
  assert.equal(wins(60, 'easy', free, 0), 1); const e = wins(100, 'expert', free, 0), b = wins(100, 'expert', marked, 0); assert.ok(e > .62 && e < .95, `free ${e}`); assert.ok(b < .55, `marked ${b}`);
});

test('the hooker waits for you, but not for ever, and throws to the man you chose', () => {
  const m = make(3), L = line(m, 0); while (m.pt < 6) m.step(); assert.ok(!m.thrown); assert.equal(play(m) >= 0, true); assert.equal(L.call, 1);
  for (const [k, pod] of [['left', 0], ['right', 2]]) { const m = make(4), L = line(m, 0); play(m, m => m.pt > 1 && L.pick === 1 && !m.prev[k] ? P({ [k]: true }) : m.pt > 2 ? P({ act: true }) : null); assert.equal(L.call, pod); assert.equal(m.banner.text === 'Clean ball' || m.banner.text === 'Turnover!', true); }
});

test('you see who the ball is for before it is thrown, for longer on easier levels', () => {
  let last = 9; for (const l of ['easy', 'medium', 'hard', 'expert']) { const m = make(5, l), L = line(m, 1); while (!m.tell) m.step(); const t = L.at - m.pt; assert.equal(m.tell.to, L.pods[1][L.call]); assert.ok(t > .35 && t < last, `${l} ${t}`); last = t; }
});

test('a jumper goes up between two lifters who hold him, and the ball meets him at full height', () => {
  for (const team of [0, 1]) for (let s = 1; s <= 6; s++) { const m = make(s, 'easy'), L = line(m, team, s % 2 ? 35 : -35), f = team ? good : m => m.pt > 2 ? P({ act: true }) : null; while (L.win == null) { const b = { ...m.ball }; m.step(f(m, L) || NO_INPUT); if (L.win != null) assert.ok(Math.abs(b.y - 3.05) < .15 && Math.abs(b.x - L.pods[team][L.call].x) < .5, `${b.x} ${b.y}`); }
    const j = L.pods[team][L.call], near = m.side(team).filter(p => p !== j && p.action === 'lift'); assert.equal(j.action, 'jump'); assert.ok(j.at > .33 && j.at < .62, `${j.at}`); assert.equal(near.length, 2); for (const p of near) assert.ok(dist(p, j) < .85, `${dist(p, j)}`); assert.ok((near[0].x - j.x) * (near[1].x - j.x) < 0); }
});

test('between two computer sides some lineouts are stolen, and the side that steals the ball keeps it', () => {
  let n = 0, st = 0; for (let s = 1; s <= 60; s++) { const m = new Match({ teams: [TEAMS[s % 12], TEAMS[(s + 5) % 12]], seed: s, auto: true }), L = line(m, s % 2); play(m); n++; if (L.win !== L.team) st++; assert.equal(m.poss, L.win); assert.equal(m.half9.team, L.win); assert.ok(m.players.every(p => !p.bind)); } assert.ok(st / n > .02 && st / n < .25, `${st}/${n}`);
});
