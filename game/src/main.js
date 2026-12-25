// Screens, main loop, HUD. Simulation lives in sim/, drawing in render/.
import { View } from './render/view.js';
import { Match, STEP, NO_INPUT, DIFFICULTY } from './sim/match.js';
import { Tutorial } from './sim/tutorial.js';
import { TEAMS, POS, teamById, pickKits, goalKicker } from './data/teams.js';
import { PUBLISHED } from './data/abilities.js';
import { CUPS, cupById, newCup, myGame, playRound, validCup } from './sim/tournament.js';
import { trophy, theCup, roundLabel, gameLabel, small, hubHtml, panels, panelHtml, fixturesHtml, championHtml, progressHtml } from './ui/cup.js';
import { Input } from './ui/input.js';
import { Sound } from './ui/sound.js';
import { Voice } from './ui/voice.js';
import { Commentary } from './ui/commentary.js';

const $ = s => document.querySelector(s), body = document.body, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const store = { get() { try { return JSON.parse(localStorage.getItem('rugby26') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('rugby26', JSON.stringify(v)); } catch {} } };
const coarse = matchMedia('(pointer:coarse)').matches;
const autoQuality = () => coarse ? ((navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 4) >= 6 ? 'medium' : 'low') : 'high';
const params = new URLSearchParams(location.search);
const opt = { a: 'RSA', b: 'NZL', night: false, diff: 'medium', len: 150, gfx: autoQuality(), sound: true, talk: true, seen: {}, mode: 'single', cupId: '', me: '', cup: null, ...store.get() };
if (params.get('gfx')) opt.gfx = params.get('gfx'); if (!teamById(opt.a)) opt.a = 'RSA'; if (!teamById(opt.b)) opt.b = 'NZL'; if (!DIFFICULTY[opt.diff]) opt.diff = 'medium';
if (!validCup(opt.cup)) opt.cup = null; if (!cupById(opt.cupId)) opt.cupId = CUPS.find(c => c.teams.includes(opt.a)).id; if (!cupById(opt.cupId).teams.includes(opt.me)) opt.me = cupById(opt.cupId).teams.includes(opt.a) ? opt.a : cupById(opt.cupId).teams[0];
const save = () => store.set(opt), touch = () => body.classList.contains('touch');
if (coarse) body.classList.add('touch');

const G = window.__game = { state: 'loading', view: null, m: null, acc: 0, excite: .1, cheer: 0 }, sound = new Sound(), voice = new Voice(sound), talk = new Commentary(voice); sound.on = opt.sound; talk.setOn(opt.talk);
const input = new Input({ pad: $('#pad'), passL: $('#passL'), passR: $('#passR'), act: $('#act'), stage: body, onPause: () => G.state === 'play' ? pause() : G.state === 'paused' ? resume() : 0, onAny: () => { if (G.state === 'intro') G.introT = 1e3; } });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') body.classList.add('touch'); else if (e.pointerType === 'mouse' && !coarse) body.classList.remove('touch'); }, true);

// ---------------------------------------------------------------- boot
async function boot() {
  try {
    await Promise.all(['500', '600', '700', '800'].map(w => document.fonts.load(`${w} 20px "Barlow Condensed"`).catch(() => {})));
    await makeView(); $('#loading').style.opacity = 0; setTimeout(() => $('#loading').hidden = true, 400); showMenu(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('#loadmsg').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Update your browser or switch on hardware acceleration.' : 'Could not load the game files. Check your connection and reload.'; }
}
async function makeView() {
  if (G.view) { const old = $('#view'), c = old.cloneNode(); G.view.r.dispose(); G.view.r.forceContextLoss?.(); old.replaceWith(c); }
  const v = new View($('#view'), opt.gfx); await v.load('assets/', p => $('#loadbar').style.width = p * 100 + '%'); G.view = v; v.stadium.setTeams(teamById(opt.a), teamById(opt.b), pickKits(teamById(opt.a), teamById(opt.b))); v.setTime(G.night = opt.night); v.stadium.drawScreen(null);
}
addEventListener('resize', () => { G.view?.resize(); layout(); });

// ---------------------------------------------------------------- menu
let edit = 'a';
const pct = v => Math.round(v * 100) + '%';
let shirts = 0; const shirt = (t, k = t.kit, id = 's' + ++shirts) => `<svg viewBox="0 0 40 38" aria-hidden="true"><defs><clipPath id="${id}"><path d="M13 2 4 6 0 16l7 3 1-2v20h24V17l1 2 7-3-4-10-9-4q-7 5-14 0z"/></clipPath></defs><g clip-path="url(#${id})"><path fill="${k.main}" d="M0 0h40v38H0z"/>${k.style === 'hoops' ? [6, 16, 26].map(y => `<path fill="${k.second}" d="M0 ${y}h40v5H0z"/>`).join('') : ''}<path d="M13 2q7 5 14 0" fill="none" stroke="${k.trim}" stroke-width="3"/><path d="M0 14.5l7.5 3M40 14.5l-7.5 3" stroke="${k.trim}" stroke-width="2.5"/></g><path d="M13 2 4 6 0 16l7 3 1-2v20h24V17l1 2 7-3-4-10-9-4q-7 5-14 0z" fill="none" stroke="rgba(255,255,255,.28)"/></svg>`;
const OPTS = [['night', 'Kick-off', [[false, 'Afternoon'], [true, 'Floodlit']]], ['len', 'Match', [[90, '3 min'], [150, '5 min'], [300, '10 min']]], ['gfx', 'Graphics', [['low', 'Fast'], ['medium', 'Balanced'], ['high', 'Best']]]];
function optionButtons(el, keys) { el.innerHTML = OPTS.filter(o => keys.includes(o[0])).map(([k, l, v]) => `<div><label>${l}</label>${v.map(([x, t], i) => `<button data-k="${k}" data-i="${i}" aria-pressed="${opt[k] === x}">${t}</button>`).join('')}</div>`).join(''); }
const cupMode = () => opt.mode === 'cup', going = () => cupMode() && opt.cup && !opt.cup.done ? opt.cup : null;
/** the sides whose players the menu shows: mine first */
const sides = () => { if (!cupMode()) return [opt.a, opt.b]; const T = going(), g = T && myGame(T); return g ? [T.me, g.a === T.me ? g.b : g.a] : [T ? T.me : opt.me]; };
function drawMenu() {
  const cup = cupMode(), T = going(), C = cupById(opt.cupId); $('#single').setAttribute('aria-selected', !cup); $('#cup').setAttribute('aria-selected', cup); $('#versus').hidden = cup; $('#cups').hidden = !cup; $('#teams').hidden = !!T; $('#teams').classList.toggle('many', !cup || C.teams.length > 12); $('#play').textContent = !cup ? 'Play' : T ? 'Continue' : 'Start';
  if (cup) {
    $('#cups').innerHTML = T ? `${progressHtml(T)}<button data-c="new" class="new">New tournament</button>` : `<div class="cups">${CUPS.map(c => `<button data-c="${c.id}" aria-pressed="${c === C}">${trophy(c.id)}<span>${c.name}<small>${c.size}</small></span></button>`).join('')}</div><p>${C.about}</p>`;
    $('#teams').innerHTML = C.teams.map(id => teamById(id)).map(t => `<button data-t="${t.id}" class="${t.id === opt.me ? 'a' : ''}">${shirt(t)}${esc(t.name)}</button>`).join(''); return optionButtons($('#opts'), ['len', 'gfx']);
  }
  $('#slotA span').textContent = teamById(opt.a).name; $('#slotB span').textContent = teamById(opt.b).name; $('#slotA').setAttribute('aria-selected', edit === 'a'); $('#slotB').setAttribute('aria-selected', edit === 'b');
  $('#teams').innerHTML = TEAMS.map(t => `<button data-t="${t.id}" class="${t.id === opt.a ? 'a' : ''} ${t.id === opt.b ? 'b' : ''}">${shirt(t)}${esc(t.name)}</button>`).join(''); optionButtons($('#opts'), ['night', 'len', 'gfx']);
}
function showMenu() { G.state = 'menu'; talk.quiet(); G.m = G.tut = G.cup = null; if (G.night !== opt.night) G.view.setTime(G.night = opt.night); body.classList.remove('learn'); body.dataset.want = ''; hide('#hud', '#sheet'); $('#menu').hidden = false; body.dataset.screen = 'menu'; input.enabled = false; clearTags(); drawMenu(); layout(); star(); G.view.modeT = 0; G.view.cut = true; }
function layout() { const v = G.view; if (!v) return; if (G.state !== 'menu') return v.setShift(0, 0); const r = $('#menu').getBoundingClientRect(); v.room = 1 - r.height / v.h; v.aspect < .8 ? v.setShift(0, -(r.height * .86) / v.h / 2) : v.setShift((r.width * .86) / v.w / 2, 0); }
let starTimer; function star() { clearTimeout(starTimer); starTimer = setTimeout(async () => {
  const cup = cupMode(), id = cup ? sides()[0] : opt[edit], t = teamById(id), other = teamById(cup ? cupById((going() || {}).cup || opt.cupId).teams.find(x => x !== id) : opt[edit === 'a' ? 'b' : 'a']), kits = cup || edit === 'a' ? pickKits(t, other) : pickKits(other, t).reverse(), n = G.view.aspect < .8 ? 3 : G.view.w - $('#menu').offsetWidth < 560 ? 3 : 5; const s = t.players.filter(p => p.captain).concat(t.players.filter(p => p.star && !p.captain)).concat(t.players.filter(p => !p.star && !p.captain)).slice(0, n), order = n === 5 ? [3, 1, 0, 2, 4] : [1, 0, 2];
  if (await G.view.setSquad(order.map(i => ({ team: t, kit: kits[0], player: s[i] }))) && G.state === 'menu') { clearTags(); order.forEach((i, k) => tag('s' + k, 'star', `${esc(s[i].last)}<small>${n === 5 ? POS[s[i].no] + ', ' : ''}${Math.round(s[i].kmh)} km/h</small>`)); }
}, 60); }
$('#teams').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sound.start(); sound.play({ type: 'ui' }); if (cupMode()) { opt.me = b.dataset.t; save(); drawMenu(); return star(); } const o = edit === 'a' ? 'b' : 'a'; if (opt[o] === b.dataset.t) opt[o] = opt[edit]; opt[edit] = b.dataset.t; save(); drawMenu(); star(); });
for (const k of ['A', 'B']) $('#slot' + k).addEventListener('click', () => { edit = k.toLowerCase(); sound.play({ type: 'ui' }); drawMenu(); star(); });
for (const k of ['single', 'cup']) $('#' + k).addEventListener('click', () => { sound.start(); sound.play({ type: 'ui' }); opt.mode = k; save(); drawMenu(); layout(); star(); });
$('#cups').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; sound.start(); sound.play({ type: 'ui' }); if (b.dataset.c === 'new') return drop(); const C = cupById(b.dataset.c), had = opt.me; opt.cupId = C.id; if (!C.teams.includes(opt.me)) opt.me = C.teams.includes(opt.a) ? opt.a : C.teams[0]; save(); drawMenu(); layout(); if (opt.me !== had) star(); });
$('#opts').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setOption(b); });
async function setOption(b) { const k = b.dataset.k, v = OPTS.find(o => o[0] === k)[2][b.dataset.i][0]; if (opt[k] === v) return; opt[k] = v; save(); drawMenu(); if (k === 'night') G.view.setTime(G.night = v); if (k === 'gfx') { G.state = 'loading'; $('#loading').hidden = false; $('#loading').style.opacity = 1; $('#loadmsg').textContent = 'Changing graphics'; await makeView(); $('#loading').hidden = true; showMenu(); } }
$('#play').addEventListener('click', () => { if (G.state !== 'menu') return; if (going()) return hub(); levels(cupMode() ? () => { opt.cup = newCup(opt.cupId, opt.me, (Math.random() * 1e9) | 0, opt.diff); save(); drawMenu(); hub(); } : () => start(), () => hide('#sheet')); }); $('#learn').addEventListener('click', () => start(true)); $('#howto').addEventListener('click', () => controls(() => hide('#sheet'))); $('#squad').addEventListener('click', () => { if (G.state === 'menu') squad(cupMode() ? sides()[0] : opt[edit]); });

