{
const { LET, CLUE } = Gen;
const $ = id => document.getElementById(id);
// World units: the page is drawn as an A4 sheet 660 x 933 with 40-unit squares.
const S = 40, GX = 30, GY = 63, PW = 660, PH = 933;

const TXT = {
  en: {
    today: 'Today', styleA: 'Clues in the grid', styleB: 'Newspaper',
    endless: 'Endless puzzles', endlessSub: 'A fresh grid every time. They never run out.',
    newp: 'New puzzle', recent: 'Continue', notStarted: 'Not started', solved: 'Solved',
    pct: n => `${n}% done`, across: 'Across', down: 'Down',
    check: 'Check puzzle', revealL: 'Reveal letter', revealW: 'Reveal word', clear: 'Clear all',
    clearSure: 'Tap again to clear', clues: 'All clues',
    allRight: 'No mistakes so far', wrongN: n => `${n} wrong, marked in red`,
    solvedT: 'Solved!', solvedIn: s => `Finished in ${s}`, next: 'Next puzzle', home: 'Home',
    penHello: 'Pen found. Write capital letters straight into the squares.',
    fingerOn: 'Finger writing on. Move the page with two fingers.', fingerOff: 'Finger writing off',
    notRight: 'Not right?', writeInSquare: 'Write inside a white square',
    daily: 'Daily', puzzleN: n => `Puzzle ${n}`, letters: n => `${n} letters`,
    protoNote: 'Prototype: small sample word list and a rough handwriting reader. Progress is kept on this device.',
    langName: 'English',
  },
  af: {
    today: 'Vandag', styleA: 'Leidrade in die rooster', styleB: 'Koerantstyl',
    endless: 'Eindelose raaisels', endlessSub: 'Elke keer ’n nuwe rooster. Hulle raak nooit op nie.',
    newp: 'Nuwe raaisel', recent: 'Gaan voort', notStarted: 'Nog nie begin nie', solved: 'Opgelos',
    pct: n => `${n}% klaar`, across: 'Dwars', down: 'Af',
    check: 'Kontroleer', revealL: 'Wys letter', revealW: 'Wys woord', clear: 'Vee alles uit',
    clearSure: 'Tik weer om uit te vee', clues: 'Alle leidrade',
    allRight: 'Nog geen foute nie', wrongN: n => `${n} verkeerd, in rooi gemerk`,
    solvedT: 'Opgelos!', solvedIn: s => `Klaar in ${s}`, next: 'Volgende raaisel', home: 'Tuis',
    penHello: 'Pen gevind. Skryf hoofletters direk in die blokkies.',
    fingerOn: 'Vingerskrif aan. Skuif die bladsy met twee vingers.', fingerOff: 'Vingerskrif af',
    notRight: 'Verkeerd?', writeInSquare: 'Skryf binne ’n wit blokkie',
    daily: 'Daagliks', puzzleN: n => `Raaisel ${n}`, letters: n => `${n} letters`,
    protoNote: 'Prototipe: klein voorbeeld-woordelys en ’n rowwe handskrifleser. Vordering bly op hierdie toestel.',
    langName: 'Afrikaans',
  },
};

let store = {};
try { store = JSON.parse(localStorage.getItem('blokkies:v1')) || {}; } catch (e) { store = {}; }
store.prog ||= {}; store.recent ||= [];
const save = () => { try { localStorage.setItem('blokkies:v1', JSON.stringify(store)); } catch (e) {} };
const lang = () => store.lang || 'en';
const t = (k, ...a) => { const v = TXT[lang()][k]; return typeof v === 'function' ? v(...a) : v; };
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const lists = {};
const words = l => (lists[l] ||= Gen.parse(WORDS[l]));
const cache = new Map();
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const locale = () => (lang() === 'af' ? 'af-ZA' : 'en-ZA');

function spec(style, n) {
  const l = lang();
  const key = n == null ? `${l}:${style}:d:${todayKey()}` : `${l}:${style}:n:${n}`;
  return { key, style, lang: l, seed: Gen.hash(key), n: n == null ? null : n };
}
const puzzle = sp => { if (!cache.has(sp.key)) cache.set(sp.key, Gen.make(words(sp.lang), sp.seed, sp.style)); return cache.get(sp.key); };
const prog = sp => store.prog[sp.key] || { e: '', t: 0, s: false };
function entriesOf(sp, P) {
  const e = prog(sp).e, a = new Array(P.R * P.C).fill('');
  for (let i = 0; i < a.length; i++) if (e[i] && e[i] !== ' ') a[i] = e[i];
  return a;
}
function status(sp) {
  const p = prog(sp);
  if (p.s) return t('solved');
  const P = puzzle(sp), e = entriesOf(sp, P);
  let n = 0, f = 0;
  for (let i = 0; i < e.length; i++) if (P.ty[i] === LET) { n++; if (e[i]) f++; }
  return f ? t('pct', Math.round(f / n * 100)) : t('notStarted');
}
const titleOf = sp => sp.n == null
  ? `${t('daily')} · ${new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}`
  : t('puzzleN', sp.n);

/* ---------- colours ---------- */
const PAL = {
  light: { paper: '#ffffff', ink: '#15171a', line: '#2a2c30', block: '#17191c', hi: '#fff1a6', cur: '#ffd60a', clue: '#ebe7de', clueInk: '#202328', fill: '#d6d1c6', bad: '#d62839', badBg: '#ffe0e3', num: '#3a3d42', pen: '#1f4fd8' },
  dark: { paper: '#e6e3dc', ink: '#121315', line: '#2a2c30', block: '#121315', hi: '#f0dc80', cur: '#f5c400', clue: '#d4cfc4', clueInk: '#1b1d21', fill: '#b9b3a6', bad: '#b81f2e', badBg: '#f1c6ca', num: '#33363b', pen: '#1c46c4' },
};
let K = PAL.light;
const setPal = () => {
  const th = document.documentElement.dataset.theme;
  K = (th ? th === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) ? PAL.dark : PAL.light;
};
setPal();

/* ---------- drawing ---------- */
const FONT = '"Libre Franklin", system-ui, sans-serif', NARROW = '"Archivo Narrow", "Arial Narrow", sans-serif';
const mctx = document.createElement('canvas').getContext('2d');
let layCache = new Map();
function layout(text, h) {
  const key = text + '|' + h;
  if (layCache.has(key)) return layCache.get(key);
  const w = S - 4;
  let res = null;
  for (let size = 9; size >= 4; size -= 0.5) {
    mctx.font = `600 ${size}px ${NARROW}`;
    const lines = [];
    let line = '', ok = true;
    for (const word of text.split(/\s+/)) {
      const tryL = line ? line + ' ' + word : word;
      if (mctx.measureText(tryL).width <= w) line = tryL;
      else { if (line) lines.push(line); line = word; if (mctx.measureText(word).width > w) ok = false; }
    }
    if (line) lines.push(line);
    const lh = size * 1.06;
    res = { size, lines, lh };
    if (ok && lines.length * lh <= h - 2) break;
  }
  layCache.set(key, res);
  return res;
}

function drawClueCell(ctx, P, i, x, y, st) {
  const a = P.cA[i], d = P.cD[i], both = a !== -1 && d !== -1;
  const parts = [];
  if (a !== -1) parts.push([a, y, both ? S / 2 : S]);
  if (d !== -1) parts.push([d, both ? y + S / 2 : y, both ? S / 2 : S]);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, S, S); ctx.clip();
  for (const [wid, yy, hh] of parts) {
    if (st.wordId === wid) { ctx.fillStyle = K.hi; ctx.fillRect(x, yy, S, hh); }
    const lay = layout(P.words[wid].clue, hh);
    ctx.fillStyle = K.clueInk;
    ctx.font = `600 ${lay.size}px ${NARROW}`;
    ctx.textAlign = 'center';
    const top = yy + (hh - lay.lines.length * lay.lh) / 2 + lay.size * 0.8;
    lay.lines.forEach((ln, k) => ctx.fillText(ln, x + S / 2, top + k * lay.lh));
  }
  ctx.restore();
  if (both) {
    ctx.strokeStyle = K.line; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x, y + S / 2); ctx.lineTo(x + S, y + S / 2); ctx.stroke();
  }
}

