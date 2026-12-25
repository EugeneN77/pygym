// Tournaments: invented names, the formats of the real ones. Pure data in and out, so that one can be saved half way.
//   game: { r: round, a: home side, b: away side, n: neutral ground, k: knockout, label, s: [points a, b], t: [tries a, b], x: decided in extra time }
import { TEAMS, teamById, goalKicker } from '../data/teams.js';
import { clamp, makeRng } from './field.js';

const NORTH = ['FRA', 'ENG', 'IRE', 'SCO', 'WAL', 'ITA'], SOUTH = ['RSA', 'NZL', 'ARG', 'AUS', 'FIJ', 'JPN'], WORLD = TEAMS.map(t => t.id);
const league = n => Array.from({ length: n }, (_, i) => `Round ${i + 1}`);
/** ahead: the try bonus is for three more tries than the other side, not for four. slam: three points for winning them all.
    duel: two sides level on points are split by the matches between them. share: a dead heat is a shared title. */
export const CUPS = [
  { id: 'crown', name: 'Northern Crown', size: '6 European nations', about: 'Everyone plays everyone once. Win all five for three extra points.', color: '#3f7fd6', teams: NORTH, rounds: league(5), league: 5, groups: ['Table'], slam: true, share: true },
  { id: 'oceans', name: 'Four Oceans Trophy', size: '4 southern nations', about: 'Everyone plays everyone twice, home and away.', color: '#1f9d8b', teams: SOUTH.slice(0, 4), rounds: league(6), league: 6, groups: ['Table'], ahead: true, duel: true },
  { id: 'equator', name: 'Equator Cup', size: '12 nations', about: 'North v south for six rounds, then a finals weekend.', color: '#e0702f', teams: [...NORTH, ...SOUTH], rounds: [...league(6), 'Finals weekend'], league: 6, groups: ['North', 'South'] },
  { id: 'planet', name: 'Planet Fifteen', size: '24 nations', about: 'Six pools of four, then a round of 16 through to the final.', color: '#d9b23c', teams: WORLD, rounds: ['Pools, round 1', 'Pools, round 2', 'Pools, round 3', 'Round of 16', 'Quarter-finals', 'Semi-finals', 'Finals'], league: 3, groups: ['Pool A', 'Pool B', 'Pool C', 'Pool D', 'Pool E', 'Pool F'], duel: true },
];
export const cupById = id => CUPS.find(c => c.id === id);
const has = (g, t) => g.a === t || g.b === t, rate = id => teamById(id).rating;
const shuffle = (a, rng) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** everyone against everyone once: one side stays put, the others go round it. Home and away take turns. */
function circle(ids) {
  const n = ids.length - 1, G = [], add = (r, a, b, home) => G.push(home ? { r, a: ids[a], b: ids[b] } : { r, a: ids[b], b: ids[a] });
  for (let r = 0; r < n; r++) { add(r, r, n, r % 2 === 0); for (let i = 1; i <= (n - 1) / 2; i++) add(r, (r + i) % n, (r - i + n) % n, i % 2 === 0); }
  return G;
}
const DRAW = {
  crown: (T, rng) => ({ groups: [NORTH], games: circle(shuffle(NORTH, rng)) }),
  oceans: (T, rng) => { const G = circle(shuffle(SOUTH.slice(0, 4), rng)); return { groups: [SOUTH.slice(0, 4)], games: [...G, ...G.map(g => ({ r: g.r + 3, a: g.b, b: g.a }))] }; },
  equator: (T, rng) => { const N = shuffle(NORTH, rng), S = shuffle(SOUTH, rng), G = []; for (let r = 0; r < 6; r++) N.forEach((n, i) => { const s = S[(i + r) % 6]; G.push(r < 3 ? { r, a: s, b: n } : { r, a: n, b: s }); }); return { groups: [NORTH, SOUTH], games: G }; },
  planet: (T, rng) => { // four bands of six by strength, one side from each band in every pool
    const by = [...WORLD].sort((a, b) => rate(b) - rate(a) || (a < b ? -1 : 1)), bands = [0, 6, 12, 18].map(i => shuffle(by.slice(i, i + 6), rng)), groups = [0, 1, 2, 3, 4, 5].map(i => bands.map(b => b[i]));
    return { groups, games: groups.flatMap(g => circle(shuffle(g, rng)).map(m => ({ ...m, n: 1 }))) };
  },
};
/** the rounds that depend on earlier results */
const NEXT = {
  equator: T => { const [n, s] = tables(T).map(t => t.rows.map(r => r.id)); return n.map((a, i) => ({ a, b: s[i], label: i ? `${i + 1}${['', 'nd', 'rd', 'th', 'th', 'th'][i]} v ${i + 1}${['', 'nd', 'rd', 'th', 'th', 'th'][i]}` : 'Final' })); },
  planet: T => {
    if (T.r === 3) { // winners of A to D meet the best thirds: C3, D3, A3 and B3 if they are among them, else E3 or F3. E1 plays D2, F1 plays B2
      const [A, B, C, D, E, F] = tables(T).map(t => t.rows.map(r => r.id)), best = thirds(T).slice(0, 4), free = best.filter(r => r.group > 3).sort((a, b) => a.group - b.group), [a3, b3, c3, d3] = [2, 3, 0, 1].map(i => (best.find(r => r.group === i) || free.shift()).id);
      return [[A[0], a3], [B[0], b3], [C[0], c3], [D[0], d3], [E[0], D[1]], [C[1], F[1]], [F[0], B[1]], [A[1], E[1]]].map(([a, b], i) => ({ a, b, label: `Match ${i + 1}` }));
    }
    const G = T.games.filter(g => g.r === T.r - 1), w = G.map(winner), l = G.map(loser);
    if (T.r === 4) return [0, 2, 4, 6].map((k, i) => ({ a: w[k], b: w[k + 1], label: `Quarter-final ${i + 1}` }));
    return T.r === 5 ? [{ a: w[0], b: w[1], label: 'Semi-final 1' }, { a: w[2], b: w[3], label: 'Semi-final 2' }] : [{ a: w[0], b: w[1], label: 'Final' }, { a: l[0], b: l[1], label: 'Third place' }];
  },
};
const winner = g => g.s[0] > g.s[1] ? g.a : g.b, loser = g => g.s[0] > g.s[1] ? g.b : g.a;