// ---------------------------------------------------------------- match flow
/** the match to play: the two sides from the menu, or my next one in the tournament */
function fixture() {
  const T = G.cup, g = T && myGame(T); if (!g) return { a: opt.a, b: opt.b, diff: opt.diff, night: opt.night, title: 'Test Rugby 2026', home: 0 };
  return { a: T.me, b: g.a === T.me ? g.b : g.a, diff: T.level, night: (T.seed + T.r) % 2 === 1, title: cupById(T.cup).name, sub: gameLabel(T, g), home: g.n || g.a === T.me ? 0 : 1, decider: !!g.k, cup: T.cup, opener: T.r === 0, knockout: /^(Match|Quarter|Semi)/.test(g.label || ''), final: g.label === 'Final' };
}
async function start(learn = false, cup = null) {
  if (G.state !== 'menu') return; G.state = 'loading'; G.cup = cup; sound.start(); if (touch()) goFull(); clearTags(); $('#menu').hidden = true; const L = $('#loading'); L.hidden = false; L.style.opacity = 1; $('#loadmsg').textContent = learn ? 'Walking out to training' : 'Teams coming out'; $('#loadbar').style.width = 0;
  const F = fixture(), A = teamById(F.a), B = teamById(F.b), kits = F.home ? pickKits(B, A).reverse() : pickKits(A, B), v = G.view; hide('#sheet'); v.setShift(0, 0); await new Promise(r => setTimeout(r, 30)); const words = learn ? null : voice.load([F.a, F.b]);
  await v.setSquad([A, B].flatMap((t, i) => t.players.map(player => ({ team: t, kit: kits[i], player }))), p => $('#loadbar').style.width = p * 100 + '%'); v.stadium.setTeams(A, B, kits, F.title, F.home); v.setTime(G.night = F.night);
  await Promise.race([words, new Promise(r => setTimeout(r, 6000))]); G.kits = kits; newMatch(); L.style.opacity = 0; setTimeout(() => L.hidden = true, 400); if (learn) tutorial(); else intro();
  try { G.lock = await navigator.wakeLock?.request('screen'); } catch {}
}
function goFull() { try { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); p?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch {} }
function newMatch() {
  const F = G.fix = fixture(), A = teamById(F.a), B = teamById(F.b); G.m = new Match({ teams: [A, B], halfSeconds: opt.len, difficulty: F.diff, decider: F.decider, seed: +(params.get('seed') || 0) || (Math.random() * 1e9) | 0, auto: params.has('auto') }); G.acc = 0; talk.begin(G.m, F); G.cheer = .5; G.lastScore = G.lastClk = ''; G.view.snapshot(G.m); G.view.cut = true;
  body.style.setProperty('--a', A.colors[0]); const bd = $('#board'); bd.querySelector('.a b').textContent = A.short; bd.querySelector('.b b').textContent = B.short; bd.querySelector('.a i').style.background = G.kits[0].main; bd.querySelector('.b i').style.background = G.kits[1].main; G.view.stadium.drawScreen(G.m); $('#board .s').textContent = '0 – 0'; $('#board .clk').textContent = "0'";
}
function tutorial() { G.tut = new Tutorial(G.m); body.classList.add('learn'); $('#hud').hidden = false; clearTags(); play(); }
$('#lesson button').addEventListener('click', () => { if (G.tut && G.state === 'play') { sound.play({ type: 'ui' }); G.tut.skip(); input.clear(); } });
function lesson() { // instruction bar, and the control to use next
  const T = G.tut, t = touch(), k = `${T.i}|${T.stage}|${T.note}|${T.result}|${t}`; if (G.lk !== k) { G.lk = k; const e = $('#lesson'); e.hidden = false; e.className = T.result || ''; e.querySelector('b').textContent = `Lesson ${T.i + 1} of ${T.n}: ${T.lesson.name}`; e.querySelector('span').innerHTML = T.result ? T.note : (T.note ? T.note + ' ' : '') + T.text(t); if (T.result === 'done') G.cheer = Math.max(G.cheer, .8); }
  const w = T.want || ''; if (body.dataset.want !== w) body.dataset.want = w;
}
function graduated() { G.state = 'break'; opt.seen.tut = 1; save(); body.dataset.want = ''; input.clear(); const play = () => { opt.mode = 'single'; save(); showMenu(); levels(() => start(), () => hide('#sheet')); }; sheet(`<h2>You are ready</h2><p>You can run, pass, offload, kick, tackle, intercept, counter, push and contest lineouts. The tutorial stays in the menu if you want another go.</p><div class="row"><button class="primary" data-act="go">Play a match</button><button data-act="menu">Menu</button></div>`, { go: play, menu: showMenu }); }
function intro() { G.state = 'intro'; G.introT = 0; G.introD = talk.intro(G.m); G.view.lined = null; $('#hud').hidden = false; body.dataset.screen = 'intro'; input.enabled = true; input.clear(); G.view.cut = true; G.introId = -1; $('#touch').style.visibility = 'hidden'; hint(`${G.cup ? `${G.fix.title}, ${small(G.fix.sub)}. ` : ''}${touch() ? 'Tap to skip' : 'Press <kbd>Space</kbd> to skip'}`); clearTags(); }
addEventListener('pointerdown', e => { if (G.state === 'intro' && !e.target.closest('#pause')) G.introT = 1e3; });
function play() { if (G.state === 'intro') talk.quiet(); G.state = 'play'; body.dataset.screen = 'play'; $('#touch').style.visibility = ''; $('#card').classList.remove('on'); hint(''); input.enabled = true; input.clear(); G.view.cut = true; for (const a of G.view.actors) a.an.first = true; G.view.snapshot(G.m); hide('#sheet'); if (G.tut) return; $('#lesson').hidden = true; const seen = touch() ? 'touch2' : 'keys2'; if (!opt.seen[seen] && !opt.seen.tut) { opt.seen[seen] = 1; save(); G.state = 'paused'; controls(resume); } }
function pause() { if (G.state !== 'play') return; G.state = 'paused'; sound.suspend(true); sheet(`<h2>Paused<small>${G.tut ? 'Tutorial' : levelName(G.fix.diff)}</small></h2>${G.cup ? '<p>If you leave now, you play this match again from the start.</p>' : ''}<div class="row"><button class="primary" data-act="resume">Resume</button><button data-act="keys">Controls</button><button data-act="sound">Sound ${opt.sound ? 'on' : 'off'}</button>${G.tut ? '' : `<button data-act="talk">Commentary ${opt.talk ? 'on' : 'off'}</button>`}<button data-act="quit">Leave ${G.tut ? 'tutorial' : 'match'}</button></div>`, { resume, keys: () => controls(pauseAgain), sound: b => { opt.sound = !opt.sound; save(); sound.setOn(opt.sound); b.textContent = `Sound ${opt.sound ? 'on' : 'off'}`; }, talk: b => { opt.talk = !opt.talk; save(); talk.setOn(opt.talk); b.textContent = `Commentary ${opt.talk ? 'on' : 'off'}`; }, quit: () => { const cup = G.cup; sound.suspend(false); showMenu(); if (cup) hub(); } }); }
/* Android back button: true when the game used it */
G.back = () => {
  const b = $('#sheet').hidden ? null : $('#sheet [data-act=menu]') || $('#sheet .primary'); if (b) { b.click(); return true; }
  if (G.state === 'intro') G.introT = 1e3; else if (G.state === 'play') pause(); return G.state !== 'menu';
};
const pauseAgain = () => { G.state = 'play'; pause(); };
function resume() { hide('#sheet'); sound.suspend(false); input.clear(); G.last = 0; G.state = 'play'; }
function hide(...s) { s.forEach(x => $(x).hidden = true); }
function sheet(html, acts, cls = '') { const b = $('#sheet .box'); b.className = 'box ' + cls; b.scrollTop = 0; b.innerHTML = html; $('#sheet').hidden = false; b.onclick = e => { const x = e.target.closest('[data-act]'); if (x) { sound.play({ type: 'ui' }); acts[x.dataset.act]?.(x); } }; b.querySelector('.primary')?.focus({ preventScroll: true }); }
function controls(done) {
  const t = touch(), k = (...a) => a.map(x => `<kbd>${x}</kbd>`).join(''), S = (n, d) => t ? [n, d] : [k('S'), `${n}: ${d[0].toLowerCase()}${d.slice(1)}`], rows = [[t ? 'Joystick' : k('↑', '←', '→'), t ? 'Run; push further to go faster' : 'Run and turn'], [t ? 'Pass' : k('A', 'D'), 'Left or right. In defence: switch player'], [t ? 'Offload' : k('A', 'D'), `${t ? 'Pass' : 'Offload: pass'} while being tackled`], S('Kick', 'Hold for distance, let go to kick'), S('Intercept', 'Press when it lights up'), S('Counter', 'Tap fast at a ruck to win the ball'), S('Push', 'Tap fast in a scrum'), [t ? 'Lineout' : k('←', '→'), t ? 'Pick your man, then Jump or Throw' : 'Lineout: pick your man, then S']];
  sheet(`<h2>Controls</h2><dl class="keys">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p>Tackles are automatic when you run into the ball carrier.</p><p class="credit">Player movement adapted from motion capture by the <a href="https://accad.osu.edu/research/motion-lab/mocap-system-and-data" target="_blank" rel="noopener">Open Motion Project, ACCAD, The Ohio State University</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). The commentators are synthetic voices, made from speakers p232 and p347 of the <a href="https://doi.org/10.7488/ds/2645" target="_blank" rel="noopener">CSTR VCTK Corpus, University of Edinburgh</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).</p><div class="row"><button class="primary" data-act="ok">Got it</button></div>`, { ok: done });
}
/** what every man is good at: the figures the match uses */
function squad(id) {
  const t = teamById(id), gk = goalKicker(t), cols = [['Speed', 'km/h', p => Math.round(p.kmh)], ['Goals', '%', p => p.goal >= .5 ? Math.round(p.goal * 100) : 0], ...[['Kick', 'boot'], ['Power', 'power'], ['Tackle', 'tackle'], ['Hands', 'hands']].map(([n, k]) => [n, '', p => Math.round(p[k] * 100)])], best = cols.map(c => t.players.map(c[2]).sort((a, b) => b - a)[2]);
  sheet(`<h2>Players</h2><div class="tabs">${sides().map((x, i) => `<button data-act="${'ab'[i]}" aria-pressed="${x === id}">${esc(teamById(x).name)}</button>`).join('')}</div><table class="squad"><tr><th></th><th></th>${cols.map(c => `<th>${c[0]}${c[1] ? `<small>${c[1]}</small>` : ''}</th>`).join('')}</tr>${t.players.map(p => `<tr><td>${p.no}</td><td>${esc(p.last)}${p === gk ? ' <em>kicker</em>' : ''}</td>${cols.map((c, i) => { const v = c[2](p); const est = v && i < 2 && !PUBLISHED[i ? 'goal' : 'speed'][id]?.includes(p.no); return `<td${v && v >= best[i] ? ' class="top"' : ''}>${est ? '~' : ''}${v || '–'}</td>`; }).join('')}</tr>`).join('')}</table><p class="credit">Speed and goal kicking are published match figures; ~ marks our estimates. The other columns are estimates.</p><div class="row"><button class="primary" data-act="ok">Close</button></div>`, { a: () => squad(sides()[0]), b: () => squad(sides()[1]), ok: () => hide('#sheet') });
}
const LEVELS = [['easy', 'Easy', 'Learn the game and score tries'], ['medium', 'Medium', 'An even contest'], ['hard', 'Hard', 'Faster, and they tackle harder'], ['expert', 'Expert', 'Quick passes, few mistakes']], levelName = (k = opt.diff) => LEVELS.find(l => l[0] === k)[1];
function levels(go, back) {
  sheet(`<h2>Choose a level${cupMode() && !G.m ? `<small>for ${theCup(cupById(opt.cupId))}</small>` : ''}</h2><div class="levels">${LEVELS.map(([k, n, d]) => `<button data-act="${k}" class="${k === opt.diff ? 'primary' : ''}">${n}<small>${d}</small></button>`).join('')}</div><div class="row"><button data-act="menu">Back</button>${opt.seen.tut || G.m ? '' : '<button data-act="learn">New here? Start with the tutorial</button>'}</div>`,
    { menu: back, learn: () => { hide('#sheet'); start(true); }, ...Object.fromEntries(LEVELS.map(([k]) => [k, () => { opt.diff = k; save(); hide('#sheet'); go(); }])) });
}
function statsHtml(m) { const [a, b] = m.stats, p = a.possession + b.possession || 1, pc = Math.round(a.possession / p * 100), rows = [[a.tries, 'Tries', b.tries], [pc + '%', 'Possession', 100 - pc + '%'], [Math.round(a.metres), 'Metres made', Math.round(b.metres)], [a.passes, 'Passes', b.passes], [`${a.tackles}/${a.tackles + a.missed}`, 'Tackles made', `${b.tackles}/${b.tackles + b.missed}`], [a.turnovers, 'Turnovers won', b.turnovers]], T = i => m.tryScorers.filter(s => s.team === i).map(s => `${esc(s.name)} ${s.min}'`).join(', ');
  return `<div class="score"><span>${esc(m.teams[0].name)}</span><b>${m.score[0]} – ${m.score[1]}</b><span>${esc(m.teams[1].name)}</span></div><table class="stats">${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}${m.tryScorers.length ? `<tr class="tries"><td>${T(0)}</td><td>Try scorers</td><td>${T(1)}</td></tr>` : ''}</table>`; }