function drawArrows(ctx, P) {
  ctx.fillStyle = K.ink;
  for (const w of P.words) {
    const cr = w.r - w.d, cc = w.c - (1 - w.d), i = cr * P.C + cc;
    const both = P.cA[i] !== -1 && P.cD[i] !== -1;
    const x = GX + cc * S, y = GY + cr * S;
    ctx.beginPath();
    if (w.d === 0) {
      const cy = both ? y + S / 4 : y + S / 2;
      ctx.moveTo(x + S - 0.5, cy - 4); ctx.lineTo(x + S + 5, cy); ctx.lineTo(x + S - 0.5, cy + 4);
    } else {
      const cx = x + S / 2;
      ctx.moveTo(cx - 4, y + S - 0.5); ctx.lineTo(cx, y + S + 5); ctx.lineTo(cx + 4, y + S - 0.5);
    }
    ctx.fill();
  }
}

function drawPaper(ctx, P, st) {
  const { R, C, ty, num } = P, arrow = P.style === 'arrow';
  ctx.fillStyle = K.paper; ctx.fillRect(0, 0, PW, PH);
  ctx.fillStyle = K.ink; ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT}`; ctx.fillText('Blokkies', GX, 44);
  ctx.textAlign = 'right'; ctx.font = `600 13px ${FONT}`; ctx.fillText(st.title || '', GX + C * S, 44);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, x = GX + c * S, y = GY + r * S, tp = ty[i];
    if (tp === LET) {
      const bad = st.wrong && st.wrong.has(i);
      ctx.fillStyle = i === st.cur ? K.cur : st.word && st.word.has(i) ? K.hi : bad ? K.badBg : K.paper;
      ctx.fillRect(x, y, S, S);
      if (!arrow && num[i]) {
        ctx.fillStyle = K.num; ctx.font = `600 10px ${FONT}`; ctx.textAlign = 'left';
        ctx.fillText(num[i], x + 3, y + 11);
      }
      const L = st.entries && st.entries[i];
      if (L) {
        ctx.fillStyle = bad ? K.bad : K.ink; ctx.font = `600 24px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText(L, x + S / 2, y + (arrow ? 29 : 31));
        if (bad) { ctx.strokeStyle = K.bad; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 6, y + S - 6); ctx.lineTo(x + S - 6, y + 6); ctx.stroke(); }
      }
    } else if (arrow && tp === CLUE) {
      ctx.fillStyle = K.clue; ctx.fillRect(x, y, S, S);
      drawClueCell(ctx, P, i, x, y, st);
    } else {
      ctx.fillStyle = arrow ? K.fill : K.block; ctx.fillRect(x, y, S, S);
    }
  }
  ctx.strokeStyle = K.line; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let r = 0; r <= R; r++) { ctx.moveTo(GX, GY + r * S); ctx.lineTo(GX + C * S, GY + r * S); }
  for (let c = 0; c <= C; c++) { ctx.moveTo(GX + c * S, GY); ctx.lineTo(GX + c * S, GY + R * S); }
  ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeRect(GX, GY, C * S, R * S);
  if (arrow) drawArrows(ctx, P);
  if (st.ink && st.ink.length) {
    ctx.strokeStyle = K.pen; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of st.ink) {
      ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]);
      for (const p of s) ctx.lineTo(p[0], p[1]);
      if (s.length === 1) ctx.lineTo(s[0][0] + 0.1, s[0][1]);
      ctx.stroke();
    }
  }
}

