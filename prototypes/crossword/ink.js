// Tiny capital-letter handwriting recogniser for the prototype ($P point-cloud matcher).
// The real Android app would use Google ML Kit Digital Ink Recognition instead.
(function (g) {
  const NP = 32;

  function arc(cx, cy, rx, ry, a0, a1, n = 14) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
      out.push([cx + rx * Math.cos(a), cy - ry * Math.sin(a)]);
    }
    return out;
  }
  const O = () => arc(0.4, 0.5, 0.4, 0.5, 90, 450, 24);

  // Letter shapes in a 0..1 box, y pointing down. Several entries = variants.
  const T = {
    A: [[[[0, 1], [0.4, 0], [0.8, 1]], [[0.18, 0.6], [0.62, 0.6]]]],
    B: [[[[0, 0], [0, 1]], [[0, 0], [0.4, 0], ...arc(0.4, 0.25, 0.3, 0.25, 90, -90), [0, 0.5]],
      [[0, 0.5], [0.45, 0.5], ...arc(0.45, 0.75, 0.3, 0.25, 90, -90), [0, 1]]]],
    C: [[arc(0.45, 0.5, 0.45, 0.5, 45, 315, 20)]],
    D: [[[[0, 0], [0, 1]], [[0, 0], [0.25, 0], ...arc(0.25, 0.5, 0.45, 0.5, 90, -90), [0, 1]]]],
    E: [[[[0.7, 0], [0, 0], [0, 1], [0.7, 1]], [[0, 0.5], [0.55, 0.5]]],
      [[[0.7, 0], [0, 0], [0, 0.5], [0.55, 0.5]], [[0, 0.5], [0, 1], [0.7, 1]]]],
    F: [[[[0.7, 0], [0, 0], [0, 1]], [[0, 0.5], [0.55, 0.5]]]],
    G: [[arc(0.45, 0.5, 0.45, 0.5, 45, 355, 20), [[0.5, 0.55], [0.9, 0.55], [0.9, 0.95]]],
      [[...arc(0.45, 0.5, 0.45, 0.5, 45, 360, 20), [0.5, 0.5]]]],
    H: [[[[0, 0], [0, 1]], [[0.7, 0], [0.7, 1]], [[0, 0.5], [0.7, 0.5]]]],
    I: [[[[0.5, 0], [0.5, 1]]], [[[0.2, 0], [0.8, 0]], [[0.5, 0], [0.5, 1]], [[0.2, 1], [0.8, 1]]]],
    J: [[[[0.7, 0], [0.7, 0.7], ...arc(0.4, 0.7, 0.3, 0.3, 0, -180)]],
      [[[0.3, 0], [0.9, 0]], [[0.7, 0], [0.7, 0.7], ...arc(0.4, 0.7, 0.3, 0.3, 0, -180)]]],
    K: [[[[0, 0], [0, 1]], [[0.7, 0], [0, 0.55], [0.7, 1]]],
      [[[0, 0], [0, 1]], [[0.7, 0], [0, 0.55]], [[0.2, 0.42], [0.7, 1]]]],
    L: [[[[0, 0], [0, 1], [0.6, 1]]]],
    M: [[[[0, 1], [0, 0], [0.4, 0.6], [0.8, 0], [0.8, 1]]], [[[0, 1], [0, 0], [0.4, 1], [0.8, 0], [0.8, 1]]]],
    N: [[[[0, 1], [0, 0], [0.7, 1], [0.7, 0]]]],
    O: [[O()]],
    P: [[[[0, 0], [0, 1]], [[0, 0], [0.4, 0], ...arc(0.4, 0.25, 0.3, 0.25, 90, -90), [0, 0.5]]]],
    Q: [[O(), [[0.5, 0.7], [0.9, 1.05]]]],
    R: [[[[0, 0], [0, 1]], [[0, 0], [0.4, 0], ...arc(0.4, 0.25, 0.3, 0.25, 90, -90), [0, 0.5]], [[0.25, 0.5], [0.75, 1]]]],
    S: [[[...arc(0.4, 0.25, 0.38, 0.25, 20, 270), ...arc(0.4, 0.75, 0.4, 0.25, 90, -160)]]],
    T: [[[[0, 0], [0.8, 0]], [[0.4, 0], [0.4, 1]]]],
    U: [[[[0, 0], [0, 0.65], ...arc(0.35, 0.65, 0.35, 0.35, 180, 360), [0.7, 0]]]],
    V: [[[[0, 0], [0.4, 1], [0.8, 0]]]],
    W: [[[[0, 0], [0.25, 1], [0.5, 0.35], [0.75, 1], [1, 0]]], [[[0, 0], [0.25, 1], [0.5, 0], [0.75, 1], [1, 0]]]],
    X: [[[[0, 0], [0.8, 1]], [[0.8, 0], [0, 1]]]],
    Y: [[[[0, 0], [0.4, 0.5], [0.8, 0]], [[0.4, 0.5], [0.4, 1]]], [[[0, 0], [0.4, 0.5]], [[0.8, 0], [0, 1]]]],
    Z: [[[[0, 0], [0.8, 0], [0, 1], [0.8, 1]]]],
  };

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function pathLen(p) {
    let d = 0;
    for (let i = 1; i < p.length; i++) if (p[i].id === p[i - 1].id) d += dist(p[i - 1], p[i]);
    return d;
  }

  function resample(src, n) {
    const p = src.map(q => ({ ...q }));
    const I = pathLen(p) / (n - 1);
    let D = 0;
    const out = [p[0]];
    for (let i = 1; i < p.length; i++) {
      if (p[i].id !== p[i - 1].id) continue;
      const d = dist(p[i - 1], p[i]);
      if (D + d >= I && d > 0) {
        const t = (I - D) / d;
        const q = { x: p[i - 1].x + t * (p[i].x - p[i - 1].x), y: p[i - 1].y + t * (p[i].y - p[i - 1].y), id: p[i].id };
        out.push(q);
        p.splice(i, 0, q);
        D = 0;
      } else D += d;
    }
    while (out.length < n) out.push({ ...p[p.length - 1] });
    return out.slice(0, n);
  }

  function normalise(pts) {
    pts = resample(pts, NP);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const s = Math.max(x1 - x0, y1 - y0) || 1;
    pts = pts.map(q => ({ x: (q.x - x0) / s, y: (q.y - y0) / s, id: q.id }));
    let cx = 0, cy = 0;
    for (const q of pts) { cx += q.x; cy += q.y; }
    cx /= pts.length; cy /= pts.length;
    return pts.map(q => ({ x: q.x - cx, y: q.y - cy, id: q.id }));
  }

  function cloudDist(a, b, start) {
    const n = a.length, used = new Uint8Array(n);
    let sum = 0, i = start;
    do {
      let idx = -1, min = Infinity;
      for (let j = 0; j < n; j++) if (!used[j]) { const d = dist(a[i], b[j]); if (d < min) { min = d; idx = j; } }
      used[idx] = 1;
      sum += (1 - ((i - start + n) % n) / n) * min;
      i = (i + 1) % n;
    } while (i !== start);
    return sum;
  }

  function match(a, b) {
    const step = Math.floor(Math.pow(NP, 0.5));
    let min = Infinity;
    for (let i = 0; i < NP; i += step) min = Math.min(min, cloudDist(a, b, i), cloudDist(b, a, i));
    return min;
  }

  const toPts = strokes => strokes.flatMap((s, id) => s.map(([x, y]) => ({ x, y, id })));
  const templates = [];
  for (const [letter, variants] of Object.entries(T))
    for (const v of variants) templates.push({ letter, pts: normalise(toPts(v)) });

  // strokes: [[[x,y],...], ...] in any units. Returns letters, best first.
  function recognise(strokes) {
    const pts = toPts(strokes.filter(s => s.length > 0));
    if (pts.length < 2) return [];
    const cand = normalise(pts), best = {};
    for (const t of templates) {
      const d = match(cand, t.pts);
      if (!(t.letter in best) || d < best[t.letter]) best[t.letter] = d;
    }
    return Object.entries(best).sort((a, b) => a[1] - b[1]).map(e => e[0]);
  }

  g.Ink = { recognise, templates: T };
})(typeof window !== 'undefined' ? window : globalThis);
