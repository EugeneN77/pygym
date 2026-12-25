// The made-up tournaments: who plays whom, tables, knockouts and champions follow the real competitions they are modelled on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUPS, cupById, newCup, roundGames, myGame, playRound, tables, champions, standing, roundName, shield, thirds, validCup } from '../src/sim/tournament.js';
import { Match, STEP, NO_INPUT } from '../src/sim/match.js';
import { TEAMS, teamById } from '../src/data/teams.js';

const NORTH = ['FRA', 'ENG', 'IRE', 'SCO', 'WAL', 'ITA'], SOUTH = ['RSA', 'NZL', 'ARG', 'AUS', 'FIJ', 'JPN'];
const count = (a, f) => a.filter(f).length, has = (g, t) => g.a === t || g.b === t, key = g => [g.a, g.b].sort().join('-');
/** plays a whole tournament; mine(T, game) gives the score of my own matches, me first */
const playAll = (T, mine = () => ({ s: [20, 3], t: [2, 0] })) => { let n = 0; while (!T.done && n++ < 20) { const g = myGame(T); playRound(T, g && mine(T, g), 150); T = JSON.parse(JSON.stringify(T)); } assert.ok(T.done); return T; };
const pass = (T, res) => { for (const g of T.games) if (g.r === T.r) [g.s, g.t] = res(g); };

test('four tournaments with invented names, together using every nation', () => {
  assert.equal(CUPS.length, 4); const real = /nations|world|rugby championship|championship|tri.?nations|autumn|pacific|lions|bledisloe|calcutta|triple crown|webb|ellis/i;
  for (const c of CUPS) assert.ok(!real.test(c.name), c.name); assert.equal(new Set(CUPS.map(c => c.name)).size, 4);
  assert.deepEqual(CUPS.map(c => c.teams.length), [6, 4, 12, 24]); for (const c of CUPS) for (const t of c.teams) assert.ok(teamById(t), t); assert.equal(new Set(CUPS.flatMap(c => c.teams)).size, TEAMS.length);
});

test('Northern Crown: six nations, everyone plays everyone once in five rounds', () => {
  for (let s = 1; s < 30; s++) { const T = newCup('crown', 'IRE', s); assert.deepEqual([...cupById('crown').teams].sort(), [...NORTH].sort()); assert.equal(T.games.length, 15); assert.equal(new Set(T.games.map(key)).size, 15);
    for (let r = 0; r < 5; r++) assert.equal(new Set(T.games.filter(g => g.r === r).flatMap(g => [g.a, g.b])).size, 6); for (const t of NORTH) assert.ok([2, 3].includes(count(T.games, g => g.a === t)), 'home matches'); }
  assert.notDeepEqual(newCup('crown', 'IRE', 1).games, newCup('crown', 'IRE', 2).games); assert.deepEqual(newCup('crown', 'IRE', 1), newCup('crown', 'IRE', 1));
});

test('Four Oceans Trophy: four southern sides, home and away', () => {
  const T = newCup('oceans', 'NZL', 3); assert.equal(T.games.length, 12); assert.equal(new Set(T.games.map(g => g.a + g.b)).size, 12); for (let r = 0; r < 6; r++) assert.equal(new Set(T.games.filter(g => g.r === r).flatMap(g => [g.a, g.b])).size, 4);
});

test('Equator Cup: north against south, three at home and three away, then a finals weekend by rank', () => {
  const T = newCup('equator', 'JPN', 4), L = T.games; assert.equal(L.length, 36); assert.equal(new Set(L.map(key)).size, 36); for (const g of L) assert.ok(NORTH.includes(g.a) !== NORTH.includes(g.b)); for (const t of [...NORTH, ...SOUTH]) assert.equal(count(L, g => g.a === t), 3);
  for (let r = 0; r < 6; r++) playRound(T, myGame(T) && { s: [9, 3], t: [0, 0] }, 150); const [n, s] = tables(T).map(t => t.rows.map(r => r.id)), F = roundGames(T); assert.equal(F.length, 6); assert.equal(roundName(T), 'Finals weekend');
  F.forEach((g, i) => { assert.deepEqual([g.a, g.b].sort(), [n[i], s[i]].sort()); assert.ok(g.k && g.n); }); assert.equal(F[0].label, 'Final'); const w = playAll(T); const sh = shield(w); assert.equal(sh[0] + sh[1], 7); assert.equal(champions(w).length, 1); assert.ok(has(F[0], champions(w)[0]));
});