/* ---------- screens ---------- */
let view = 'lang';
function show(id) {
  view = id;
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  if (id === 'home') renderHome();
}
function applyText() {
  document.documentElement.lang = lang();
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
}

function thumb(canvas, sp) {
  const dpr = devicePixelRatio || 1, w = canvas.clientWidth || 300;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * PH / PW * dpr);
  const c = canvas.getContext('2d'), k = canvas.width / PW;
  c.setTransform(k, 0, 0, k, 0, 0);
  const P = puzzle(sp);
  drawPaper(c, P, { entries: entriesOf(sp, P), title: titleOf(sp) });
}

function renderHome() {
  applyText();
  $('langbtn').textContent = t('langName');
  $('h-today').textContent = t('today');
  $('h-date').textContent = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  for (const style of ['arrow', 'news']) {
    const card = $('day-' + style), sp = spec(style);
    thumb(card.querySelector('canvas'), sp);
    card.querySelector('small').textContent = status(sp);
  }
  const rec = store.recent.filter(r => r.lang === lang()).slice(0, 6);
  $('recentbox').style.display = rec.length ? '' : 'none';
  $('recent').innerHTML = rec.map((r, k) =>
    `<button data-k="${k}"><span>${t('puzzleN', r.n)} · ${t(r.style === 'arrow' ? 'styleA' : 'styleB')}</span><small></small></button>`).join('');
  [...$('recent').children].forEach((b, k) => {
    const sp = spec(rec[k].style, rec[k].n);
    b.querySelector('small').textContent = status(sp);
    b.onclick = () => open(sp);
  });
}

