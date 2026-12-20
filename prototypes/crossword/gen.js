// Puzzle generator. Builds a freeform crossword on a fixed A4-shaped grid
// from a word+clue list. Same seed -> same puzzle (used for the daily puzzle).
// style 'news'  : English newspaper grid (black squares, numbered clues)
// style 'arrow' : clues printed inside the grid, arrow points to the answer
(function (g) {
  const EMPTY = 0, LET = 1, STOP = 2, CLUE = 3;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // Strip accents (ê -> E) so letters fit an A-Z keyboard, as printed puzzles do.
  function norm(w) {
    return w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  }

  function parse(text) {
    const seen = new Set(), out = [];
    for (const line of text.trim().split('\n')) {
      const [w, c] = line.split('|');
      if (!c) continue;
      const word = norm(w);
      if (word.length < 3 || seen.has(word)) continue;
      seen.add(word);
      out.push({ w: word, c: c.trim() });
    }
    return out;
  }

  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function attempt(list, R, C, style, rand) {
    const N = R * C, arrow = style === 'arrow';
    const ch = new Array(N).fill(''), ty = new Uint8Array(N);
    const aw = new Int16Array(N).fill(-1), dw = new Int16Array(N).fill(-1);
    const cA = new Int16Array(N).fill(-1), cD = new Int16Array(N).fill(-1);
    const words = [], used = new Set(), byLetter = {};

    function check(w, r, c, d) {
      const dr = d, dc = 1 - d, L = w.length;
      if (r < 0 || c < 0) return -1;
      const er = r + dr * (L - 1), ec = c + dc * (L - 1);
      if (er >= R || ec >= C) return -1;
      const br = r - dr, bc = c - dc;
      if (arrow) {
        if (br < 0 || bc < 0) return -1;
        const bi = br * C + bc, t = ty[bi];
        if (t === LET) return -1;
        if (t === CLUE && (d ? cD[bi] : cA[bi]) !== -1) return -1;
      } else if (br >= 0 && bc >= 0 && ty[br * C + bc] === LET) return -1;
      const ar = er + dr, ac = ec + dc;
      if (ar < R && ac < C && ty[ar * C + ac] === LET) return -1;
      let x = 0;
      for (let k = 0; k < L; k++) {
        const rr = r + dr * k, cc = c + dc * k, i = rr * C + cc, t = ty[i];
        if (t === LET) {
          if (ch[i] !== w[k] || (d ? dw[i] : aw[i]) !== -1) return -1;
          x++;
        } else if (t !== EMPTY) return -1;
        else if (d) {
          if (cc > 0 && ty[i - 1] === LET) return -1;
          if (cc < C - 1 && ty[i + 1] === LET) return -1;
        } else {
          if (rr > 0 && ty[i - C] === LET) return -1;
          if (rr < R - 1 && ty[i + C] === LET) return -1;
        }
      }
      return x === L ? -1 : x;
    }

    function place(e, r, c, d) {
      const id = words.length, dr = d, dc = 1 - d, L = e.w.length;
      for (let k = 0; k < L; k++) {
        const i = (r + dr * k) * C + c + dc * k;
        if (ty[i] !== LET) { ty[i] = LET; ch[i] = e.w[k]; (byLetter[e.w[k]] ||= []).push(i); }
        if (d) dw[i] = id; else aw[i] = id;
      }
      const br = r - dr, bc = c - dc;
      if (arrow) {
        const bi = br * C + bc;
        ty[bi] = CLUE;
        if (d) cD[bi] = id; else cA[bi] = id;
      } else if (br >= 0 && bc >= 0 && ty[br * C + bc] === EMPTY) ty[br * C + bc] = STOP;
      const ar = r + dr * L, ac = c + dc * L;
      if (ar < R && ac < C && ty[ar * C + ac] === EMPTY) ty[ar * C + ac] = STOP;
      words.push({ id, w: e.w, clue: e.c, r, c, d, len: L });
      used.add(e.w);
    }

    function best(e) {
      let top = null, ts = -1;
      for (let k = 0; k < e.w.length; k++) {
        const cells = byLetter[e.w[k]];
        if (!cells) continue;
        for (const i of cells) {
          const r = (i / C) | 0, c = i % C;
          for (let d = 0; d < 2; d++) {
            const sr = d ? r - k : r, sc = d ? c : c - k;
            const x = check(e.w, sr, sc, d);
            if (x < 1) continue;
            let s = x * 10 + rand() * 4;
            if (arrow) {
              const t = ty[(sr - d) * C + sc - (1 - d)];
              if (t === CLUE) s += 6; else if (t === STOP) s += 4;
            }
            if (s > ts) { ts = s; top = [sr, sc, d]; }
          }
        }
      }
      return top;
    }

    const pool = shuffle(list.slice(), rand);
    const first = pool.find(e => e.w.length >= 6 && e.w.length <= C - 2) || pool[0];
    const d0 = rand() < 0.5 ? 1 : 0;
    if (d0) place(first, 1 + ((rand() * (R - first.w.length - 1)) | 0), (C / 2) | 0, 1);
    else place(first, (R / 2) | 0, 1 + ((rand() * (C - first.w.length - 1)) | 0), 0);

    for (let pass = 0; pass < 6; pass++) {
      const order = pass === 0
        ? pool.slice().sort((a, b) => b.w.length - a.w.length + (rand() - 0.5) * 6)
        : shuffle(pool.slice(), rand);
      let n = 0;
      for (const e of order) {
        if (used.has(e.w)) continue;
        const p = best(e);
        if (p) { place(e, p[0], p[1], p[2]); n++; }
      }
      if (!n) break;
    }
    let filled = 0;
    for (let i = 0; i < N; i++) if (ty[i] === LET || ty[i] === CLUE) filled++;
    return { ch, ty, aw, dw, cA, cD, words, filled };
  }

  // R x C = 21 x 15 has the proportions of an A4 page.
  function make(list, seed, style, R = 21, C = 15, tries = 8) {
    let bestG = null;
    for (let t = 0; t < tries; t++) {
      const gr = attempt(list, R, C, style, rng(seed + t * 7919));
      if (!bestG || gr.filled > bestG.filled) bestG = gr;
    }
    const { ch, ty, aw, dw, cA, cD, words } = bestG;
    // Newspaper numbering: left-to-right, top-to-bottom.
    const num = new Int16Array(R * C);
    let n = 0;
    for (let i = 0; i < R * C; i++) {
      const sa = aw[i] !== -1 && words[aw[i]].r * C + words[aw[i]].c === i;
      const sd = dw[i] !== -1 && words[dw[i]].r * C + words[dw[i]].c === i;
      if (sa || sd) num[i] = ++n;
    }
    for (const w of words) w.num = num[w.r * C + w.c];
    return { R, C, style, ch, ty, aw, dw, cA, cD, num, words, seed };
  }

  g.Gen = { make, parse, hash, rng, norm, EMPTY, LET, STOP, CLUE };
})(typeof window !== 'undefined' ? window : globalThis);