test('Planet Fifteen: 24 nations in six seeded pools of four, the best thirds go through, round of 16 to final', () => {
  const combos = new Set(); for (let s = 1; s < 40; s++) { let T = newCup('planet', 'WAL', s); assert.equal(T.groups.length, 6); assert.equal(new Set(T.groups.flat()).size, 24); const by = [...TEAMS].sort((a, b) => b.rating - a.rating || (a.id < b.id ? -1 : 1)).map(t => t.id);
    for (const g of T.groups) assert.deepEqual(g.map(t => Math.floor(by.indexOf(t) / 6)).sort(), [0, 1, 2, 3], 'one side from each band'); for (const t of cupById('planet').teams) for (let r = 0; r < 3; r++) assert.equal(count(roundGames(T, r), g => has(g, t)), 1); assert.equal(new Set(T.games.map(key)).size, 36);
    for (let r = 0; r < 3; r++) playRound(T, { s: [30, 0], t: [4, 0] }, 150); const q = roundGames(T), P = tables(T).map(t => t.rows.map(r => r.id)), third = thirds(T), in4 = third.slice(0, 4); assert.equal(roundName(T), 'Round of 16'); assert.equal(q.length, 8); combos.add(in4.map(r => r.group).sort().join(''));
    assert.deepEqual(q.flatMap(g => [g.a, g.b]).sort(), [...P.flatMap(p => p.slice(0, 2)), ...in4.map(r => r.id)].sort()); assert.ok(q.every(g => !T.groups.some(G => G.includes(g.a) && G.includes(g.b))), 'no pool-mates'); assert.ok(in4.every(a => third.slice(4).every(b => a.pts > b.pts || a.pts === b.pts && a.diff >= b.diff)));
    const meets = t => { const g = q.find(g => has(g, t)); return g.a === t ? g.b : g.a; }; assert.equal(meets(P[4][0]), P[3][1], 'E1 v D2'); assert.equal(meets(P[5][0]), P[1][1], 'F1 v B2'); for (const [t, w] of [[0, 2], [1, 3], [2, 0], [3, 1]]) { assert.ok(in4.some(r => r.id === meets(P[w][0]))); if (in4.some(r => r.group === t)) assert.equal(meets(P[t][2]), P[w][0], 'as published for 2027'); }
    playRound(T, { s: [10, 3], t: [1, 0] }, 150); assert.equal(roundGames(T).length, 4); assert.equal(roundGames(T)[0].label, 'Quarter-final 1'); playRound(T, { s: [10, 3], t: [1, 0] }, 150); assert.equal(roundGames(T).length, 2); playRound(T, { s: [10, 3], t: [1, 0] }, 150); assert.deepEqual(roundGames(T).map(g => g.label).sort(), ['Final', 'Third place']); assert.equal(myGame(T).label, 'Final'); playRound(T, { s: [10, 3], t: [1, 0] }, 150); assert.ok(T.done); assert.deepEqual(champions(T), ['WAL']); }
  assert.ok(combos.size > 5, 'many different sets of thirds tried');
});