/* logo on the language screen */
{
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    let ch = '';
    if (r === 1) ch = 'BLOKKIES'[c];
    else if (c === 6) ch = r === 0 ? 'P' : 'N';
    cells.push(ch ? `<i class="${r === 1 && c === 6 ? 'y' : ''}">${ch}</i>` : '<span></span>');
  }
  $('logo').style.gridTemplateRows = 'repeat(3,34px)';
  $('logo').innerHTML = cells.join('');
}

for (const l of ['en', 'af']) $('pick-' + l).onclick = () => { store.lang = l; save(); show('home'); };
$('langbtn').onclick = () => show('lang');
for (const style of ['arrow', 'news']) {
  $('day-' + style).onclick = () => open(spec(style));
  $('new-' + style).onclick = () => open(spec(style, 1 + Math.floor(Math.random() * 99999)));
}

/* ---------- play ---------- */
const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
const V = { sp: null, P: null, e: [], cur: -1, dir: 0, wrong: new Set(), ink: [], s: 1, tx: 0, ty: 0, w: 0, h: 0, t: 0, solved: false, finger: false, order: [], fitted: false };

const wordAt = (i, d) => { const id = d ? V.P.dw[i] : V.P.aw[i]; return id >= 0 ? V.P.words[id] : null; };
const curWord = () => (V.cur >= 0 ? wordAt(V.cur, V.dir) : null);
const cellsOf = w => Array.from({ length: w.len }, (_, k) => (w.r + w.d * k) * V.P.C + w.c + (1 - w.d) * k);

let raf = 0;
const redraw = () => { if (!raf) raf = requestAnimationFrame(paint); };
function paint() {
  raf = 0;
  if (!V.P) return;
  const dpr = devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, V.w, V.h);
  ctx.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * V.tx, dpr * V.ty);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 6;
  ctx.fillStyle = K.paper; ctx.fillRect(0, 0, PW, PH);
  ctx.restore();
  const w = curWord();
  drawPaper(ctx, V.P, {
    entries: V.e, cur: V.cur, word: w ? new Set(cellsOf(w)) : null, wordId: w ? w.id : -1,
    wrong: V.wrong, title: titleOf(V.sp), ink: V.ink,
  });
}

const fitScale = () => Math.min(V.w / PW, V.h / PH) * 0.96;
const minS = () => fitScale() * 0.9, maxS = () => 220 / S;
function clampView() {
  const m = 80;
  V.tx = Math.min(V.w - m, Math.max(m - PW * V.s, V.tx));
  V.ty = Math.min(V.h - m, Math.max(m - PH * V.s, V.ty));
}
let anim = 0;
function animateTo(s, tx, ty) {
  cancelAnimationFrame(anim);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { V.s = s; V.tx = tx; V.ty = ty; clampView(); redraw(); return; }
  const a = { s: V.s, tx: V.tx, ty: V.ty }, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 200), e = 1 - (1 - k) ** 3;
    V.s = a.s + (s - a.s) * e; V.tx = a.tx + (tx - a.tx) * e; V.ty = a.ty + (ty - a.ty) * e;
    clampView(); paint();
    if (k < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
function fit(animated) {
  const s = fitScale(), tx = (V.w - PW * s) / 2, ty = (V.h - PH * s) / 2;
  if (animated) animateTo(s, tx, ty); else { V.s = s; V.tx = tx; V.ty = ty; redraw(); }
}
function zoomAt(f, sx, sy) {
  const ns = Math.min(maxS(), Math.max(minS(), V.s * f));
  V.tx = sx - (sx - V.tx) * (ns / V.s); V.ty = sy - (sy - V.ty) * (ns / V.s); V.s = ns;
  clampView(); redraw();
}
function zoomBy(f) {
  const ns = Math.min(maxS(), Math.max(minS(), V.s * f)), sx = V.w / 2, sy = V.h / 2;
  animateTo(ns, sx - (sx - V.tx) * (ns / V.s), sy - (sy - V.ty) * (ns / V.s));
}

// Bring the current word into view; zoom in first if squares are too small to read.
function reveal(zoomIfSmall) {
  const w = curWord();
  if (!w) return;
  const arrow = V.P.style === 'arrow';
  let s = V.s;
  if (zoomIfSmall && s * S < (arrow ? 40 : 30)) s = (arrow ? 64 : 46) / S;
  const cells = cellsOf(w);
  if (arrow) cells.push((w.r - w.d) * V.P.C + w.c - (1 - w.d));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of cells) {
    const x = GX + (i % V.P.C) * S, y = GY + Math.floor(i / V.P.C) * S;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + S); y1 = Math.max(y1, y + S);
  }
  const cx = GX + (V.cur % V.P.C) * S + S / 2, cy = GY + Math.floor(V.cur / V.P.C) * S + S / 2;
  const m = 24;
  let tx = s === V.s ? V.tx : V.w / 2 - cx * s, ty = s === V.s ? V.ty : V.h / 2 - cy * s;
  const fitAxis = (a0, a1, c, t, size) => {
    if ((a1 - a0) * s > size - 2 * m) { a0 = c - S; a1 = c + S; }
    if (a0 * s + t < m) t = m - a0 * s;
    if (a1 * s + t > size - m) t = size - m - a1 * s;
    return t;
  };
  tx = fitAxis(x0, x1, cx, tx, V.w);
  ty = fitAxis(y0, y1, cy, ty, V.h);
  if (Math.abs(tx - V.tx) > 1 || Math.abs(ty - V.ty) > 1 || s !== V.s) animateTo(s, tx, ty);
}