/** T: { cup, me, seed, level, r: round, groups, games, done } */
export function newCup(id, me, seed = 1, level = 'medium') { const T = { cup: id, me, seed, level, r: 0, done: false }; return Object.assign(T, DRAW[id](T, makeRng(seed * 7 + 3))); }
export const roundGames = (T, r = T.r) => T.games.filter(g => g.r === r);
export const myGame = T => roundGames(T).find(g => has(g, T.me));
export const roundName = (T, r = T.r) => cupById(T.cup).rounds[r];
export const validCup = T => { try { const C = cupById(T.cup); return !!C && C.teams.includes(T.me) && T.games.length > 0 && T.games.every(g => teamById(g.a) && teamById(g.b)) && T.groups.length === C.groups.length && T.r >= 0 && T.r <= C.rounds.length && (T.done || T.games.some(g => g.r === T.r)); } catch { return false; } };

/** Books my result (res: { s: [mine, theirs], t: tries, x }), plays the other matches of the round and sets up the next one. len = seconds in a half. */
export function playRound(T, res, len = 150) {
  if (T.done) return T; const rng = makeRng(T.seed * 31 + T.r * 977 + 11);
  for (const g of roundGames(T)) { if (has(g, T.me) && res) { const turn = a => g.a === T.me ? [...a] : [a[1], a[0]]; g.s = turn(res.s); g.t = turn(res.t); if (res.x) g.x = 1; } else Object.assign(g, simulate(g, rng, len)); }
  T.r++; if (T.r >= cupById(T.cup).rounds.length) T.done = true; else if (!roundGames(T).length) T.games.push(...NEXT[T.cup](T).map(g => ({ r: T.r, ...g, n: 1, k: 1 })));
  return T;
}

/** A result for a match nobody watches: tries, conversions and penalties by the strength of the two sides, about as many as a person scores in a match of that length. */
export function simulate(g, rng, len = 150) {
  const u = clamp((len - 90) / 210, 0, 1), tries = 1.4 + 1.8 * u, pens = .7 + 1.6 * u, ids = [g.a, g.b], few = m => { let k = 0, p = rng(); const L = Math.exp(-m); while (p > L) { k++; p *= rng(); } return k; };
  const side = i => { const d = rate(ids[i]) - rate(ids[1 - i]), home = g.n ? 0 : i ? -.07 : .07, t = few(tries * Math.exp(d * .037 + home)), kick = goalKicker(teamById(ids[i])).goal; let c = 0; for (let k = 0; k < t; k++) c += rng.chance(kick * .95); return { t, p: t * 5 + c * 2 + few(pens * Math.exp(d * .02 + home)) * 3 }; };
  const A = side(0), B = side(1), out = { s: [A.p, B.p], t: [A.t, B.t] };
  if (g.k && A.p === B.p) { const w = rng.chance(1 / (1 + Math.exp((rate(ids[1]) - rate(ids[0])) * .09))) ? 0 : 1, t = rng.chance(.4); out.s[w] += t ? 5 : 3; if (t) out.t[w]++; out.x = 1; } // extra time
  return out;
}