// ---------------------------------------------------------------- tournament
let panel = 0; const flip = T => Object.fromEntries(panels(T).P.map((_, i) => ['p' + i, () => { panel = i; $('#panel').innerHTML = panelHtml(T, i); }]));
/** between matches: what is next, the last results, the tables */
function hub(keep = false) {
  const T = opt.cup; if (!T) return; if (!keep) panel = panels(T).open; if (T.done) return champion(); const g = myGame(T), C = cupById(T.cup), out = !g && T.r >= C.league;
  sheet(`${hubHtml(T, shirt, panel)}<div class="row"><button class="primary" data-act="go">${g ? 'Play' : out ? 'See who wins' : 'Next round'}</button><button data-act="all">Fixtures</button><button data-act="menu">Menu</button></div>`,
    { go: () => { if (g) return start(false, T); do playRound(T, null, opt.len); while (out && !T.done); save(); drawMenu(); hub(); }, all: () => fixtures(T), menu: () => hide('#sheet'), ...flip(T) }, 'wide');
}
function fixtures(T) { sheet(`${fixturesHtml(T)}<div class="row"><button class="primary" data-act="ok">Back</button></div>`, { ok: () => hub(true) }, 'wide'); }
function champion() { const T = opt.cup; sheet(`${championHtml(T, panel)}<div class="row"><button class="primary" data-act="new">New tournament</button><button data-act="all">All results</button><button data-act="menu">Menu</button></div>`, { new: () => { opt.cup = null; save(); drawMenu(); layout(); star(); hide('#sheet'); }, all: () => fixtures(T), menu: () => { hide('#sheet'); drawMenu(); layout(); star(); }, ...flip(T) }, 'wide'); }
function drop() { sheet(`<h2>End this tournament?</h2><p>Your results in ${theCup(cupById(opt.cup.cup))} will be lost.</p><div class="row"><button class="primary" data-act="menu">Keep it</button><button data-act="end">End it</button></div>`, { menu: () => hide('#sheet'), end: () => { opt.cup = null; save(); hide('#sheet'); drawMenu(); layout(); star(); } }); }