function select(i, d) {
  V.cur = i;
  if (d != null) V.dir = d;
  if (!wordAt(i, V.dir)) V.dir = 1 - V.dir;
}

function updateClue() {
  const w = curWord(), el = $('clue');
  if (!w) { el.textContent = ''; return; }
  const dirName = t(w.d ? 'down' : 'across');
  const label = V.P.style === 'arrow' ? `${w.d ? '↓' : '→'} ${dirName} · ${t('letters', w.len)}` : `${w.num} ${dirName}`;
  el.innerHTML = '<small></small><span></span>';
  el.firstChild.textContent = label;
  el.lastChild.textContent = V.P.style === 'arrow' ? w.clue : `${w.clue} (${w.len})`;
}

let saveT = 0;
function saveProg() {
  store.prog[V.sp.key] = { e: V.e.map(x => x || ' ').join(''), t: V.t, s: V.solved };
  save();
}
function after(changed) {
  if (changed) {
    clearTimeout(saveT); saveT = setTimeout(saveProg, 300);
    if (!V.solved && V.P.ch.every((c, i) => V.P.ty[i] !== LET || V.e[i] === c)) {
      V.solved = true; saveProg();
      $('donetime').textContent = t('solvedIn', fmt(V.t));
      setTimeout(() => $('done').classList.add('on'), 400);
    }
  }
  updateClue(); redraw();
}

function open(sp) {
  V.sp = sp; V.P = puzzle(sp); V.e = entriesOf(sp, V.P);
  const p = prog(sp);
  V.t = p.t; V.solved = p.s; V.wrong.clear(); V.ink = []; hideChips();
  const ws = V.P.words.slice();
  V.order = [...ws.filter(w => !w.d), ...ws.filter(w => w.d)].sort((a, b) => a.d - b.d || a.num - b.num);
  const first = V.order.find(w => cellsOf(w).some(i => !V.e[i])) || V.order[0];
  select(first.r * V.P.C + first.c, first.d);
  if (sp.n != null) {
    store.recent = [{ lang: sp.lang, style: sp.style, n: sp.n }, ...store.recent.filter(r => !(r.lang === sp.lang && r.style === sp.style && r.n === sp.n))].slice(0, 12);
    save();
  }
  $('ttl').textContent = `${titleOf(sp)} · ${t(sp.style === 'arrow' ? 'styleA' : 'styleB')}`;
  $('time').textContent = fmt(V.t);
  show('play');
  V.fitted = false;
  resize();
  after(false);
}

function resize() {
  const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  if (!r.width || !r.height) return;
  const ow = V.w, oh = V.h;
  V.w = r.width; V.h = r.height;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  if (!V.fitted) { V.fitted = true; fit(false); }
  else { V.tx += (V.w - ow) / 2; V.ty += (V.h - oh) / 2; clampView(); }
  paint();
}
const ro = new ResizeObserver(() => { if (view === 'play') resize(); });
ro.observe(stage);

