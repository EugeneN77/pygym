// Tournament screens as HTML: chooser, hub, tables, fixtures, champions. main.js decides when to show them.
import { cupById, roundGames, myGame, roundName, tables, champions, standing, shield, thirds } from '../sim/tournament.js';
import { teamById } from '../data/teams.js';

const nm = id => teamById(id).name, nth = n => n + (['', 'st', 'nd', 'rd'][n] || 'th'), and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const BASE = '<path d="M21.5 30h5v7h-5z"/><path d="M13 37h22v6H13z"/>', DARK = 'fill="none" stroke="#0b0f14" stroke-opacity=".6" stroke-width="2"';
const CUP = {
  crown: '<path d="M7 13l9 10 8-15 8 15 9-10-4 22H11z"/><path d="M11 37h26v6H11z"/>',
  oceans: `<path d="M7 9h34c0 14-7 21-17 21S7 23 7 9z"/>${BASE}<path d="M10 15q3.5-3 7 0t7 0 7 0 7 0M12 21q3-2.6 6 0t6 0 6 0 6 0" ${DARK}/>`,
  equator: `<circle cx="24" cy="17" r="14"/>${BASE}<path d="M10 17h28M24 3c-9 8-9 20 0 28M24 3c9 8 9 20 0 28" ${DARK}/>`,
  planet: `<ellipse cx="24" cy="17" rx="16" ry="11" transform="rotate(-32 24 17)"/>${BASE}<path d="M12.500 24.500L35.500 9.500M20 16l3.500 5M24.500 13l3.500 5" ${DARK}/>`,
};
export const trophy = id => `<svg class="cup" viewBox="0 0 48 48" aria-hidden="true" fill="${cupById(id).color}">${CUP[id]}</svg>`;
export const theCup = C => (C.id === 'planet' ? '' : 'the ') + C.name;
/** a round's name inside a sentence */
export const small = s => s[0].toLowerCase() + s.slice(1);
/** "Round 2 of 5", or the name of the round */
export const roundLabel = T => { const C = cupById(T.cup), n = roundName(T); return /^Round \d/.test(n) ? `${n} of ${C.league}` : n; };

/** one round: fixtures, or results once they are in */
export function gamesHtml(T, r, skip = null) {
  return `<table class="games">${roundGames(T, r).filter(g => g !== skip).map(g => { const w = g.s ? Math.sign(g.s[0] - g.s[1]) : 0, me = t => t === T.me ? ' me' : ''; return `${g.label ? `<tr class="lab"><td colspan="3">${g.label}${g.x ? ', after extra time' : ''}</td></tr>` : ''}<tr><td class="${w > 0 ? 'won' : ''}${me(g.a)}">${nm(g.a)}</td><td>${g.s ? `${g.s[0]} – ${g.s[1]}` : 'v'}</td><td class="${w < 0 ? 'won' : ''}${me(g.b)}">${nm(g.b)}</td></tr>`; }).join('')}</table>`;
}
export function tableHtml(T, gi) {
  const t = gi < 0 ? { name: 'Best four', rows: thirds(T) } : tables(T)[gi], cut = T.cup !== 'planet' ? 0 : gi < 0 ? 4 : 2;
  return `<table class="table"><tr><th></th><th>${/^Pool|^Best/.test(t.name) ? t.name : ''}</th><th>P</th><th>W</th><th>D</th><th>L</th><th>+/−</th><th>Bonus</th><th>Pts</th></tr>${t.rows.map((r, i) => `<tr class="${r.id === T.me ? 'me' : ''}${cut && i === cut - 1 ? ' cut' : ''}"><td>${i + 1}</td><td>${nm(r.id)}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${Math.abs(r.diff)}</td><td>${r.bonus}</td><td>${r.pts}</td></tr>`).join('')}</table>`;
}
/** the right half of the hub: the tables, and in the knockout stage that round as well */
export function panels(T) {
  const C = cupById(T.cup), r = Math.min(T.r, C.rounds.length - 1), P = T.groups.map((_, i) => [C.groups[i], tableHtml(T, i), C.groups[i].at(-1)]), mine = T.groups.findIndex(g => g.includes(T.me));
  if (T.cup === 'planet') P.push(['Third-placed sides', tableHtml(T, -1), '3rd']);
  if (r >= C.league) P.unshift([C.rounds[r], gamesHtml(T, r), C.rounds[r]]); return { P, open: r >= C.league ? 0 : mine };
}
/** 'Quarter-final 2', 'Round of 16, match 4', 'Round 3' */
export const gameLabel = (T, g) => /^Match/.test(g.label || '') ? `${roundLabel(T)}, ${g.label.toLowerCase()}` : g.label || roundLabel(T);
export const panelHtml = (T, i) => { const { P } = panels(T); return `${P.length > 1 ? `<div class="tabs">${P.map(([n, , s], k) => `<button data-act="p${k}" aria-pressed="${k === i}" aria-label="${n}">${P.length > 5 ? s : n}</button>`).join('')}</div>` : ''}${P[i][1]}`; };