const again = () => { hide('#sheet'); newMatch(); intro(); };
function breakSheet() { const m = G.m; if (m.phase === 'halftime') { G.state = 'break'; const h = m.half === 1; sheet(`<h2>${h ? 'Half-time' : 'Extra time<small>the next points win</small>'}</h2>${statsHtml(m)}<div class="row"><button class="primary" data-act="go">${h ? 'Second half' : 'Play on'}</button></div>`, { go: () => { m.secondHalf(); G.view.snapshot(m); for (const a of G.view.actors) a.an.first = true; play(); } }); }
  else { G.state = 'break'; const d = m.score[0] - m.score[1], head = `<h2>${d > 0 ? `${esc(m.teams[0].name)} win` : d < 0 ? `${esc(m.teams[1].name)} win` : 'All square'}${G.cup ? `<small>${G.fix.title}, ${small(G.fix.sub)}</small>` : ''}</h2>${statsHtml(m)}<div class="row">`;
    if (G.cup) { playRound(G.cup, { s: [...m.score], t: m.stats.map(s => s.tries), x: m.half === 3 }, opt.len); save(); sheet(`${head}<button class="primary" data-act="on">Continue</button></div>`, { on: () => { showMenu(); hub(); } }); }
    else sheet(`${head}<button class="primary" data-act="again">Play again</button><button data-act="level">Change level</button><button data-act="menu">Change teams</button></div>`, { again, level: () => levels(again, breakSheet), menu: showMenu }); } input.clear(); }