/* ---------- input: typing ---------- */
function type(L) {
  if (V.cur < 0) return;
  hideChips();
  V.e[V.cur] = L; V.wrong.delete(V.cur);
  const w = curWord();
  if (w) { const cells = cellsOf(w), k = cells.indexOf(V.cur); if (k < cells.length - 1) V.cur = cells[k + 1]; }
  reveal(false); after(true);
}
function backspace() {
  if (V.cur < 0) return;
  hideChips();
  if (V.e[V.cur]) V.e[V.cur] = '';
  else {
    const w = curWord();
    if (w) { const cells = cellsOf(w), k = cells.indexOf(V.cur); if (k > 0) { V.cur = cells[k - 1]; V.e[V.cur] = ''; } }
  }
  V.wrong.delete(V.cur);
  reveal(false); after(true);
}
function jumpWord(step) {
  const w = curWord(), k = V.order.indexOf(w);
  const n = V.order[(k + step + V.order.length) % V.order.length];
  select(n.r * V.P.C + n.c, n.d); reveal(false); after(false);
}
function moveArrow(dr, dc) {
  const { R, C, ty } = V.P;
  const d = dr ? 1 : 0;
  if (V.dir !== d && wordAt(V.cur, d)) { V.dir = d; after(false); return; }
  let r = Math.floor(V.cur / C) + dr, c = (V.cur % C) + dc;
  while (r >= 0 && c >= 0 && r < R && c < C) {
    const i = r * C + c;
    if (ty[i] === LET) { select(i, d); reveal(false); after(false); return; }
    r += dr; c += dc;
  }
}

$('kbd').innerHTML = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM<'].map(row =>
  `<div>${[...row].map(k => k === '<'
    ? '<button class="wide" data-k="<" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9l5 6M17 9l-5 6"/></svg></button>'
    : `<button data-k="${k}">${k}</button>`).join('')}</div>`).join('');
$('kbd').addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b) return;
  e.preventDefault();
  if (b.dataset.k === '<') backspace(); else type(b.dataset.k);
});
document.addEventListener('keydown', e => {
  if (view !== 'play' || document.querySelector('.over.on') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (/^[a-z]$/i.test(k)) type(k.toUpperCase());
  else if (k === 'Backspace') backspace();
  else if (k === 'ArrowRight') moveArrow(0, 1);
  else if (k === 'ArrowLeft') moveArrow(0, -1);
  else if (k === 'ArrowDown') moveArrow(1, 0);
  else if (k === 'ArrowUp') moveArrow(-1, 0);
  else if (k === 'Tab') jumpWord(e.shiftKey ? -1 : 1);
  else if (k === ' ') { if (wordAt(V.cur, 1 - V.dir)) V.dir = 1 - V.dir; after(false); }
  else return;
  e.preventDefault();
});

/* ---------- input: touch, mouse, pen ---------- */
const toWorld = (sx, sy) => [(sx - V.tx) / V.s, (sy - V.ty) / V.s];
function cellAt(wx, wy) {
  const c = Math.floor((wx - GX) / S), r = Math.floor((wy - GY) / S);
  return r < 0 || c < 0 || r >= V.P.R || c >= V.P.C ? -1 : r * V.P.C + c;
}
function tapAt(wx, wy) {
  const i = cellAt(wx, wy), P = V.P;
  if (i < 0) return;
  if (P.ty[i] === LET) {
    if (i === V.cur) { if (wordAt(i, 1 - V.dir)) V.dir = 1 - V.dir; }
    else select(i);
  } else if (P.style === 'arrow' && P.ty[i] === CLUE) {
    const a = P.cA[i], d = P.cD[i];
    const id = a >= 0 && d >= 0 ? ((wy - GY) % S < S / 2 ? a : d) : (a >= 0 ? a : d);
    const w = P.words[id];
    select(w.r * P.C + w.c, w.d);
  } else return;
  reveal(true); after(false);
}

const ptrs = new Map();
let gest = null; // {type:'tap'|'pan'|'pinch'|'ink', ...}
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already released */ }
  const p = local(e);
  ptrs.set(e.pointerId, p);
  if (e.pointerType === 'pen' && !store.penSeen) { store.penSeen = true; save(); toast(t('penHello')); }
  const writes = e.pointerType === 'pen' || (V.finger && e.pointerType !== 'mouse' && ptrs.size === 1) || (V.finger && e.pointerType === 'mouse');
  if (ptrs.size === 2 && e.pointerType === 'touch') {
    if (gest && gest.type === 'ink') { V.ink.pop(); redraw(); }
    const [a, b] = [...ptrs.values()];
    gest = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s0: V.s, m0: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
    return;
  }
  if (ptrs.size > 1) return;
  cancelAnimationFrame(anim);
  if (writes) { gest = { type: 'ink' }; inkStart(...toWorld(...p)); }
  else gest = { type: 'tap', x: p[0], y: p[1], tx: V.tx, ty: V.ty };
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !gest) return;
  const p = local(e);
  ptrs.set(e.pointerId, p);
  if (gest.type === 'ink') {
    let pts = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (!pts || !pts.length) pts = [e];
    const r = cv.getBoundingClientRect(), s = V.ink[V.ink.length - 1];
    if (s) for (const q of pts) s.push(toWorld(q.clientX - r.left, q.clientY - r.top));
    redraw();
  } else if (gest.type === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    V.s = Math.min(maxS(), Math.max(minS(), gest.s0 * d / gest.d0));
    V.tx = mx - gest.m0[0] * V.s; V.ty = my - gest.m0[1] * V.s;
    clampView(); redraw();
  } else if (gest.type === 'tap' || gest.type === 'pan') {
    const dx = p[0] - gest.x, dy = p[1] - gest.y;
    if (gest.type === 'tap' && Math.hypot(dx, dy) > 8) gest.type = 'pan';
    if (gest.type === 'pan') { V.tx = gest.tx + dx; V.ty = gest.ty + dy; clampView(); redraw(); }
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (!gest) return;
  if (gest.type === 'ink') { if (e.type === 'pointerup') inkEnd(); else { V.ink.pop(); redraw(); } gest = null; }
  else if (gest.type === 'tap' && e.type === 'pointerup') { tapAt(...toWorld(gest.x, gest.y)); gest = null; }
  else if (gest.type === 'pinch') {
    if (ptrs.size === 1) { const [p] = ptrs.values(); gest = { type: 'pan', x: p[0], y: p[1], tx: V.tx, ty: V.ty }; }
    else if (!ptrs.size) gest = null;
  } else if (!ptrs.size) gest = null;
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [x, y] = local(e);
  if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), x, y);
}, { passive: false });