/** my next match, or the end of the road */
export function nextHtml(T, shirt) {
  const g = myGame(T); if (!g) return `<div class="next"><small>${roundLabel(T)}</small><b>${nm(T.me)} are out</b></div>`;
  const opp = g.a === T.me ? g.b : g.a, where = g.n ? 'neutral ground' : g.a === T.me ? 'at home' : 'away';
  return `<div class="next"><small>${gameLabel(T, g)}, ${where}</small><b>${shirt(teamById(T.me))}<span>${nm(T.me)}</span><i>v</i><span>${nm(opp)}</span>${shirt(teamById(opp))}</b></div>`;
}
export function hubHtml(T, shirt, open) {
  const C = cupById(T.cup), last = T.r > 0, g = myGame(T);
  return `<h2>${C.name}</h2><div class="hub"><div>${nextHtml(T, shirt)}<h3>${last ? `${C.rounds[T.r - 1]}: results` : 'Also in this round'}</h3>${gamesHtml(T, last ? T.r - 1 : 0, last ? null : g)}</div><div id="panel">${panelHtml(T, open)}</div></div>`;
}
export function fixturesHtml(T) { const C = cupById(T.cup); return `<h2>${C.name}<small>fixtures and results</small></h2><div class="rounds">${C.rounds.map((n, r) => `<div><h3>${n}</h3>${roundGames(T, r).length ? gamesHtml(T, r) : '<p>To be decided</p>'}</div>`).join('')}</div>`; }
export function championHtml(T, open) {
  const C = cupById(T.cup), W = champions(T), me = W.includes(T.me), pl = standing(T, T.me), slam = C.slam && tables(T)[0].rows[0].slam, sh = T.cup === 'equator' ? shield(T) : null;
  const say = [slam && 'Five wins out of five.', !me && (T.cup === 'planet' && pl > 4 ? `${nm(T.me)} went out in the ${pl === 5 ? 'quarter-finals' : pl === 9 ? 'round of 16' : 'pools'}.` : `${nm(T.me)} finished ${nth(pl)}.`), sh && `Finals weekend: ${sh[0] > sh[1] ? `north ${sh[0]}, south ${sh[1]}` : `south ${sh[1]}, north ${sh[0]}`}.`].filter(Boolean).join(' ');
  return `<div class="champ${me ? ' mine' : ''}">${trophy(T.cup)}<div><h2>${and(W.map(nm))} ${W.length > 1 ? 'share' : 'win'} ${theCup(C)}</h2>${say ? `<p>${say}</p>` : ''}</div></div><div id="panel">${panelHtml(T, open)}</div>`;
}
/** menu card of a tournament under way */
export function progressHtml(T) { const C = cupById(T.cup), P = tables(T), r = P.flatMap(t => t.rows).find(r => r.id === T.me), g = myGame(T), opp = g && (g.a === T.me ? g.b : g.a); return `<div class="going">${trophy(T.cup)}<div><b>${C.name}</b><span>${nm(T.me)}, ${small(roundLabel(T))}</span><span>${opp ? `Next: ${nm(opp)}` : 'Knocked out'}${r.p && T.r < C.league ? `. Now ${nth(standing(T, T.me))}${P.length > 1 ? ` in ${/^Pool/.test(C.groups[0]) ? 'the pool' : `the ${P.find(t => t.rows.includes(r)).name.toLowerCase()}`}` : ''}` : ''}</span></div></div>`; }