test('beaten in the semi-final you still play for third; beaten earlier you are out', () => {
  let T = newCup('planet', 'WAL', 2); while (T.r < 5) playRound(T, myGame(T) && { s: [30, 0], t: [4, 0] }, 150); playRound(T, { s: [0, 3], t: [0, 0] }, 150); assert.equal(myGame(T).label, 'Third place');
  T = newCup('planet', 'WAL', 2); while (T.r < 3) playRound(T, myGame(T) && { s: [0, 60], t: [0, 8] }, 150); assert.equal(myGame(T), undefined); T = playAll(T); assert.equal(champions(T).includes('WAL'), false); assert.equal(standing(T, 'WAL'), 17);
  for (const [n, place] of [[3, 9], [4, 5]]) { T = newCup('planet', 'WAL', 3); T = playAll(T, t => t.r < n ? { s: [30, 0], t: [4, 0] } : { s: [0, 9], t: [0, 0] }); assert.equal(standing(T, 'WAL'), place); }
});

test('table points: four for a win, two for a draw, bonus for tries and narrow defeats', () => {
  const T = newCup('crown', 'IRE', 1), G = T.games.filter(g => g.r === 0); [G[0].s, G[0].t] = [[31, 24], [4, 4]]; [G[1].s, G[1].t] = [[10, 10], [1, 1]]; [G[2].s, G[2].t] = [[28, 20], [3, 2]]; const R = Object.fromEntries(tables(T)[0].rows.map(r => [r.id, r]));
  assert.equal(R[G[0].a].pts, 5); assert.equal(R[G[0].b].pts, 2); assert.equal(R[G[1].a].pts, 2); assert.equal(R[G[1].b].pts, 2); assert.equal(R[G[2].a].pts, 4); assert.equal(R[G[2].b].pts, 0); assert.deepEqual([R[G[0].a].p, R[G[0].a].w, R[G[0].a].diff], [1, 1, 7]); assert.equal(tables(T)[0].rows[0].id, G[0].a);
  const O = newCup('oceans', 'NZL', 1), [a, b] = O.games.filter(g => g.r === 0); [a.s, a.t] = [[31, 24], [4, 4]]; [b.s, b.t] = [[21, 3], [3, 0]]; const Q = Object.fromEntries(tables(O)[0].rows.map(r => [r.id, r.pts])); assert.deepEqual([Q[a.a], Q[a.b], Q[b.a], Q[b.b]], [4, 1, 5, 0], 'here the try bonus is for three more tries than they scored');
});

test('winning all five in the Northern Crown is worth three more, so nobody can pass you', () => {
  const T = newCup('crown', 'ITA', 5); while (!T.done) { pass(T, g => has(g, 'ITA') ? (g.a === 'ITA' ? [[3, 0], [0, 0]] : [[0, 3], [0, 0]]) : [[40, 35], [6, 5]]); T.r++; T.done = T.r === 5; } const top = tables(T)[0].rows[0]; assert.equal(top.id, 'ITA'); assert.equal(top.pts, 23); assert.equal(top.slam, true); assert.deepEqual(champions(T), ['ITA']);
});

test('level on points: difference in the Northern Crown (a dead heat is shared), the match between them in the Four Oceans', () => {
  const T = newCup('crown', 'ITA', 5); while (T.r < 5) { pass(T, () => [[6, 6], [0, 0]]); T.r++; } T.done = true; assert.equal(champions(T).length, 6); const g = T.games.find(g => !has(g, 'WAL')); g.s = [9, 3]; assert.deepEqual(champions(T), [g.a]);
  const O = newCup('oceans', 'ARG', 1); while (O.r < 6) { pass(O, () => [[6, 6], [0, 0]]); O.r++; } O.done = true; const set = (a, b, s, t = [0, 0]) => { const g = O.games.find(g => g.a === a && g.b === b); g.s = s; g.t = t; }; set('ARG', 'RSA', [9, 6]); set('RSA', 'AUS', [50, 0], [3, 0]); const r = tables(O)[0].rows; assert.deepEqual(r.slice(0, 2).map(x => [x.id, x.pts]), [['ARG', 14], ['RSA', 14]]); assert.ok(r[1].diff > r[0].diff);
});