/* handwriting: strokes collect until the pen rests, then become one letter */
let inkT = 0;
function inkBox(strokes = V.ink) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
function inkStart(wx, wy) {
  clearTimeout(inkT);
  if (V.ink.length) {
    const b = inkBox();
    if (wx < b.x0 - S * 0.45 || wx > b.x1 + S * 0.45 || wy < b.y0 - S * 0.45 || wy > b.y1 + S * 0.45) finishInk();
  }
  if (!V.ink.length) {
    const i = cellAt(wx, wy);
    if (i >= 0 && V.P.ty[i] === LET && i !== V.cur) { select(i); after(false); }
  }
  V.ink.push([[wx, wy]]);
}
function inkEnd() {
  const s = V.ink[V.ink.length - 1];
  if (!s) return;
  let len = 0;
  for (let k = 1; k < s.length; k++) len += Math.hypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]);
  if (V.ink.length === 1 && len < 4) { V.ink = []; tapAt(s[0][0], s[0][1]); return; }
  inkT = setTimeout(finishInk, 650);
}
function finishInk() {
  clearTimeout(inkT);
  const strokes = V.ink;
  V.ink = [];
  if (!strokes.length) return;
  const b = inkBox(strokes);
  const i = cellAt(b.cx, b.cy);
  if (i < 0 || V.P.ty[i] !== LET) { toast(t('writeInSquare')); redraw(); return; }
  const res = Ink.recognise(strokes);
  if (!res.length) { redraw(); return; }
  V.e[i] = res[0]; V.wrong.delete(i);
  if (i !== V.cur) select(i);
  showChips(i, res.slice(1, 6));
  after(true);
}

let chipT = 0;
function showChips(i, alts) {
  const el = $('chips');
  el.innerHTML = `<span>${t('notRight')}</span>` + alts.map(L => `<button data-l="${L}">${L}</button>`).join('');
  el.classList.add('on');
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    V.e[i] = b.dataset.l; hideChips(); after(true);
  };
  clearTimeout(chipT); chipT = setTimeout(hideChips, 6000);
}
function hideChips() { $('chips').classList.remove('on'); }