$('#pause').addEventListener('click', () => G.state === 'intro' ? (G.introT = 1e3) : pause()); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pause(); });

// ---------------------------------------------------------------- HUD
const tags = new Map(); function clearTags() { $('#tags').innerHTML = ''; tags.clear(); }
function tag(k, cls, html) { let t = tags.get(k); if (!t) { const e = document.createElement('div'); e.innerHTML = '<span></span>'; $('#tags').append(e); tags.set(k, t = { e, s: e.firstChild }); } if (t.html !== html) t.s.innerHTML = t.html = html; if (t.cls !== cls) t.s.className = t.cls = cls; return t; }
function put(k, p) { const t = tags.get(k); if (!t) return; const on = !!p && p.x > -60 && p.x < G.view.w + 60 && p.y > 0; t.e.style.visibility = on ? 'visible' : 'hidden'; if (on) t.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
let hintTxt = ''; function hint(h) { if (h === hintTxt) return; hintTxt = h; const e = $('#hint'); if (h) e.innerHTML = h; e.classList.toggle('on', !!h); }
function card(p) { const c = $('#card'); if (!p) return c.classList.remove('on'); const goal = G.m.phase === 'goalkick', id = p.info.name + goal; if (c._id !== id) { c._id = id; c.querySelector('b').textContent = p.no; c.querySelector('strong').textContent = p.info.name; c.querySelector('span').textContent = goal ? `Goal kicking ${pct(p.info.goal)}` : `${POS[p.no]}, ${Math.round(p.info.kmh)} km/h`; c.querySelector('b').style.background = G.m.teams[p.team].colors[0] === '#ffffff' ? '#8d1b2c' : G.m.teams[p.team].colors[0]; } c.classList.add('on'); }
const LR = () => touch() ? '<kbd>Joystick</kbd>' : '<kbd>←</kbd> <kbd>→</kbd>', K = { run: () => '<kbd>↑</kbd>', pass: () => touch() ? '<kbd>Pass</kbd>' : '<kbd>A</kbd> or <kbd>D</kbd>' };
/** each tip is shown only the first few times it applies */
function tip(m) { const t = touch(), S = n => t ? `<kbd>${n}</kbd>` : `<kbd>S</kbd>`, A = m.action(), c = m.ball.held; const u = m.auto || G.tut ? null : A?.id === 'intercept' && A.hot ? ['int', `They are about to pass: ${S('Intercept')} now`, 6] : A?.id === 'jump' ? ['jump', `${LR()} to the man marked <kbd>!</kbd>, then ${S('Jump')} when it lights up`, 6] : A?.id === 'throw' ? ['throw', `${LR()} to a man away from the <kbd>!</kbd>, then ${S('Throw')}`, 6] : A?.id === 'counter' ? ['ctr', `Tap ${S('Counter')} fast to win the ball`, 6] : m.phase === 'open' && c?.team === 0 && c.z < -12 && m.time - c.gotAt > .3 && m.time - c.gotAt < 2 ? ['punt', `Hold ${S('Kick')} for distance, let go to kick`, 4] : m.phase === 'goalkick' && m.kick.team === 0 && m.kick.set && !m.kick.locked ? ['kick', `Press ${S('Kick')} when the marker is in the green`, 9] : m.phase === 'ruck' && m.tackle?.c.team === 0 && !m.tackle.off ? ['off', `${touch() ? '<kbd>Pass</kbd>' : K.pass()} as you are hit to offload. On the ground it is too late`, 4] : m.phase === 'scrum' && m.pt > 1.6 ? ['scrum', `Tap ${S('Push')} fast to shove`, 4] : m.phase === 'base' && m.ball.held?.team === 0 ? ['base', touch() ? '<kbd>Pass</kbd> left or right, or push the <kbd>joystick</kbd> to run' : `${K.pass()} to pass, ${K.run()} to run it yourself`, 5] : m.phase === 'open' && m.ball.held?.team === 1 ? ['def', touch() ? 'Push the <kbd>joystick</kbd> at the ball carrier' : `Hold ${K.run()} to chase the ball carrier`, 3] : m.phase === 'open' && m.ball.held?.team === 0 && m.time - m.ball.held.gotAt < 2.4 ? ['att', touch() ? 'Push the <kbd>joystick</kbd> to run. <kbd>Pass</kbd> before you are tackled' : `Hold ${K.run()} to run, ${K.pass()} to pass`, 3] : null;
  if (!u) { G.tip = null; return ''; } if (G.tip !== u[0]) { G.tip = u[0]; G.tipOk = (opt.seen[u[0]] || 0) < u[2]; if (G.tipOk) { opt.seen[u[0]] = (opt.seen[u[0]] || 0) + 1; save(); } } return G.tipOk ? u[1] : ''; }

function hud() {
  const m = G.m, v = G.view, sc = m.score.join(' – '), cl = Math.floor(m.minute) + "'"; if (G.lastScore !== sc) { G.lastScore = sc; $('#board .s').textContent = sc; v.stadium.drawScreen(m, m.phase === 'try' ? 'TRY!' : null); } if (G.lastClk !== cl) { G.lastClk = cl; $('#board .clk').textContent = cl; v.stadium.drawScreen(m, m.phase === 'try' ? 'TRY!' : null); }
  const b = m.banner, B = $('#banner'), bt = b ? b.text + b.sub : ''; if (G.bt !== bt) { G.bt = bt; if (b) { B.querySelector('b').textContent = b.text; B.querySelector('span').textContent = b.sub; } B.classList.toggle('big', !!b && b.text === 'TRY!'); B.classList.toggle('on', !!b && !m.over && m.phase !== 'halftime'); }
  const calm = ['open', 'base', 'tackled', 'ruck'].includes(m.phase), me = (calm || m.phase === 'lineout') && m.control, c = m.ball.held; card(m.phase === 'try' ? m.scorer : me || (m.phase === 'goalkick' ? m.kicker : null));
  tag('me', 'me', me ? `<b>${me.no}</b>${esc(me.info.last)}` : ''); put('me', me && v.headOf(me.id)); const T = v.targets || [null, null];
  ['toL', 'toR'].forEach((k, i) => { const t = calm && T[i]; tag(k, 'to', t ? (i ? `${esc(t.info.last)}<kbd>${touch() ? '›' : 'D'}</kbd>` : `<kbd>${touch() ? '‹' : 'A'}</kbd>${esc(t.info.last)}`) : ''); put(k, t && v.headOf(t.id)); });
  const f = calm && c && c.team === 1 ? c : null; tag('foe', 'foe', f ? `${f.no} ${esc(f.info.last)}` : ''); put('foe', f && v.headOf(f.id)); const go = m.tell && m.tell.to; tag('cut', 'cut', go ? `<kbd>!</kbd>${go.no} ${esc(go.info.last)}` : ''); const gp = go && v.headOf(go.id), mp = gp && m.phase === 'lineout' && me && v.headOf(me.id); if (mp && Math.abs(gp.x - mp.x) < 120) gp.y = Math.min(gp.y, mp.y - 27); /* two men face to face: one name above the other */ put('cut', gp); hint(tip(m)); const A = m.action(); input.action(A, ['intercept', 'counter', 'jump', 'throw'].includes(A?.id), m.offers()); if (G.tut) lesson();
  const k = m.phase === 'goalkick' && m.kick.team === 0 && !m.auto && m.kick.set ? m.kick : null, M = $('#meter'); M.classList.toggle('on', !!k && (!k.locked || k.t < .45)); if (k) { const w = Math.min(98, .97 / m.kickSpread(k) * 100); M.children[0].style.width = w + '%'; M.children[0].style.marginLeft = -w / 2 + '%'; if (!k.locked) M.children[1].style.left = 50 - k.aim * 50 + '%'; }
  const P = $('#push'), s = m.phase === 'scrum' && m.engaged; P.classList.toggle('on', s); if (s) { const d = Math.max(-1, Math.min(1, (m.drive || 0) / 1.6)) * 50; P.firstChild.style.left = (d < 0 ? 50 + d : 50) + '%'; P.firstChild.style.width = Math.abs(d) + '%'; }
}

function onEvents(m) {
  if (!G.tut) talk.hear(m);
  for (const e of m.events) { const near = Math.max(.25, 1 - Math.hypot(m.ball.x - G.view.cam.position.x, m.ball.z - G.view.cam.position.z) / 70); sound.play(e, near);
    if (e.type === 'tackle') { G.view.shake = Math.min(1, .5 + near * .5); G.view.spray(e.x, e.z, 12, 2.6); if (m.tackle.c.team === 0 || m.tackle.d === m.control) navigator.vibrate?.(28); G.cheer = Math.max(G.cheer, .3); } else if (e.type === 'missed') G.cheer = Math.max(G.cheer, .55); else if (e.type === 'try') { G.cheer = e.team === 0 ? 1.25 : .7; navigator.vibrate?.([60, 40, 90]); G.view.stadium.drawScreen(m, 'TRY!'); } else if (e.type === 'goal') G.cheer = 1; else if (e.type === 'turnover' || e.type === 'offload') G.cheer = Math.max(G.cheer, .7); else if (e.type === 'thud') G.view.spray(m.ball.x, m.ball.z, 3, 1.5); }
  m.events.length = 0;
}

// ---------------------------------------------------------------- loop
function frame(t) {
  requestAnimationFrame(frame); if (G.state === 'loading') { G.last = t; return; } let dt = G.last ? (t - G.last) / 1000 : 1 / 60; G.last = t; const raw = dt; dt = Math.min(dt, .1); step(dt); if (raw < .25 && !document.hidden) G.view.adapt(raw);
}
function step(dt) {
  const v = G.view, m = G.m, s = G.state;
  if (s === 'menu') { v.showcase(dt); v.actors.forEach((a, i) => put('s' + i, v.headOf(i))); v.fitShadow({ x: 0, z: 1 }, 6); v.render(dt, .12); return; }
  if (s === 'intro') { const D = G.introD || 13; G.introT += dt; talk.step(dt, m); const S = talk.shot, u = Math.min(1, G.introT / D), mid = v.walkPast(S ? S.k : 14.6 * (u * u * (3 - 2 * u) * .35 + u * .65) - .3, S ? S.team : G.introD ? 1 : 0, m, dt), who = S ? (S.p || S.star)?.id ?? -1 : G.introD ? -1 : mid; if (who !== G.introId) { G.introId = who; card(m.players[who]); } v.fitShadow({ x: v.camT.x, z: 3 }, 12); sound.crowd(.45, talk.talking); v.render(dt, .35); if (G.introT > D + .4) play(); return; }
  const live = s === 'play'; if (live) { G.acc += dt * (m.phase === 'try' && m.pt < .9 ? .5 : G.tut?.slow ? .45 : 1); let n = 0; while (G.acc >= STEP && n++ < 8) { v.snapshot(m); if (G.tut) G.tut.step(input.read()); else m.step(m.auto ? NO_INPUT : input.read()); G.acc -= STEP; onEvents(m); if (G.tut?.cut) { G.tut.cut = false; v.snapshot(m); v.cut = true; for (const a of v.actors) a.an.first = true; } }
    if (G.tut?.finished) return graduated(); if (n >= 8) G.acc = 0; }
  const paused = s === 'paused', d = paused ? 0 : dt; if (!paused && !G.tut) talk.step(dt, m); if (!paused) { v.updateMatch(m, d, live ? Math.min(1, G.acc / STEP) : 1); v.matchCamera(m, d); hud(); }
  G.cheer = Math.max(0, G.cheer - d * .22); const c = m.ball.held, z = c ? c.z * m.dir(c.team) : 0, ex = Math.min(1, .1 + Math.max(0, z - 22) / 28 * .4 + (c && Math.hypot(c.vx, c.vz) > 8 ? .12 : 0) + G.cheer); G.excite += (ex - G.excite) * Math.min(1, d * 3); sound.crowd(G.excite, talk.talking);
  const r = v.aspect < .8 ? 22 : 26; v.fitShadow({ x: v.camT.x, z: v.camT.z + 4 }, m.phase === 'try' ? 12 : r); if (!paused || G.dirty !== s) v.render(d, G.excite * .9); G.dirty = s; if (live && (m.phase === 'halftime' || m.phase === 'fulltime') && m.pt > 1.4) breakSheet();
}
G.step = step; G.input = input; G.start = start; G.play = play; G.opt = opt; G.talk = talk; boot();