test('every tournament can be won, lost and saved half way; my results are booked the right way round', () => {
  for (const c of CUPS) for (const me of c.teams) for (const s of [1, 2]) { const T = playAll(newCup(c.id, me, s), () => ({ s: [33, 5], t: [5, 1] })); assert.deepEqual(champions(T), [me], `${c.id} ${me}`); assert.equal(standing(T, me), 1); assert.ok(validCup(T)); for (const g of T.games) { assert.ok(g.s && g.t); if (has(g, me)) assert.ok(g.a === me ? g.s[0] > g.s[1] : g.s[1] > g.s[0]); }
    const L = playAll(newCup(c.id, me, s), () => ({ s: [0, 40], t: [0, 6] })); assert.ok(!champions(L).includes(me)); assert.ok(standing(L, me) > c.teams.length / 3); }
  for (const bad of [null, {}, { cup: 'x' }, { cup: 'crown', me: 'RSA', games: [] }, 5]) assert.equal(validCup(bad), false);
});

test('results of the other matches are believable: the better side wins more often, longer matches score more, knockouts have a winner', () => {
  let strong = 0, n = 0, pts = { 90: 0, 300: 0 }, k = { 90: 0, 300: 0 }, best = new Map(); for (let s = 1; s <= 150; s++) for (const len of [90, 300]) { const T = newCup('planet', 'JPN', s); while (!T.done) playRound(T, myGame(T) && { s: [0, 9], t: [0, 0] }, len);
    for (const g of T.games) { if (has(g, 'JPN')) continue; for (const [i, x] of g.s.entries()) { assert.ok(Number.isInteger(x) && x >= 0 && ![1, 2, 4].includes(x), `score ${x}`); assert.ok(g.t[i] * 5 <= x); } pts[len] += g.s[0] + g.s[1]; k[len]++; if (g.k) assert.notEqual(g.s[0], g.s[1]); const d = teamById(g.a).rating - teamById(g.b).rating; if (Math.abs(d) >= 6 && g.s[0] !== g.s[1]) { n++; strong += (g.s[0] > g.s[1]) === (d > 0); } }
    const w = champions(T)[0]; best.set(w, (best.get(w) || 0) + 1); }
  assert.ok(strong / n > .66 && strong / n < .93, `better side wins ${(strong / n).toFixed(2)}`); assert.ok(pts[300] / k[300] > 1.4 * pts[90] / k[90]); assert.ok(best.size >= 7, `${best.size} different winners`);
});

test('a knockout match that is level goes to extra time, and the next points win it', () => {
  const mk = o => { const m = new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 3, auto: true, halfSeconds: 20, ...o }); m.half = 2; m.time = 50; m.score = [10, 10]; m.setPhase('open'); m.clock = 40; assert.equal(m.checkTime(), true); return m; };
  const d = mk({}); assert.equal(d.over, true); assert.equal(d.phase, 'fulltime');
  const m = mk({ decider: true }); assert.ok(!m.over); assert.equal(m.phase, 'halftime'); m.secondHalf(); assert.equal(m.half, 3); assert.equal(m.phase, 'kickoff'); assert.equal(m.banner.text, 'Extra time'); m.clock = 100; assert.equal(m.checkTime(), false, 'nobody has scored yet'); assert.ok(m.minute >= 80);
  for (let i = 0; i < 6e4 && !m.over; i++) m.step(NO_INPUT); assert.ok(m.over); assert.equal(m.phase, 'fulltime'); const gap = Math.abs(m.score[0] - m.score[1]); assert.ok(gap === 3 || gap === 5, `won by ${gap}`); assert.equal(m.score[0] === 10 || m.score[1] === 10, true);
  const n = new Match({ teams: [teamById('RSA'), teamById('NZL')], seed: 3, auto: true, halfSeconds: 20, decider: true }); n.half = 2; n.score = [13, 10]; n.setPhase('open'); n.clock = 40; n.checkTime(); assert.equal(n.over, true, 'no extra time when somebody has won');
});