/* ---------- controls ---------- */
$('back').onclick = () => { if (V.sp) saveProg(); show('home'); };
$('zin').onclick = () => zoomBy(1.5);
$('zout').onclick = () => zoomBy(1 / 1.5);
$('zfit').onclick = () => fit(true);
$('prev').onclick = () => jumpWord(-1);
$('next').onclick = () => jumpWord(1);
$('kbdbtn').onclick = () => { const off = $('kbd').classList.toggle('off'); $('kbdbtn').classList.toggle('on', !off); };
$('penbtn').onclick = () => { V.finger = !V.finger; $('penbtn').classList.toggle('on', V.finger); toast(t(V.finger ? 'fingerOn' : 'fingerOff')); };
$('menubtn').onclick = () => { $('m-clear').textContent = t('clear'); clearArmed = false; $('menu').classList.add('on'); };
for (const o of document.querySelectorAll('.over')) o.addEventListener('click', e => { if (e.target === o) o.classList.remove('on'); });
const closeMenu = () => $('menu').classList.remove('on');
$('m-check').onclick = () => {
  V.wrong = new Set();
  V.e.forEach((L, i) => { if (L && L !== V.P.ch[i]) V.wrong.add(i); });
  closeMenu(); toast(V.wrong.size ? t('wrongN', V.wrong.size) : t('allRight')); after(false);
};
$('m-letter').onclick = () => { if (V.cur >= 0) { V.e[V.cur] = V.P.ch[V.cur]; V.wrong.delete(V.cur); } closeMenu(); after(true); };
$('m-word').onclick = () => { const w = curWord(); if (w) for (const i of cellsOf(w)) { V.e[i] = V.P.ch[i]; V.wrong.delete(i); } closeMenu(); after(true); };
let clearArmed = false;
$('m-clear').onclick = () => {
  if (!clearArmed) { clearArmed = true; $('m-clear').textContent = t('clearSure'); return; }
  V.e = V.e.map(() => ''); V.wrong.clear(); V.solved = false; V.t = 0; closeMenu(); after(true);
};
$('clue').onclick = () => openSheet();
$('m-clues').onclick = () => { closeMenu(); openSheet(); };
function openSheet() {
  const P = V.P, arrow = P.style === 'arrow', cw = curWord();
  const col = d => `<div><h2>${t(d ? 'down' : 'across')}</h2>` + V.order.filter(w => w.d === d).map(w => {
    const done = cellsOf(w).every(i => V.e[i]);
    return `<button data-id="${w.id}" class="${done ? 'done' : ''} ${w === cw ? 'cur' : ''}"><b>${arrow ? (d ? '↓' : '→') : w.num}</b><span></span></button>`;
  }).join('') + '</div>';
  const box = $('sheetin');
  box.innerHTML = col(0) + col(1);
  for (const b of box.querySelectorAll('button')) {
    const w = P.words[+b.dataset.id];
    b.querySelector('span').textContent = `${w.clue} (${w.len})`;
    b.onclick = () => { $('sheet').classList.remove('on'); select(w.r * P.C + w.c, w.d); reveal(true); after(false); };
  }
  $('sheet').classList.add('on');
}
$('d-home').onclick = () => { $('done').classList.remove('on'); show('home'); };
$('d-next').onclick = () => { $('done').classList.remove('on'); open(spec(V.sp.style, 1 + Math.floor(Math.random() * 99999))); };

let toastT = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2800);
}

setInterval(() => {
  if (view !== 'play' || V.solved || document.hidden) return;
  V.t++; $('time').textContent = fmt(V.t);
  if (V.t % 10 === 0) saveProg();
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden && view === 'play') saveProg(); });

/* theme + fonts */
new MutationObserver(() => { setPal(); redraw(); if (view === 'home') renderHome(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { setPal(); redraw(); if (view === 'home') renderHome(); });
if (document.fonts) Promise.all([`600 10px ${NARROW}`, `600 10px ${FONT}`, `800 10px ${FONT}`].map(f => document.fonts.load(f).catch(() => {})))
  .then(() => { layCache = new Map(); redraw(); if (view === 'home') renderHome(); });

/* start */
const hot = window.claude && window.claude.hot;
if (hot) hot.snapshot(() => ({ view, sp: view === 'play' ? V.sp : null }));
function start(d) {
  applyText();
  if (!store.lang) show('lang');
  else if (d && d.sp && d.sp.lang === store.lang) open(d.sp);
  else show('home');
}
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data || {});
}