/** The tables of the league part, best first: [{ name, rows: [{ id, p, w, d, l, diff, tries, bonus, pts, slam }] }] */
export function tables(T) {
  const C = cupById(T.cup), G = T.games.filter(g => g.r < C.league && g.s);
  const points = (g, i) => { const m = g.s[i] - g.s[1 - i], t = C.ahead ? g.t[i] - g.t[1 - i] >= 3 : g.t[i] >= 4; return { res: m > 0 ? 4 : m ? 0 : 2, bonus: +t + (m < 0 && m >= -7) }; };
  return T.groups.map((ids, gi) => {
    const rows = ids.map(id => { const r = { id, p: 0, w: 0, d: 0, l: 0, diff: 0, score: 0, tries: 0, bonus: 0, pts: 0, slam: false };
      for (const g of G) if (has(g, id)) { const i = g.a === id ? 0 : 1, q = points(g, i); r.p++; r[q.res === 4 ? 'w' : q.res ? 'd' : 'l']++; r.diff += g.s[i] - g.s[1 - i]; r.score += g.s[i]; r.tries += g.t[i]; r.bonus += q.bonus; r.pts += q.res + q.bonus; }
      if (C.slam && r.w === C.league) { r.slam = true; r.bonus += 3; r.pts += 3; } return r; });
    const duel = (a, b) => { if (!C.duel || rows.filter(r => r.pts === a.pts).length !== 2) return 0; let s = 0; for (const g of G) if (has(g, a.id) && has(g, b.id)) { const i = g.a === a.id ? 0 : 1, x = points(g, i), y = points(g, 1 - i); s += x.res + x.bonus - y.res - y.bonus; } return s; };
    const order = (a, b) => b.pts - a.pts || -duel(a, b) || b.diff - a.diff || b.tries - a.tries;
    rows.sort((a, b) => order(a, b) || rate(b.id) - rate(a.id) || (a.id < b.id ? -1 : 1)); rows.forEach((r, i) => { r.level = i > 0 && order(rows[i - 1], r) === 0; });
    return { name: C.groups[gi], rows };
  });
}
/** the third-placed sides of the pools, best first; four of the six go through */
export const thirds = T => tables(T).map((t, group) => ({ ...t.rows[2], group })).sort((a, b) => b.pts - a.pts || b.diff - a.diff || b.score - a.score || b.tries - a.tries || rate(b.id) - rate(a.id));
/** who has won it: one side, or several that share it */
export function champions(T) {
  if (!T.done) return []; const f = T.games.find(g => g.label === 'Final'); if (f) return [winner(f)];
  const R = tables(T)[0].rows, n = cupById(T.cup).share ? R.findIndex((r, i) => i > 0 && !r.level) : 1; return R.slice(0, n < 0 ? R.length : n).map(r => r.id);
}
/** the place a side ends up in (or holds now) */
export function standing(T, id) {
  const P = tables(T), gi = P.findIndex(t => t.rows.some(r => r.id === id)), i = P[gi].rows.findIndex(r => r.id === id); if (!T.done) return i + 1;
  if (champions(T).includes(id)) return 1; const last = T.games.filter(g => g.k && has(g, id)).at(-1); if (T.cup === 'equator') return roundGames(T, 6).indexOf(last) * 2 + (winner(last) === id ? 1 : 2);
  if (T.cup === 'planet') return !last ? 17 : last.label === 'Final' ? 2 : last.label === 'Third place' ? (winner(last) === id ? 3 : 4) : last.r === 4 ? 5 : 9; return i + 1;
}
/** Equator Cup: the finals weekend as north against south, one point a match and two for the final */
export function shield(T) { const s = [0, 0]; for (const g of T.games) if (g.k && g.s) s[NORTH.includes(winner(g)) ? 0 : 1] += g.label === 'Final' ? 2 : 1; return s; }
