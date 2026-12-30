/* ============================================================================
   ARTWORK. Every picture on the table is drawn here with canvas paths: the
   playfield, the frame around it, the backglass, the lit plastics and the
   lettered inserts. No image files. Coordinates are table units with y pointing
   down the screen, so a table point (x, y) is drawn at (x, -y).
   ========================================================================== */
import { makeRng, lerp } from './core.js';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
/** Theme colours come as one value, or as a list that alternates or splits left and right. */
export const pick = (v, i) => Array.isArray(v) ? v[i % v.length] : v;

/* ---- pen helpers. INK is the outline colour of the theme being painted ---- */
let INK = '#000', FONT = 'Michroma';
const P2 = {}, path = d => P2[d] || (P2[d] = new Path2D(d));
/** Fill a path, paint shading clipped inside it, then ink the outline. */
function ink(g, d, fill, lw = 0.06, inner, col = INK) { const p = typeof d === 'string' ? path(d) : d; if (fill) { g.fillStyle = fill; g.fill(p); } if (inner) { g.save(); g.clip(p); inner(); g.restore(); } if (lw) { g.lineJoin = g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = col; g.stroke(p); } }
const oval = (x, y, rx, ry = rx, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot, 0, TAU); return p; };
const disc = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const flat = (g, d, col) => { g.fillStyle = col; g.fill(typeof d === 'string' ? path(d) : d); };
const place = (g, x, y, k, rot, fn, fx = 1) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(k * fx, k); fn(); g.restore(); };
const both = (g, fn) => { fn(1); g.save(); g.scale(-1, 1); fn(-1); g.restore(); };
const ngon = (n, r0, r1, a0 = -HALF) => { const p = new Path2D(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r1 : r0, a = a0 + i * Math.PI / n; p.lineTo(Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); return p; };
const radial = (g, x, y, r0, r1, stops) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
const linear = (g, x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
/** Glowing line: wide faint strokes under a bright core. */
function neon(g, p, col, w = 0.05, core = '#fff') { p = typeof p === 'string' ? path(p) : p; g.save(); g.lineJoin = g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; g.strokeStyle = col; for (const [k, a] of [[9, 0.07], [5, 0.13], [2.6, 0.3]]) { g.globalAlpha = a; g.lineWidth = w * k; g.stroke(p); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.lineWidth = w; g.stroke(p); g.lineWidth = w * 0.35; g.strokeStyle = core; g.globalAlpha = 0.75; g.stroke(p); g.restore(); }
function text(g, s, x, y, size, o = {}) {
  g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(size / 100, size / 100); g.font = `100px "${o.font || FONT}", sans-serif`; g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (o.fit) { const w = g.measureText(s).width, m = o.fit / size * 100; if (w > m) g.scale(m / w, m / w); }
  for (const [w, c, dx = 0, dy = 0] of o.edge || []) { g.lineWidth = w; g.strokeStyle = c; g.strokeText(s, dx, dy); } g.fillStyle = o.fill || '#fff'; if (typeof o.fill === 'function') g.fillStyle = o.fill(g); g.fillText(s, 0, 0); g.restore();
}
/** Letters set along an arc centred on (x, y). */
function arcText(g, s, x, y, r, mid, size, o = {}) { g.save(); g.font = `100px "${FONT}", sans-serif`; const k = size / 100, w = [...s].map(c => g.measureText(c).width * k * 1.06), sum = w.reduce((a, b) => a + b, 0); let a = mid - sum / r / 2; [...s].forEach((c, i) => { a += w[i] / r / 2; text(g, c, x + Math.cos(a) * r, y + Math.sin(a) * r, size, { ...o, rot: a + HALF }); a += w[i] / r / 2; }); g.restore(); }
/** Comic halftone: dots that shrink along a direction. */
function halftone(g, x0, y0, x1, y1, step, size, col) { g.fillStyle = col; let row = 0; for (let y = y0; y <= y1; y += step * 0.87, row++) for (let x = x0 + (row % 2) * step / 2; x <= x1; x += step) { const r = size(x, y); if (r > 0.008) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } } }
function starfield(g, rng, n, x0, y0, x1, y1, cols, big = 0.05) { for (let i = 0; i < n; i++) { g.globalAlpha = rng.range(0.35, 1); disc(g, rng.range(x0, x1), rng.range(y0, y1), Math.pow(rng(), 4) * big + 0.012, rng.pick(cols)); } g.globalAlpha = 1; }
const spark = (g, x, y, r, col, k = 0.13) => place(g, x, y, r, 0, () => flat(g, ngon(4, 1, k), col));

/* ============================================================================
   ILLUSTRATIONS. Each is drawn around its own origin, roughly 2 to 5 units big.
   ========================================================================== */
const flame = (g, w, l, cols) => cols.forEach((c, i) => { const k = 1 - i * 0.24, a = w * k, b = l * (1 - i * 0.2); g.fillStyle = c; g.beginPath(); g.moveTo(-a, 0); g.bezierCurveTo(-a * 1.35, b * 0.35, -a * 0.45, b * 0.6, 0, b); g.bezierCurveTo(a * 0.45, b * 0.6, a * 1.35, b * 0.35, a, 0); g.fill(); });

/** Launch vehicle, nose up. */
function rocket(g) {
  both(g, () => ink(g, 'M.62 .5 C1.2 .75 1.55 1.5 1.5 2.55 L.98 2.05 L.55 1.85Z', '#ff7a1a', 0.05, () => flat(g, 'M.6 .5 C.95 1 1.05 1.6 .98 2.1 L.5 1.9Z', '#b8400a')));
  ink(g, 'M-.42 1.85 L.42 1.85 L.58 2.35 L-.58 2.35Z', '#39455e', 0.05);
  ink(g, 'M0 -2.75 C.52 -2.2 .8 -1.25 .77 -.2 L.62 1.9 L-.62 1.9 L-.77 -.2 C-.8 -1.25 -.52 -2.2 0 -2.75Z', '#eef4ff', 0.06, () => {
    flat(g, 'M.18 -2.9 C.6 -1.6 .4 .5 .22 2 L1 2 L1 -2.9Z', '#8fb0e6'); flat(g, 'M.5 -2.9 C.8 -1.6 .66 .5 .48 2 L1 2 L1 -2.9Z', '#3f66b4'); flat(g, 'M-.62 -1.2 C-.62 -.4 -.56 .7 -.48 1.7 L-.38 1.7 C-.46 .6 -.5 -.5 -.46 -1.3Z', '#ffffff');
    g.fillStyle = '#ff7a1a'; g.fillRect(-1, -3, 2, 1.28); g.fillStyle = '#b8400a'; g.fillRect(0.28, -3, 1, 1.28); g.fillStyle = '#ffd08a'; g.fillRect(-0.46, -2.6, 0.1, 0.8); g.fillStyle = INK; g.fillRect(-1, -1.74, 2, 0.06); g.fillStyle = '#1b57c8'; g.fillRect(-1, 1.42, 2, 0.3); g.fillStyle = '#ff7a1a'; g.fillRect(-1, 1.24, 2, 0.1);
  });
  ink(g, oval(0, -1.16, 0.3), '#ff9a3c', 0.05); ink(g, oval(0, -1.16, 0.2), radial(g, -0.06, -1.22, 0, 0.24, [[0, '#d8f2ff'], [0.5, '#3f9dff'], [1, '#0c3a9c']]), 0.035);
}
/** Blue marble with cloud bands and a sunrise rim. */
function marble(g, r, rng, rim = -2.2) {
  g.save(); g.shadowColor = '#3f9dff'; g.shadowBlur = 90; disc(g, 0, 0, r, '#0c46b4'); g.restore(); g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); const rx = Math.cos(rim) * r, ry = Math.sin(rim) * r;
  g.fillStyle = radial(g, rx * 0.7, ry * 0.7, 0, r * 1.9, [[0, '#58c2ff'], [0.28, '#1c78ea'], [0.6, '#0a3596'], [1, '#030d36']]); g.fillRect(-r, -r, r * 2, r * 2);
  for (let k = 0; k < 7; k++) { const a = rng() * TAU, d = Math.sqrt(rng()) * r * 0.95, x = Math.cos(a) * d, y = Math.sin(a) * d, s = r * rng.range(0.14, 0.34); g.globalAlpha = 0.5; g.fillStyle = '#062a78'; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60 * TAU, q = s * (0.8 + 0.2 * Math.sin(t * 2 + k) + 0.14 * Math.sin(t * 3 + k * 2) + 0.06 * Math.sin(t * 7 + k)); g.lineTo(x + Math.cos(t) * q * 1.5, y + Math.sin(t) * q); } g.fill(); }
  g.globalAlpha = 0.34; g.strokeStyle = '#dff1ff'; g.lineCap = 'round'; for (let k = 0; k < 34; k++) { const y = rng.range(-1, 1) * r, x = rng.range(-1, 1) * r, l = rng.range(0.1, 0.5) * r; g.lineWidth = r * rng.range(0.008, 0.035); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - r * 0.05, x + l, y + r * rng.range(-0.04, 0.04)); g.stroke(); }
  g.globalAlpha = 0.9; for (let k = 0; k < 90; k++) { const x = -rx * rng.range(0.1, 0.9) + rng.range(-0.7, 0.7) * r, y = -ry * rng.range(0.1, 0.9) + rng.range(-0.7, 0.7) * r; disc(g, x, y, r * rng.range(0.002, 0.007), '#ffb04a'); } g.globalAlpha = 1; g.restore();
  g.save(); g.lineCap = 'round'; for (const [w, a, c] of [[0.16, 0.2, '#ff7a1a'], [0.08, 0.45, '#ffa04a'], [0.026, 1, '#fff0d0']]) { g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = r * w; g.beginPath(); g.arc(0, 0, r, rim - 0.95, rim + 0.95); g.stroke(); } g.restore();
}
/** Banded planet with a tilted ring, in flat inks. */
function ringed(g, cols, ring = '#fff', rot = -0.35, lw = 0.05) {
  g.save(); g.rotate(rot); const half = (a, b) => { g.lineCap = 'butt'; for (const [k, w, c] of [[1.62, 0.3, INK], [1.62, 0.2, ring], [1.7, 0.05, cols[0]]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, k, k * 0.27, 0, a, b); g.stroke(); } };
  half(Math.PI, TAU); ink(g, oval(0, 0, 1), cols[0], lw, () => { cols.forEach((c, i) => { if (!i) return; g.fillStyle = c; const y = -0.86 + i * 0.36; g.beginPath(); g.moveTo(-1.1, y); g.quadraticCurveTo(0, y + 0.16, 1.1, y); g.lineTo(1.1, y + 0.18); g.quadraticCurveTo(0, y + 0.34, -1.1, y + 0.18); g.fill(); }); g.globalAlpha = 0.3; flat(g, 'M.25 -1.1 C.75 -.4 .7 .5 .1 1.1 L1.2 1.1 L1.2 -1.1Z', INK); g.globalAlpha = 0.7; flat(g, oval(-0.45, -0.5, 0.2, 0.1, -0.7), '#fff'); g.globalAlpha = 1; }); half(0, Math.PI); g.restore();
}
/** Flagship from above, nose up. */
function flagship(g) {
  both(g, () => {
    place(g, 1.02, 2.05, 1, 0, () => { flame(g, 0.24, 1.15, ['#ff3b30', '#ff9a1a', '#fff3a8']); }); ink(g, 'M.3 -.55 L3.1 1.15 L3.35 2.1 L1.7 1.75 L.3 1.75Z', '#f4f1ff', 0.07, () => { flat(g, 'M.3 .55 L3.4 1.95 L3.4 2.2 L.3 2.2Z', '#a99be0'); flat(g, 'M1.55 -.2 L2.05 .1 L2.35 2.2 L1.75 2.2Z', '#ff3b30'); flat(g, 'M2.2 .1 L2.45 .3 L2.75 2.2 L2.5 2.2Z', '#ffd21a'); });
    ink(g, 'M3.02 .35 L3.32 .35 L3.4 2.4 L2.98 2.4Z', '#ff3b30', 0.06); ink(g, 'M2.95 1.1 L3.42 1.1 L3.42 1.55 L2.95 1.55Z', '#ffd21a', 0.05); ink(g, 'M.72 .9 L1.34 .9 L1.42 2.1 L.62 2.1Z', '#5b25c2', 0.06, () => flat(g, 'M1.1 .8 L1.5 .8 L1.5 2.2 L1.18 2.2Z', '#35108a')); ink(g, 'M.62 1.86 L1.42 1.86 L1.36 2.16 L.68 2.16Z', '#ffd21a', 0.05);
  });
  ink(g, 'M0 -2.9 C.36 -2.3 .62 -1.3 .64 -.2 L.56 2 L-.56 2 L-.64 -.2 C-.62 -1.3 -.36 -2.3 0 -2.9Z', '#ffffff', 0.075, () => { flat(g, 'M.2 -3 C.5 -1.6 .34 .6 .26 2.2 L1 2.2 L1 -3Z', '#bdb0ee'); g.fillStyle = '#ff3b30'; g.fillRect(-1, -3.1, 2, 1.1); g.fillStyle = '#a8140c'; g.fillRect(0.16, -3.1, 1, 1.1); g.fillStyle = INK; g.fillRect(-1, -2.02, 2, 0.06); });
  ink(g, 'M0 -1.8 C.3 -1.5 .34 -1 .3 -.62 L-.3 -.62 C-.34 -1 -.3 -1.5 0 -1.8Z', '#19c3d6', 0.055, () => { flat(g, 'M.05 -1.9 L.4 -1.9 L.4 -.5 L.12 -.5Z', '#0a7fa8'); flat(g, 'M-.2 -1.3 L-.08 -1.55 L-.08 -.9 L-.2 -.8Z', '#d6fbff'); });
}
/** Burning rock with a three-colour tail streaming up and to the right. */
function comet(g) {
  ink(g, 'M-.75 -.35 C-.2 -1 1 -1.7 3.2 -2.6 C2.4 -1.8 2 -1.5 1.7 -1.15 C2.3 -1.3 2.9 -1.35 3.4 -1.3 C2.2 -.7 1.3 .2 .45 .75Z', '#ff3b30', 0.07, () => { flat(g, 'M-.7 -.2 C0 -.8 1 -1.4 2.4 -2 C1.7 -1.2 1.4 -.9 1.2 -.62 C1.7 -.75 2 -.8 2.3 -.8 C1.5 -.3 .9 .2 .4 .6Z', '#ff9a1a'); flat(g, 'M-.6 0 C0 -.5 .6 -.9 1.4 -1.2 C1 -.7 .8 -.3 .3 .4Z', '#fff3a8'); });
  ink(g, oval(-0.2, 0.2, 0.82), '#7a4bd0', 0.075, () => { flat(g, 'M.1 -.8 C.7 -.2 .5 .7 -.2 1.1 L1 1.1 L1 -.8Z', '#4a2298'); for (const [x, y, r] of [[-0.55, 0, 0.2], [-0.05, 0.5, 0.17], [0.12, -0.14, 0.13], [-0.55, 0.55, 0.11]]) { disc(g, x, y, r, '#35108a'); disc(g, x + 0.03, y + 0.04, r * 0.78, '#9d74e8'); } });
}
/** Spacewalker waving. */
function astronaut(g) {
  ink(g, 'M-.62 -.1 L.62 -.1 L.62 .95 L-.62 .95Z', '#8f86b8', 0.06); for (const s of [-1, 1]) { ink(g, s < 0 ? 'M-.42 .2 C-.95 .05 -1.2 -.35 -1.22 -.85 L-.86 -.9 C-.82 -.5 -.6 -.2 -.3 -.12Z' : 'M.42 .15 C.9 .3 1.15 .65 1.2 1.05 L.86 1.2 C.78 .85 .55 .62 .3 .6Z', '#fff', 0.06); ink(g, `M${0.06 * s} .95 L${0.52 * s} .9 L${0.62 * s} 1.75 L${0.14 * s} 1.8Z`, '#fff', 0.06, () => flat(g, `M${0.38 * s} .8 L${0.7 * s} .8 L${0.7 * s} 1.9 L${0.44 * s} 1.9Z`, '#c9c0ee')); ink(g, `M${0.1 * s} 1.72 L${0.7 * s} 1.66 L${0.78 * s} 2.02 L${0.08 * s} 2.06Z`, '#ff3b30', 0.06); }
  ink(g, 'M-.5 -.2 L.5 -.2 L.56 1.05 L-.56 1.05Z', '#fff', 0.065, () => flat(g, 'M.22 -.3 L.7 -.3 L.7 1.2 L.28 1.2Z', '#c9c0ee')); ink(g, 'M-.3 .3 L.3 .3 L.3 .68 L-.3 .68Z', '#ffd21a', 0.045); disc(g, -0.12, 0.49, 0.07, '#ff3b30'); disc(g, 0.12, 0.49, 0.07, '#19c3d6'); ink(g, oval(-1.06, -0.98, 0.2), '#ff3b30', 0.055); ink(g, oval(1.06, 1.22, 0.19), '#ff3b30', 0.055);
  ink(g, oval(0, -0.72, 0.68), '#fff', 0.07); ink(g, oval(0, -0.7, 0.5, 0.42), '#ff9a1a', 0.055, () => { flat(g, 'M-.6 -.5 L.6 -1.3 L.6 -1.6 L-.6 -1.6Z', '#fff3a8'); flat(g, 'M-.6 -.3 Q0 -.62 .6 -.4 L.6 0 L-.6 0Z', '#c22a1a'); }); flat(g, oval(-0.24, -0.88, 0.1, 0.05, -0.6), '#fff');
}
function satellite(g, a = '#19c3d6', b = '#ffd21a') {
  g.strokeStyle = INK; g.lineWidth = 0.09; g.beginPath(); g.moveTo(-1.5, 0); g.lineTo(1.5, 0); g.stroke(); for (const s of [-1, 1]) { const p = new Path2D(); p.rect(s < 0 ? -1.75 : 0.62, -0.42, 1.13, 0.84); ink(g, p, a, 0.055, () => { g.fillStyle = '#ffffff66'; g.fillRect(-2, -0.42, 4, 0.24); }); g.lineWidth = 0.03; for (let i = 1; i < 4; i++) { const x = s * (0.62 + i * 0.283); g.beginPath(); g.moveTo(x, -0.42); g.lineTo(x, 0.42); g.stroke(); } }
  ink(g, 'M-.4 -.5 L.4 -.5 L.4 .5 L-.4 .5Z', b, 0.06, () => flat(g, 'M.1 -.6 L.6 -.6 L.6 .6 L.1 .6Z', '#00000033')); ink(g, 'M-.44 -.62 Q0 -.2 .44 -.62Z', '#fff', 0.05); g.beginPath(); g.moveTo(0, -0.45); g.lineTo(0, -0.95); g.lineWidth = 0.05; g.stroke(); disc(g, 0, -0.98, 0.08, '#ff3b30');
}
function saucer(g, hull = '#ff3b30', dome = '#9af26a') {
  ink(g, 'M-.55 -.12 C-.5 -.75 .5 -.75 .55 -.12Z', dome, 0.06, () => flat(g, oval(-0.2, -0.42, 0.1, 0.16, 0.4), '#fff')); ink(g, oval(0, 0.08, 1.2, 0.36), hull, 0.07, () => { flat(g, 'M-1.3 .1 Q0 .42 1.3 .1 L1.3 .6 L-1.3 .6Z', '#00000044'); }); for (const x of [-0.8, -0.28, 0.28, 0.8]) ink(g, oval(x, 0.14 - x * x * 0.08, 0.1), '#ffe14d', 0.035);
}

/* ---- the Critter Quest cast ---- */
const eye = (g, x, y, r, dx = 0.1, dy = 0) => { ink(g, oval(x, y, r), '#fff', 0.05); disc(g, x + r * dx, y + r * (0.12 + dy), r * 0.58, INK); disc(g, x + r * (dx - 0.2), y - r * 0.16, r * 0.22, '#fff'); };
const grin = (g, d, tongue = '#ff6a8a', teeth) => ink(g, d, '#5c0f28', 0.05, () => { flat(g, oval(0, 0.82, 0.3, 0.2), tongue); teeth && teeth.forEach(t => flat(g, t, '#fff')); });
export const CRITTERS = {
  /** Mossy: green bean, three eyes on stalks. */
  mossy(g) {
    for (const [x, y, dx] of [[-0.42, -0.35, -0.24], [0, -0.45, 0], [0.42, -0.35, 0.24]]) { g.lineCap = 'round'; g.lineWidth = 0.23; g.strokeStyle = INK; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y - 0.52 - (dx ? 0 : 0.15)); g.stroke(); g.lineWidth = 0.13; g.strokeStyle = '#2fb24a'; g.stroke(); }
    both(g, () => ink(g, 'M.7 .1 C1.05 .05 1.2 .3 1.12 .55 C1 .6 .85 .5 .7 .5Z', '#2fb24a', 0.05)); for (const s of [-1, 1]) ink(g, oval(0.4 * s, 0.96, 0.26, 0.14), '#1c7a34', 0.05);
    ink(g, 'M0 -.6 C.55 -.6 .86 -.2 .86 .3 C.86 .8 .5 .98 0 .98 C-.5 .98 -.86 .8 -.86 .3 C-.86 -.2 -.55 -.6 0 -.6Z', '#4fd84a', 0.065, () => { flat(g, 'M.3 -.7 C.75 -.1 .7 .7 .2 1.1 L1 1.1 L1 -.7Z', '#2a9c3c'); flat(g, oval(0, 0.72, 0.5, 0.34), '#d8ff8a'); for (const [x, y, r] of [[-0.6, -0.1, 0.1], [-0.42, -0.32, 0.06], [0.62, 0.02, 0.08]]) disc(g, x, y, r, '#1c7a34'); });
    grin(g, 'M-.5 .02 Q0 .2 .5 .02 Q.42 .56 0 .56 Q-.42 .56 -.5 .02Z', '#ff6a8a', ['M-.3 .06 L-.12 .1 L-.2 .26Z', 'M.12 .1 L.3 .06 L.2 .26Z']); eye(g, -0.66, -0.94, 0.25, 0.2); eye(g, 0.66, -0.94, 0.25, -0.2); eye(g, 0, -1.16, 0.3, 0);
  },
  /** Bloop: blue bell with stubby tentacles. */
  bloop(g) {
    ink(g, 'M-.82 .2 C-.86 -.7 -.45 -1.08 0 -1.08 C.45 -1.08 .86 -.7 .82 .2 C.98 .5 .95 .85 .72 .92 C.5 .96 .5 .62 .42 .55 C.36 .75 .32 1.05 0 1.05 C-.32 1.05 -.36 .75 -.42 .55 C-.5 .62 -.5 .96 -.72 .92 C-.95 .85 -.98 .5 -.82 .2Z', '#3aa8ff', 0.065, () => { flat(g, 'M.36 -1.2 C.8 -.4 .6 .5 .5 1.2 L1.1 1.2 L1.1 -1.2Z', '#1560c4'); flat(g, oval(-0.38, -0.74, 0.22, 0.12, -0.6), '#c4ecff'); for (const [x, y, r] of [[0.1, -0.86, 0.09], [0.34, -0.72, 0.06], [-0.62, 0.1, 0.06], [0.62, 0.1, 0.06]]) disc(g, x, y, r, '#bfeaff'); });
    eye(g, -0.32, -0.26, 0.27, 0.12, 0.05); eye(g, 0.32, -0.26, 0.27, -0.12, 0.05); g.fillStyle = '#ff8ab4aa'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(0.58 * s, 0.08, 0.12, 0.07, 0, 0, TAU); g.fill(); } grin(g, 'M-.18 .1 Q0 .2 .18 .1 Q.16 .36 0 .36 Q-.16 .36 -.18 .1Z');
  },
  /** Ember: red burr with yellow horns and a bad temper. */
  ember(g) {
    both(g, () => ink(g, 'M.42 -.62 C.62 -1 .95 -1.05 1.08 -1.35 C1.24 -.95 1.1 -.55 .74 -.36Z', '#ffd42a', 0.055)); for (const s of [-1, 1]) ink(g, oval(0.36 * s, 0.98, 0.24, 0.13), '#8f1420', 0.05); g.save(); g.scale(0.98, 0.98); ink(g, ngon(13, 1.02, 0.8), '#ff4a2a', 0.065, () => { flat(g, 'M.3 -1.1 C.8 -.3 .7 .6 .2 1.2 L1.2 1.2 L1.2 -1.1Z', '#b81a24'); flat(g, oval(0, 0.6, 0.5, 0.34), '#ff9a3a'); }); g.restore();
    eye(g, -0.3, -0.18, 0.25, 0.2, 0.1); eye(g, 0.3, -0.18, 0.25, -0.2, 0.1); g.lineCap = 'round'; g.lineWidth = 0.12; g.strokeStyle = INK; g.beginPath(); g.moveTo(-0.62, -0.58); g.lineTo(-0.1, -0.38); g.moveTo(0.62, -0.58); g.lineTo(0.1, -0.38); g.stroke();
    ink(g, 'M-.46 .22 Q0 .34 .46 .22 Q.4 .66 0 .66 Q-.4 .66 -.46 .22Z', '#5c0f28', 0.05, () => { flat(g, 'M-.42 .2 L-.24 .24 L-.3 .44Z M-.12 .26 L.1 .26 L0 .48Z M.24 .24 L.42 .2 L.3 .44Z', '#fff'); });
  },
  /** Pip: yellow chick in a bubble helmet. */
  pip(g) {
    g.strokeStyle = INK; g.lineWidth = 0.07; g.beginPath(); g.moveTo(0, -1); g.lineTo(0.14, -1.34); g.stroke(); ink(g, oval(0.16, -1.4, 0.12), '#ff4a2a', 0.05); both(g, () => ink(g, 'M.62 .1 C1 0 1.15 .3 1.05 .6 C.9 .72 .72 .62 .6 .5Z', '#e89a10', 0.05)); for (const s of [-1, 1]) ink(g, `M${0.1 * s} .85 L${0.5 * s} .85 L${0.56 * s} 1.04 L${0.06 * s} 1.04Z`, '#ff8a1a', 0.05);
    ink(g, oval(0, 0.1, 0.78, 0.82), '#ffd42a', 0.065, () => { flat(g, 'M.28 -.9 C.7 -.2 .62 .5 .2 1 L1 1 L1 -.9Z', '#e89a10'); flat(g, oval(0, 0.55, 0.44, 0.34), '#fff4b0'); }); ink(g, 'M-.1 -.66 C-.24 -.95 -.02 -1 0 -.78 C.1 -1 .3 -.86 .12 -.64Z', '#ffd42a', 0.045); eye(g, -0.3, -0.14, 0.22, 0.12); eye(g, 0.3, -0.14, 0.22, -0.12); ink(g, 'M-.26 .16 Q0 .02 .26 .16 Q0 .52 -.26 .16Z', '#ff8a1a', 0.05, () => flat(g, 'M-.3 .2 Q0 .26 .3 .2 L.3 .5 L-.3 .5Z', '#c04a0a'));
    g.save(); g.globalAlpha = 0.28; flat(g, oval(0, -0.12, 0.98), '#bfeaff'); g.globalAlpha = 1; ink(g, oval(0, -0.12, 0.98), null, 0.05); g.strokeStyle = '#fff'; g.lineWidth = 0.08; g.lineCap = 'round'; g.beginPath(); g.arc(0, -0.12, 0.8, 3.5, 4.3); g.stroke(); g.restore(); ink(g, 'M-.74 .55 Q0 .88 .74 .55 L.68 .78 Q0 1.06 -.68 .78Z', '#e5252f', 0.05);
  },
};

/* ============================================================================
   INSERTS. One list drives the sockets in the paint, the glowing shapes and
   the lamp logic. `w` and `h` are in table units.
   ========================================================================== */
const WORDS = { launch: { lane: 'SKY', warp: '123' }, comet: { lane: 'ZAP', warp: 'POW' }, critter: { lane: 'ZOO', warp: 'YUM' } };
export function planLamps(id, T, L) {
  const c = T.lamps, W = WORDS[id], out = [], add = (key, k, x, y, w, h, col, o) => out.push({ id: key, k, x, y, w, h, col, rot: 0, ...o });
  L.lanes.forEach(([x, y], i) => add('lane' + i, 'dot', x, y, 0.56, 0.56, c.lane, { s: W.lane[i] }));
  [-1, 1].forEach((s, i) => { const q = 'LR'[i]; add('orbit' + q, 'arrow', 4.44 * s, 1.92, 0.62, 0.7, pick(c.orbit, i)); add('ramp' + q, 'arrow', 2.27 * s, 1.62, 0.74, 0.7, pick(c.ramp, i), { rot: -0.09 * s }); add('ramp2' + q, 'arrow', 2.2 * s, 0.94, 0.62, 0.58, pick(c.ramp, i), { rot: -0.09 * s });
    const tr = Array.isArray(c.trail[0]) ? c.trail[i] : c.trail; for (let k = 0; k < 5; k++) add('tr' + q + k, 'gem', (2.12 - k * 0.09) * s, 0.36 - k * 0.52, 0.34, 0.34, pick(tr, k)); });
  add('well', 'arrow', 0, 2.2, 0.7, 0.66, c.well); add('well2', 'arrow', 0, 1.56, 0.58, 0.54, c.well);
  for (const [n, list, col] of [['drop', L.drops, c.drop], ['arm', L.arms, c.arm]]) list.forEach((d, i) => add(n + i, 'dot', d.cx + d.nx * 0.58, d.cy + d.ny * 0.58, 0.54, 0.54, col, { s: String(3 - i) }));
  const warp = { launch: [[0, -2.36], [0, -1.74], [0, -1.12]], comet: [[0, -2.5], [0, -1.86], [0, -1.22]], critter: [[-0.72, -3.42], [0, -3.52], [0.72, -3.42]] }[id]; warp.forEach(([x, y], i) => add('warp' + i, 'dot', x, y, 0.54, 0.54, c.warp, { s: W.warp[id === 'critter' ? i : 2 - i] }));
  [['multi', 'Multiball'], ['jack', 'Jackpot'], ['extra', 'Extra ball'], ['skill', 'Skill shot'], ['nova', 'Nova'], ['boss', 'Boss']].forEach(([n, s], i) => { const sd = i < 3 ? -1 : 1, k = i % 3; add(n, 'pill', (3.12 - k * 0.05) * sd, -2.62 - k * 0.55, 1.36, 0.43, n === 'boss' ? c.boss : n === 'extra' ? c.extra : c.feat, { s, rot: 0.09 * sd }); });
  [-1.3, -0.45, 0.45, 1.3].forEach((x, i) => add('w' + i, i < 3 ? 'dot' : 'star', x, -4.38 - x * x * 0.09, i < 3 ? 0.54 : 0.74, i < 3 ? 0.54 : 0.74, i < 3 ? c.wave : c.boss, { s: i < 3 ? String(i + 1) : '!' }));
  [160, 125, 90, 55, 20].forEach((a, i) => add('mult' + (i + 2), 'dot', Math.cos(a * Math.PI / 180) * 1.34, -6.78 + Math.sin(a * Math.PI / 180) * 1.34, 0.56, 0.56, pick(c.mult, i), { s: i + 2 + 'x' }));
  add('save', 'dot', 0, -7.98, 1, 1, c.save, { s: 'Shoot\nagain' }); add('kick', 'dot', -4.6, -7.1, 0.56, 0.56, c.kick, { s: 'K' }); return out;
}
const shapeOf = (k, w, h) => { const p = new Path2D(), a = w / 2, b = h / 2; if (k === 'arrow') { p.moveTo(0, -b); p.lineTo(a, b * 0.62); p.lineTo(a * 0.36, b * 0.62); p.lineTo(a * 0.36, b); p.lineTo(-a * 0.36, b); p.lineTo(-a * 0.36, b * 0.62); p.lineTo(-a, b * 0.62); p.closePath(); } else if (k === 'pill') { const r = 0.09; p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.lineTo(a, -b + r); p.lineTo(a, b - r); p.lineTo(a - r, b); p.lineTo(-a + r, b); p.lineTo(-a, b - r); p.lineTo(-a, -b + r); p.closePath(); } else if (k === 'star') p.addPath(ngon(8, a, a * 0.72)); else p.ellipse(0, 0, a, b, 0, 0, TAU); return p; };
/** Greyscale atlas: white glows, black letters stay dark. Each lamp gets a cell; `uv` is [u0, v0, u1, v1]. */
export function paintInserts(T, lamps) {
  FONT = T.font; const S = 1024, k = 158, pad = 5, [c, g] = mk(S, S / 2); let x = 0, y = 0, row = 0; const seen = {};
  for (const l of lamps) {
    const key = l.k + l.w + (l.s || ''); if (seen[key]) { l.uv = seen[key]; continue; } const w = Math.ceil(l.w * k) + pad * 2, h = Math.ceil(l.h * k) + pad * 2; if (x + w > S) { x = 0; y += row; row = 0; } g.save(); g.translate(x + w / 2, y + h / 2); g.scale(k, k); const p = shapeOf(l.k, l.w, l.h), r = Math.max(l.w, l.h) / 2;
    g.fillStyle = radial(g, 0, 0, 0, r, [[0, '#ffffff'], [0.55, '#e2e2e2'], [1, '#9a9a9a']]); g.fill(p); g.save(); g.clip(p); g.globalAlpha = 0.16; g.fillStyle = '#000'; for (let i = 0; i < 24; i += 2) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 1.5, i / 24 * TAU, (i + 1) / 24 * TAU); g.fill(); } g.restore();
    if (l.s) { const q = l.s.split('\n'); q.forEach((s, i) => text(g, s, 0, (i - (q.length - 1) / 2) * 0.24 + 0.015, l.k === 'pill' ? 0.24 : q.length > 1 ? 0.21 : 0.36, { fill: '#050505', edge: [[FONT === 'Michroma' ? 9 : 1, '#050505']], fit: l.k === 'pill' ? l.w - 0.16 : l.w * 0.78 })); }
    g.restore(); l.uv = seen[key] = [x / S, 1 - (y + h) / (S / 2), (x + w) / S, 1 - y / (S / 2)]; l.pw = w / k; l.ph = h / k; x += w; row = Math.max(row, h);
  }
  for (const l of lamps) { l.pw = l.w + pad * 2 / k; l.ph = l.h + pad * 2 / k; } return c;
}
/** The printed socket each insert sits in. */
function sockets(g, lamps, rim, o = {}) { for (const l of lamps) { g.save(); g.translate(l.x, -l.y); g.rotate(-l.rot); const e = l.k === 'gem' ? 0.05 : 0.08, p = shapeOf(l.k, l.w + e * 2, l.h + e * 2), col = typeof rim === 'function' ? rim(l) : rim; if (o.neon) { ink(g, p, INK, 0); neon(g, p, col, 0.045, '#fff0dd'); } else { g.lineJoin = 'round'; g.lineWidth = 0.13; g.strokeStyle = INK; g.stroke(p); ink(g, p, INK, 0.055, null, col); } g.restore(); } }

/* ============================================================================
   PLAYFIELDS
   ========================================================================== */
/** Lane shape from the flippers up to a target: a tapering curve, used for coloured roads and light beams. */
const road = (x0, y0, w0, x1, y1, w1, bend) => { const p = new Path2D(); p.moveTo(x0 - w0, -y0); p.bezierCurveTo(x0 - w0 + bend, -lerp(y0, y1, 0.4), x1 - w1, -lerp(y0, y1, 0.6), x1 - w1, -y1); p.lineTo(x1 + w1, -y1); p.bezierCurveTo(x1 + w1, -lerp(y0, y1, 0.6), x0 + w0 + bend, -lerp(y0, y1, 0.4), x0 + w0, -y0); p.closePath(); return p; };
const orbitPath = r => { const p = new Path2D(); p.moveTo(0.5 - r, 2.4); p.lineTo(0.5 - r, -5.5); p.arc(0.5, -5.5, r, Math.PI, TAU * 0.965); return p; };
const wellRings = (g, L, col, spokes = 20) => { const x = L.well.x, y = -L.well.y; g.strokeStyle = col; for (let k = 1; k <= 8; k++) { g.globalAlpha = 0.75 - k * 0.075; g.lineWidth = 0.028; g.beginPath(); g.arc(x, y, 0.62 + k * 0.05 + k * k * 0.018, 0, TAU); g.stroke(); } for (let k = 0; k < spokes; k++) { g.globalAlpha = 0.45; g.beginPath(); for (let t = 0; t <= 1; t += 0.05) { const r = lerp(0.6, 1.9, t), a = k / spokes * TAU + (1 - t) * 1.5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); } g.globalAlpha = 1; };
const shooter = (g, bg, chev) => { g.fillStyle = bg; g.fillRect(5.16, -5.2, 0.84, 17); g.fillStyle = chev; for (let k = 0; k < 16; k++) { const y = -4.4 + k; g.beginPath(); g.moveTo(5.2, y + 0.42); g.lineTo(5.58, y); g.lineTo(5.96, y + 0.42); g.lineTo(5.96, y + 0.66); g.lineTo(5.58, y + 0.24); g.lineTo(5.2, y + 0.66); g.fill(); } };

const FIELD = {
  launch(g, T, L, lamps, rng) {
    g.fillStyle = linear(g, 0, -11, 0, 11, [[0, '#04102e'], [0.35, '#07225e'], [0.55, '#0b3c9e'], [0.74, '#0a2f86'], [1, '#030b26']]); g.fillRect(-5, -11, 11, 22);
    g.globalCompositeOperation = 'lighter'; const ph = rng() * 6; for (let i = 0; i < 90; i++) { const t = i / 90, warm = rng() < 0.3, x = Math.sin(t * 5 + ph) * 3.6 + rng.range(-1.8, 1.8), y = lerp(-10, 8, t), r = rng.range(0.7, 3); g.fillStyle = radial(g, x, y, 0, r, [[0, warm ? 'rgba(255,110,30,.13)' : 'rgba(40,130,255,.13)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(x - r, y - r, r * 2, r * 2); } g.globalCompositeOperation = 'source-over'; starfield(g, rng, 700, -5, -11, 6, 11, ['#fff', '#bfe0ff', '#ffd9a0'], 0.05); for (let i = 0; i < 14; i++) spark(g, rng.range(-4.6, 4.6), rng.range(-10, 6), rng.range(0.1, 0.3), '#e6f1ff', 0.09);
    // Planet horizon under the flippers, launch light above it.
    g.fillStyle = radial(g, 0, 4.6, 0, 6.2, [[0, 'rgba(255,190,110,.95)'], [0.12, 'rgba(255,130,40,.75)'], [0.4, 'rgba(60,140,255,.42)'], [1, 'rgba(20,60,200,0)']]); g.fillRect(-5, -2, 11, 13); place(g, 0, 11.4, 1, 0, () => marble(g, 6.25, rng, -HALF));
    for (const s of [-1, 1]) for (const [r, a] of [[2.6, 0.9], [3.15, 0.55], [3.7, 0.3]]) { g.globalAlpha = a; const p = new Path2D(); p.arc(0, 1.4, r, s > 0 ? -0.5 : Math.PI - 0.75, s > 0 ? 0.75 : Math.PI + 0.5); neon(g, p, '#58b4ff', 0.03); } g.globalAlpha = 1;
    // Exhaust, then the rocket.
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = linear(g, 0, 2.5, 0, 6.4, [[0, 'rgba(255,220,150,1)'], [0.25, 'rgba(255,130,30,.9)'], [0.7, 'rgba(255,90,10,.35)'], [1, 'rgba(255,90,10,0)']]); g.beginPath(); g.moveTo(-0.5, 2.7); g.quadraticCurveTo(-0.75, 4.4, -1.5, 6.4); g.lineTo(1.5, 6.4); g.quadraticCurveTo(0.75, 4.4, 0.5, 2.7); g.fill(); g.restore(); for (const x of [-0.36, 0, 0.36]) place(g, x, 2.95, 1, 0, () => flame(g, 0.24, x ? 1.7 : 2.3, ['#ff6a10', '#ffb040', '#fff6e0']));
    place(g, 0, 0.9, 0.98, 0, () => rocket(g));
    // Angular lit panels behind the feature inserts, orbit rails and lane borders.
    both(g, () => { ink(g, 'M2.1 2.05 L4.05 1.75 L4.35 3.35 L3.75 4.35 L2.55 4.2 L2.2 3.4Z', '#0b3aa0', 0, () => { g.fillStyle = linear(g, 2, 2, 4.4, 4.4, [[0, '#2f8cff'], [0.5, '#0c46b4'], [1, '#061a56']]); g.fillRect(2, 1.6, 2.6, 3); }); neon(g, 'M2.1 2.05 L4.05 1.75 L4.35 3.35 L3.75 4.35 L2.55 4.2 L2.2 3.4Z', '#ff7a1a', 0.05); neon(g, 'M4.35 4.9 L4.35 6.7 L2.3 8.1', '#2f8cff', 0.05); flat(g, 'M4.75 8.6 L4.95 8.4 L4.95 9.75 L3.7 9.75Z', '#ff7a1a'); neon(g, 'M3.85 -.75 L3.2 .2 L3.2 1.55', '#2f8cff', 0.04); });
    neon(g, orbitPath(5.2), '#ff7a1a', 0.07); neon(g, orbitPath(4.95), '#2f8cff', 0.05); neon(g, orbitPath(4.55), '#2f8cff', 0.03); wellRings(g, L, '#8fd8ff'); shooter(g, '#0a1c4e', '#ff7a1a'); for (let k = 0; k < 16; k++) disc(g, 5.58, -4.05 + k, 0.05, '#fff');
    for (const b of L.bumpers) { disc(g, b.x, -b.y, 1.02, '#04102e'); neon(g, oval(b.x, -b.y, 0.95), '#ff7a1a', 0.06); neon(g, oval(b.x, -b.y, 0.78), '#2f8cff', 0.05); }
    // Compass star between the slingshots.
    place(g, 0, 6.72, 1, 0, () => { neon(g, oval(0, 0, 0.62), '#ffb070', 0.03); flat(g, ngon(4, 0.5, 0.09, -HALF + Math.PI / 4), '#ff9a4a'); flat(g, ngon(4, 0.84, 0.1), '#ffe0b8'); });
    both(g, () => { for (let i = 0; i < 4; i++) flat(g, `M${1.35 + i * 0.32} ${9.05 + i * 0.05} L${1.55 + i * 0.32} ${8.75 + i * 0.02} L${1.68 + i * 0.32} ${8.75 + i * 0.02} L${1.48 + i * 0.32} ${9.05 + i * 0.05}Z`, '#ff7a1a'); });
    sockets(g, lamps, l => l.k === 'gem' ? '#2f8cff' : l.id[0] === 'm' && l.id !== 'multi' || l.k === 'pill' || /drop|ramp|save|w\d/.test(l.id) ? '#ff7a1a' : '#58b4ff', { neon: true });
    const t = (s, x, y, z = 0.3, o) => text(g, s, x, -y, z, { fill: '#ffffff', edge: [[34, INK], [5, '#ffffff']], ...o }); t('Orbit', -4.42, 1.34, 0.24); t('Orbit', 4.42, 1.34, 0.24); t('Reload', -3.12, -0.65, 0.3, { rot: 1.4 }); t('Black hole', 3.12, -0.65, 0.27, { rot: -1.4 }); t('Kickback', -4.55, -8.35, 0.24, { rot: -HALF }); arcText(g, 'Wave', 0, 14.5, 9.52, -HALF, 0.28, { fill: '#ffffff', edge: [[34, INK], [5, '#ffffff']] });
  },

  comet(g, T, L, lamps, rng) {
    g.fillStyle = '#3a1690'; g.fillRect(-5, -11, 11, 22);
    // Ray burst from behind the flagship: yellow core, magenta and violet outer rays.
    const cx = 0, cy = 0.6, n = 22; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - 0.07, b = (i + 1) / (n * 2) * TAU - 0.07; g.fillStyle = i % 2 ? '#ff2f8e' : '#6a2fd0'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16); g.lineTo(cx + Math.cos(b) * 16, cy + Math.sin(b) * 16); g.fill(); }
    halftone(g, -5, -11, 6, 11, 0.24, (x, y) => { const d = Math.hypot(x - cx, (y - cy) * 0.8); return Math.min(0.13, Math.max(0, (d - 4.2) * 0.026)); }, '#2a1180');
    place(g, cx, cy, 1, 0.08, () => { ink(g, ngon(18, 5.5, 3.7), '#19c3d6', 0.09); ink(g, ngon(18, 4.75, 3.2, -HALF + 0.09), '#ffffff', 0.07); ink(g, ngon(18, 4.35, 2.85), '#ffd21a', 0.07); }); g.fillStyle = radial(g, cx, cy, 0.3, 3.2, [[0, '#ffffff'], [0.45, 'rgba(255,246,190,.9)'], [1, 'rgba(255,210,26,0)']]); g.fillRect(-4, -4, 8, 9); halftone(g, -3.4, -2.8, 3.4, 4, 0.2, (x, y) => { const d = Math.hypot(x - cx, y - cy); return d > 3 ? 0 : Math.max(0, (d - 1.5) * 0.045); }, '#ff9a1a');
    // Night sky over the bumpers, cut by a drawn edge.
    ink(g, 'M-5.2 -11.2 L6.2 -11.2 L6.2 -3.6 Q3.6 -4.6 2.1 -2.2 Q0 -1.2 -2.1 -2.2 Q-3.6 -4.6 -5.2 -3.4Z', '#1c0c63', 0.1, () => { halftone(g, -5, -11, 6, -1, 0.22, (x, y) => Math.max(0, 0.1 - Math.abs(y + 5) * 0.018), '#4a22b8'); starfield(g, rng, 150, -5, -11, 6, -2, ['#fff', '#ffe14d', '#9af2ff'], 0.07); for (let i = 0; i < 12; i++) spark(g, rng.range(-4.5, 5), rng.range(-10.2, -4), rng.range(0.14, 0.34), rng.pick(['#fff', '#ffe14d']), 0.2); });
    for (const [r, c] of [[5.2, '#ff3b30'], [4.92, '#ffd21a'], [4.68, '#19c3d6']]) { g.lineWidth = 0.32; g.strokeStyle = INK; g.stroke(orbitPath(r)); g.lineWidth = 0.23; g.strokeStyle = c; g.stroke(orbitPath(r)); } wellRings(g, L, '#5ff0ff', 24);
    // Ringed worlds, satellites and the comet.
    place(g, -3.35, 1.1 - 2.55, 0.52, 0, () => ringed(g, ['#ff5fb0', '#ffa8d4', '#c22a8a', '#ff8ac8'], '#fff3a8', -0.4)); place(g, 3.4, -1.5, 0.46, 0.35, () => satellite(g)); place(g, 0, 0.75, 1, 0, () => flagship(g));
    both(g, () => { ink(g, 'M2.05 2.1 L4.15 1.75 L4.4 3.4 L3.7 4.4 L2.5 4.2 L2.2 3.4Z', '#1c0c63', 0.09); ink(g, 'M2.17 2.2 L4.04 1.9 L4.25 3.35 L3.62 4.24 L2.6 4.07 L2.32 3.35Z', '#ff3b30', 0.05); });
    // Lower stage: swirl of teal and violet, burst plate around the save lamp.
    ink(g, 'M-5.2 4.9 Q-2.6 3.5 0 3.55 Q2.6 3.5 5.2 4.9 L5.2 11.2 L-5.2 11.2Z', '#19c3d6', 0.1, () => { for (let k = 9; k > 0; k--) { disc(g, 0, 8.1, 0.62 + k * 0.62, k % 2 ? '#5b25c2' : '#19c3d6'); g.lineWidth = 0.05; g.strokeStyle = INK; g.beginPath(); g.arc(0, 8.1, 0.62 + k * 0.62, 0, TAU); g.stroke(); } halftone(g, -5, 4, 5, 11, 0.2, (x, y) => Math.max(0, (Math.abs(x) - 2.2) * 0.035), '#140a3399'); });
    place(g, 0, 6.55, 1, 0, () => { ink(g, ngon(12, 0.95, 0.62), '#ffd21a', 0.07); ink(g, ngon(5, 0.52, 0.22), '#ff3b30', 0.05); }); place(g, 0, 7.98, 1, 0.1, () => ink(g, ngon(14, 0.98, 0.72), '#ffffff', 0.07)); place(g, -4.55, 5.1, 0.34, 0.2, () => astronaut(g)); place(g, 4.55, 5.2, 0.34, -0.15, () => saucer(g)); shooter(g, '#ff3b30', '#ffd21a');
    for (const b of L.bumpers) place(g, b.x, -b.y, 1, 0, () => { ink(g, ngon(12, 1.12, 0.82), '#ffd21a', 0.07); ink(g, ngon(12, 0.92, 0.7, -HALF + 0.13), '#ff3b30', 0.05); });
    sockets(g, lamps, l => /mult[2-6]|save/.test(l.id) ? '#ffd21a' : '#fff');
    const t = (s, x, y, z = 0.24, o) => text(g, s, x, -y, z, { fill: '#fff', edge: [[34, INK]], ...o }); t('Orbit', -4.42, 1.34); t('Orbit', 4.42, 1.34); t('Reload', -3.12, -0.65, 0.27, { rot: 1.4, fill: '#ffd21a' }); t('Black hole', 3.12, -0.65, 0.25, { rot: -1.4, fill: '#ffd21a' }); t('Kickback', -4.55, -8.3, 0.22, { rot: -HALF }); arcText(g, 'Wave', 0, 9.2, 5.3, -HALF, 0.28, { fill: '#ffd21a', edge: [[34, INK]] });
  },

  critter(g, T, L, lamps, rng) {
    g.fillStyle = '#1c8cf0'; g.fillRect(-5, -11, 11, 22);
    // Five lanes, one colour each, fan out from the flippers.
    const lanes = [['#2fb24a', '#4fd84a', road(-1.9, -11.6, 1.6, -4.55, 6, 0.95, -1.4)], ['#e5252f', '#ff5a2a', road(1.9, -11.6, 1.6, 4.55, 6, 0.95, 1.4)], ['#1c6ce0', '#3aa8ff', road(-0.95, -11.6, 1.1, -2.42, 7, 1.2, -0.5)], ['#f0a010', '#ffd42a', road(0.95, -11.6, 1.1, 2.42, 7, 1.2, 0.5)], ['#6a2cc8', '#9a5cff', road(0, -11.6, 0.75, 0, 7, 1.32, 0)]];
    for (const [a, b, p] of lanes) { ink(g, p, a, 0.12, () => { g.save(); g.clip(p); g.fillStyle = b; for (let k = 0; k < 22; k++) { g.beginPath(); const y = 9 - k * 0.95; for (let x = -5; x <= 5; x += 0.25) g.lineTo(x, y - Math.cos(x * 0.6) * 0.5); for (let x = 5; x >= -5; x -= 0.25) g.lineTo(x, y + 0.42 - Math.cos(x * 0.6) * 0.5); g.fill(); } g.restore(); }, '#fff'); g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(p); }
    // Sky with clouds and hills behind the bumpers.
    ink(g, 'M-5.2 -11.2 L6.2 -11.2 L6.2 -4.4 C5 -5 4.2 -4 3.3 -4.6 C2.4 -5.3 1.7 -4.3 .9 -4.7 C.3 -5 -.4 -4.9 -1 -4.6 C-1.8 -4.2 -2.4 -5.2 -3.3 -4.6 C-4 -4.1 -4.6 -4.9 -5.2 -4.4Z', '#5cc4ff', 0.09, () => { g.fillStyle = linear(g, 0, -11, 0, -4, [[0, '#0f3fa8'], [0.6, '#2a9cf4'], [1, '#a8ecff']]); g.fillRect(-6, -12, 13, 8.5); starfield(g, rng, 80, -5, -11, 6, -8, ['#fff'], 0.05); for (const [x, y, k] of [[-3.7, -7, 0.6], [4.1, -7.6, 0.55], [0.4, -9.8, 0.5]]) place(g, x, y, k, 0, () => ink(g, 'M-1.4 .5 C-2 .5 -2 -.3 -1.35 -.3 C-1.3 -1 -.4 -1.1 -.1 -.6 C.4 -1.2 1.3 -.8 1.2 -.2 C1.9 -.2 1.9 .5 1.3 .5Z', '#fff', 0.08)); });
    for (const [r, c] of [[5.2, '#e5252f'], [4.95, '#ffc814'], [4.72, '#ffffff']]) { g.lineWidth = 0.3; g.strokeStyle = INK; g.stroke(orbitPath(r)); g.lineWidth = 0.22; g.strokeStyle = c; g.stroke(orbitPath(r)); }
    disc(g, 0, -3.55, 1.72, INK); disc(g, 0, -3.55, 1.62, '#6a2cc8'); wellRings(g, L, '#e8c8ff');
    // Medallion with the cast.
    place(g, 0, 1.05, 1, 0, () => { ink(g, ngon(20, 2.12, 1.86), '#ffc814', 0.08); ink(g, oval(0, 0, 1.72), '#0b1022', 0.05, () => { for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#1c8cf0' : '#5cc4ff'; g.beginPath(); g.moveTo(0, 0.3); g.arc(0, 0.3, 3, i / 24 * TAU, (i + 1) / 24 * TAU); g.fill(); } flat(g, oval(0, 2.1, 2.6, 1.1), '#2fb24a'); place(g, 0.86, -0.42, 0.62, 0.12, () => CRITTERS.pip(g)); place(g, -0.88, -0.36, 0.62, -0.1, () => CRITTERS.bloop(g)); place(g, 0.66, 0.92, 0.7, 0.06, () => CRITTERS.ember(g)); place(g, -0.45, 0.78, 0.84, -0.05, () => CRITTERS.mossy(g)); }); });
    both(g, () => ink(g, 'M2.05 2.1 L4.15 1.75 L4.4 3.4 L3.7 4.4 L2.5 4.2 L2.2 3.4Z', '#0b1022', 0.06, null, '#fff'));
    // Lane badges: leaf, drop, sun, flame.
    const badge = (x, y, col, fn) => place(g, x, y, 1, 0, () => { ink(g, oval(0, 0, 0.4), '#fff', 0.06); ink(g, oval(0, 0, 0.31), col, 0.04); fn(); }); badge(-3.62, 0.15, '#4fd84a', () => flat(g, 'M-.16 .16 C-.22 -.12 .02 -.24 .2 -.2 C.22 .04 .08 .22 -.16 .16Z', '#fff')); badge(3.62, 0.15, '#ff5a2a', () => flat(g, 'M0 -.24 C.2 -.06 .2 .2 0 .22 C-.2 .2 -.2 0 -.08 -.06 C-.06 .02 0 0 0 -.24Z', '#fff'));
    // Paw road and burst around the save lamp.
    disc(g, 0, 6.6, 1.78, INK); disc(g, 0, 6.6, 1.7, '#e5252f'); disc(g, 0, 6.6, 0.98, INK); disc(g, 0, 6.6, 0.92, '#fff'); place(g, 0, 6.66, 1, 0, () => { flat(g, 'M0 -.08 C.4 -.08 .5 .5 .22 .52 C.08 .52 .08 .44 0 .44 C-.08 .44 -.08 .52 -.22 .52 C-.5 .5 -.4 -.08 0 -.08Z', '#e5252f'); for (const [x, y] of [[-0.46, -0.1], [-0.18, -0.38], [0.18, -0.38], [0.46, -0.1]]) flat(g, oval(x, y, 0.14, 0.18), '#e5252f'); }); place(g, 0, 7.98, 1, 0.1, () => ink(g, ngon(16, 0.9, 0.72), '#ffc814', 0.07));
    place(g, -4.55, 5.15, 0.36, 0, () => CRITTERS.mossy(g)); place(g, 4.55, 5.15, 0.36, 0, () => CRITTERS.ember(g)); shooter(g, '#e5252f', '#ffc814'); L.bumpers.forEach((b, i) => { const col = ['#2fb24a', '#1c6ce0', '#e5252f'][i]; disc(g, b.x, -b.y, 1.06, INK); disc(g, b.x, -b.y, 0.99, '#fff'); disc(g, b.x, -b.y, 0.85, col); });
    sockets(g, lamps, '#fff'); const t = (s, x, y, z = 0.26, o) => text(g, s, x, -y, z, { fill: '#fff', edge: [[34, INK]], ...o }); t('Orbit', -4.42, 1.34); t('Orbit', 4.42, 1.34); t('Reload', -3.12, -1.1, 0.27, { rot: 1.4 }); t('Black hole', 3.12, -1.1, 0.26, { rot: -1.4 }); t('Kickback', -4.55, -8.3, 0.24, { rot: -HALF }); arcText(g, 'Wave', 0, 9.2, 5.3, -HALF, 0.26, { edge: [[34, INK]] });
  },
};
export function paintField(id, T, seed, L, lamps) {
  INK = T.ink; FONT = T.font; const W = 1536, H = W * 2, [c, g] = mk(W, H), k = W / 11, rng = makeRng(seed ^ 0x9a17); g.setTransform(k, 0, 0, k, 5 * k, 11 * k); FIELD[id](g, T, L, lamps, rng); return c;
}
/** Light from the bulbs under the plastics. It multiplies the art, so the print seems lit from inside. */
export function paintGlow(id, T, L) {
  const W = 256, H = 512, [c, g] = mk(W, H), k = W / 11; g.setTransform(k, 0, 0, k, 5 * k, 11 * k); const low = id === 'launch' ? '#1a2236' : '#4a4650'; g.fillStyle = low; g.fillRect(-5, -11, 11, 22); g.globalCompositeOperation = 'lighter'; const a = T.bulbs, b = (x, y, r, col, s = 0.55) => { g.globalAlpha = s; g.fillStyle = radial(g, x, -y, 0, r, [[0, col], [0.35, col + '88'], [1, col + '00']]); g.fillRect(x - r, -y - r, r * 2, r * 2); };
  for (const s of [-1, 1]) { const i = s < 0 ? 0 : 1, p = a[i], q = a[1 - i]; b(2.7 * s, -5.9, 2.3, p, 0.8); b(3.6 * s, -4.2, 1.6, q); b(4.6 * s, -7.6, 1.8, p); b(2.4 * s, -8.9, 1.7, q, 0.7); b(4.7 * s, -2.4, 1.8, p, 0.7); b(4.5 * s, 1.2, 2, q, 0.7); b(3 * s, 3.6, 2.2, p, 0.7); b(4.5 * s, 5.4, 2, q); b(3.6 * s, 8.4, 2.4, p, 0.7); b(1.9 * s, 0.6, 1.7, q, 0.35); } b(0, 8.6, 2.4, a[1]); b(0, 10.4, 2.2, a[0], 0.7); b(0, -1, 3.4, a[1], 0.5); b(0, -6.3, 2, a[0], 0.45); L.bumpers.forEach((o, i) => b(o.x, o.y, 1.9, pick(T.mat.body, i), 0.95)); b(0, 3.55, 1.7, pick(T.lamps.well, 0), 0.6); return c;
}

/* ============================================================================
   PLASTICS: slingshots, bumper caps, targets, spinners and the apron share one
   atlas and one material. UV_ gives each piece its place.
   ========================================================================== */
export const CELL = { apron: [0, 0, 1024, 192], slingL: [0, 200, 270, 480], slingR: [280, 200, 270, 480], cap0: [0, 690, 256, 256], cap1: [256, 690, 256, 256], cap2: [512, 690, 256, 256], arm: [776, 690, 120, 120], drop: [900, 690, 120, 120], spin: [776, 820, 244, 100] };
const CAP = {
  launch: (g, i) => { disc(g, 0, 0, 1, '#ff7a1a'); disc(g, 0, 0, 0.9, '#ff9a3a'); flat(g, ngon(12, 0.86, 0.5), '#0a2a7a'); disc(g, 0, 0, 0.42, '#ff9a3a'); disc(g, 0, 0, 0.3, '#ffd9a0'); g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(oval(0, 0, 0.42)); },
  comet: (g, i) => { disc(g, 0, 0, 1, '#ff3b30'); flat(g, ngon(12, 0.98, 0.66), '#fff'); disc(g, 0, 0, 0.62, INK); disc(g, 0, 0, 0.56, '#ff3b30'); place(g, 0, 0.02, 1, 0, () => ink(g, ngon(5, 0.46, 0.2), '#ffd21a', 0.05)); },
  critter: (g, i) => { const [a, b] = [['#4fd84a', '#2a9c3c'], ['#3aa8ff', '#1560c4'], ['#ff5a2a', '#b81a24']][i]; disc(g, 0, 0, 1, b); disc(g, -0.05, -0.06, 0.9, a); for (let k = 0; k < 7; k++) { const t = k / 7 * TAU + i; disc(g, Math.cos(t) * 0.76, Math.sin(t) * 0.76, 0.1, '#ffffffaa'); } eye(g, -0.27, -0.12, 0.25, 0.15); eye(g, 0.27, -0.12, 0.25, -0.15); grin(g, 'M-.36 .22 Q0 .36 .36 .22 Q.3 .58 0 .58 Q-.3 .58 -.36 .22Z'); },
};
const SLING = {
  launch: g => { g.fillStyle = linear(g, 1.9, 4.4, 3.4, 7.2, [[0, '#2f8cff'], [0.55, '#0c46b4'], [1, '#04102e']]); g.fillRect(1.8, 4.3, 1.8, 3); starfield(g, makeRng(3), 40, 1.9, 4.4, 3.3, 7.2, ['#fff'], 0.03); place(g, 2.82, 5.72, 0.19, 0.42, () => { place(g, 0, 2.3, 1, 0, () => flame(g, 0.5, 2.4, ['#ff6a10', '#ffb040', '#fff6e0'])); rocket(g); }); neon(g, 'M2.95 4.85 L2.95 6.28 L2.12 6.78Z', '#ff7a1a', 0.045); },
  comet: g => { g.fillStyle = '#ffd21a'; g.fillRect(1.8, 4.3, 1.8, 3); for (let i = 0; i < 16; i += 2) { g.fillStyle = '#ff9a1a'; g.beginPath(); g.moveTo(2.8, 6.1); g.arc(2.8, 6.1, 3, i / 16 * TAU, (i + 1) / 16 * TAU); g.fill(); } place(g, 2.66, 6.2, 0.3, -0.75, () => comet(g)); ink(g, 'M2.98 4.75 L2.98 6.3 L2.08 6.84Z', null, 0.07, null, '#e8261a'); },
  critter: (g, s) => { g.fillStyle = s < 0 ? '#1c8cf0' : '#ffc814'; g.fillRect(1.8, 4.3, 1.8, 3); for (let i = 0; i < 9; i++) disc(g, 1.95 + (i % 3) * 0.5 + (i / 3 | 0) * 0.2, 4.6 + (i / 3 | 0) * 0.9, 0.13, '#ffffff66'); place(g, 2.72, 6.12, 0.27, 0, () => (s < 0 ? CRITTERS.bloop : CRITTERS.pip)(g)); ink(g, 'M2.98 4.75 L2.98 6.3 L2.08 6.84Z', null, 0.07, null, '#fff'); },
};
const APRON = {
  launch: g => { g.fillStyle = linear(g, 0, 9.7, 0, 11.6, [[0, '#1b5fe0'], [1, '#061a56']]); g.fillRect(-5, 9.6, 10, 2.1); both(g, () => { flat(g, 'M5 9.7 L4.2 9.7 L2.6 11.6 L3.5 11.6Z', '#0a2f86'); neon(g, 'M5 10 L3.7 10 L1.35 11.12', '#ff7a1a', 0.07); neon(g, 'M5 10.35 L3.86 10.35 L2.3 11.6', '#58b4ff', 0.04); }); },
  comet: g => { g.fillStyle = '#5b25c2'; g.fillRect(-5, 9.6, 10, 2.1); both(g, () => { for (let k = 6; k > 0; k--) { disc(g, 4.6, 11.7, k * 0.38, k % 2 ? '#19c3d6' : '#5b25c2'); g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(oval(4.6, 11.7, k * 0.38)); } ink(g, 'M5 9.75 L3.72 9.75 L1.15 10.95 L1.15 11.2 L3.8 10 L5 10Z', '#ffd21a', 0.05); }); },
  critter: g => { g.fillStyle = '#e5252f'; g.fillRect(-5, 9.6, 10, 2.1); both(g, () => { for (let i = 0; i < 6; i++) flat(g, `M${5 - i * 0.8} 11.7 L${4.6 - i * 0.8} 11.7 L${5.4 - i * 0.8} 9.6 L${5.8 - i * 0.8} 9.6Z`, '#b8141e'); ink(g, 'M5 9.75 L3.72 9.75 L1.15 10.95 L1.15 11.2 L3.8 10 L5 10Z', '#ffc814', 0.05); }); },
};
export function paintPlastics(id, T) {
  INK = T.ink; FONT = T.font; const [c, g] = mk(1024, 1024), at = (cell, ox, oy, k, fn, ky = k) => { const [x, y, w, h] = CELL[cell]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(k, ky); g.translate(-ox, -oy); fn(); g.restore(); };
  at('apron', -5, 9.7, 102.4, () => { APRON[id](g); for (const [s, n, a] of [[-1, 'How to play', ['Drop three targets', 'then shoot the black hole']], [1, 'Boss wave', ['Every fourth wave', 'the mothership lands']]]) place(g, 3.72 * s, 10.92, 1, 0, () => { const p = new Path2D(); p.rect(-0.95, -0.36, 1.9, 0.82); ink(g, p, '#f6f2e6', 0.05); text(g, n, 0, -0.17, 0.19, { fill: T.ink, fit: 1.7 }); a.forEach((l, i) => text(g, l, 0, 0.09 + i * 0.2, 0.17, { fill: T.ink, font: 'Barlow Semi Condensed', fit: 1.7 })); }); }, 192 / 1.88);
  at('slingR', 1.85, 4.4, 180, () => SLING[id](g, 1), 170); g.save(); { const [x, y, w] = CELL.slingL; g.translate(x + w, y); g.scale(-1, 1); g.beginPath(); g.rect(0, 0, w, 480); g.clip(); g.scale(180, 170); g.translate(-1.85, -4.4); SLING[id](g, -1); } g.restore();
  for (let i = 0; i < 3; i++) at('cap' + i, -1.02, -1.02, 256 / 2.04, () => { g.fillStyle = T.c.a; g.fillRect(-2, -2, 4, 4); CAP[id](g, i); });
  for (const [n, col, s] of [['arm', pick(T.lamps.arm, 0), 'R'], ['drop', pick(T.lamps.drop, 0), '!']]) at(n, -0.5, -0.5, 120, () => { g.fillStyle = col; g.fillRect(-1, -1, 2, 2); disc(g, 0, 0.02, 0.4, '#fff'); disc(g, 0, 0.02, 0.29, col); disc(g, 0, 0.02, 0.14, '#fff'); g.fillStyle = INK; g.fillRect(-0.5, -0.5, 1, 0.06); g.fillRect(-0.5, 0.44, 1, 0.06); });
  at('spin', 0, 0, 100, () => { g.fillStyle = T.c.a; g.fillRect(0, 0, 3, 1); g.fillStyle = id === 'launch' ? '#0c3a9c' : '#fff'; for (let i = -1; i < 6; i++) { g.beginPath(); g.moveTo(i * 0.5, 1); g.lineTo(i * 0.5 + 0.25, 1); g.lineTo(i * 0.5 + 0.75, 0); g.lineTo(i * 0.5 + 0.5, 0); g.fill(); } });
  return c;
}

/* ============================================================================
   FRAME and BACKGLASS
   ========================================================================== */
export const FRAME = { x0: -7, x1: 8, y0: -12.6, y1: 14.4 };
const FRAMES = {
  launch(g, T, rng) {
    g.fillStyle = '#070b16'; g.fillRect(-8, -15, 17, 28); g.fillStyle = radial(g, 0.5, -11, 0, 8, [[0, '#1b5fe0'], [0.5, '#0a2a7a'], [1, 'rgba(7,11,22,0)']]); g.fillRect(-8, -15, 17, 14); starfield(g, rng, 260, -7, -14.5, 8, -5, ['#fff', '#8fd8ff', '#ffb070'], 0.05);
    for (const s of [-1, 1]) { const X = x => 0.5 + s * x, line = (pts, c, w) => { const p = new Path2D(); pts.forEach(([x, y]) => p.lineTo(X(x), y)); neon(g, p, c, w); }; line([[5.85, 12.2], [5.85, -6], [5.2, -9.2], [3.2, -11.6]], '#ff7a1a', 0.07); line([[6.75, 12.2], [6.75, -6.2], [5.9, -10], [3.9, -12.6]], '#2f8cff', 0.09); for (let i = 0; i < 16; i++) { const y = 11 - i * 1.1; g.fillStyle = i % 4 ? '#12203f' : '#ff7a1a'; g.fillRect(X(6.3) - 0.2, y, 0.4, 0.62); if (i % 4 === 1) { g.fillStyle = '#2f8cff'; g.fillRect(X(6.3) - 0.2, y, 0.4, 0.1); } } }
  },
  comet(g, T, rng) {
    g.fillStyle = '#5b25c2'; g.fillRect(-8, -15, 17, 28); for (let k = 16; k > 5; k--) { disc(g, 0.5, -5.5, k * 0.62 + 2.7, k % 2 ? '#ff2f8e' : '#5b25c2'); g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(oval(0.5, -5.5, k * 0.62 + 2.7)); } g.fillStyle = '#5b25c2'; g.fillRect(-8, -5.5, 17, 20);
    for (const s of [-1, 1]) { const X = x => 0.5 + s * x; for (const [x, w, c] of [[5.78, 0.34, '#ffd21a'], [6.12, 0.2, '#ff3b30'], [6.98, 0.24, '#19c3d6']]) { g.fillStyle = INK; g.fillRect(X(x) - w / 2 - 0.05, -5.6, w + 0.1, 20); g.fillStyle = c; g.fillRect(X(x) - w / 2, -5.6, w, 20); } for (let i = 0; i < 9; i++) place(g, X(6.55), 11 - i * 1.95, 0.3, 0, () => ink(g, ngon(5, 1, 0.45), i % 2 ? '#fff' : '#ffd21a', 0.18)); }
  },
  critter(g, T, rng) {
    g.fillStyle = '#14161f'; g.fillRect(-8, -15, 17, 28); g.fillStyle = '#1c8cf0'; g.beginPath(); g.arc(0.5, -5.5, 12, 0, TAU); g.fill(); for (let i = 0; i < 36; i++) { g.fillStyle = i % 2 ? '#1c8cf0' : '#5cc4ff'; g.beginPath(); g.moveTo(0.5, -5.5); g.arc(0.5, -5.5, 12, i / 36 * TAU, (i + 1) / 36 * TAU); g.fill(); } g.fillStyle = '#14161f'; g.fillRect(-8, -5.6, 17, 20);
    const cols = ['#4fd84a', '#3aa8ff', '#ffd42a', '#ff5a2a']; for (const s of [-1, 1]) { const X = x => 0.5 + s * x; g.fillStyle = s < 0 ? '#1c8cf0' : '#ffc814'; g.fillRect(X(5.8) - 0.16, -5.6, 0.32, 20); for (let i = 0; i < 10; i++) { const y = 11 - i * 1.75; ink(g, oval(X(6.5), y, 0.42), cols[i % 4], 0.07, null, '#fff'); place(g, X(6.5), y, 0.3, 0, () => { flat(g, 'M0 -.1 C.5 -.1 .6 .65 .25 .68 C.1 .68 .1 .58 0 .58 C-.1 .58 -.1 .68 -.25 .68 C-.6 .65 -.5 -.1 0 -.1Z', '#fff'); for (const [x, q] of [[-0.55, -0.12], [-0.2, -0.45], [0.2, -0.45], [0.55, -0.12]]) flat(g, oval(x, q, 0.16, 0.2), '#fff'); }); } }
  },
};
export function paintFrame(id, T, seed) { INK = T.ink; FONT = T.font; const [c, g] = mk(1024, 2048), F = FRAME; g.setTransform(1024 / (F.x1 - F.x0), 0, 0, 2048 / (F.y1 - F.y0), -F.x0 * 1024 / (F.x1 - F.x0), F.y1 * 2048 / (F.y1 - F.y0)); FRAMES[id](g, T, makeRng(seed ^ 0x77));
  // A dark channel for the marquee bulbs.
  const ch = new Path2D(); ch.moveTo(-5.36, 12); ch.lineTo(-5.36, -5.5); ch.arc(0.5, -5.5, 5.86, Math.PI, TAU); ch.lineTo(6.36, 12); g.lineCap = 'butt'; for (const [w, col] of [[0.42, T.mat.trim], [0.32, T.ink]]) { g.lineWidth = w; g.strokeStyle = col; g.stroke(ch); } return c; }

/** Backglass, 11 x 2.34 units: wide and low, so it fits the strip under the score panel on a phone. */
const GLASS = {
  launch(g, T, rng) {
    g.fillStyle = linear(g, 0, 0, 0, 2.34, [[0, '#020817'], [1, '#0c3a9c']]); g.fillRect(-6, 0, 12, 3); starfield(g, rng, 220, -5.5, 0, 5.5, 2.34, ['#fff', '#8fd8ff', '#ffb070'], 0.035); place(g, -4.7, 2.5, 1, 0, () => marble(g, 1.75, rng, -0.9)); g.fillStyle = radial(g, 4.2, 2.3, 0, 3, [[0, 'rgba(255,170,80,.95)'], [0.4, 'rgba(255,100,20,.45)'], [1, 'rgba(255,100,20,0)']]); g.fillRect(0, 0, 6, 3); place(g, 4.45, 0.98, 0.36, 0.5, () => { place(g, 0, 2.3, 1, 0, () => flame(g, 0.5, 3.6, ['#ff6a10', '#ffb040', '#fff6e0'])); rocket(g); });
    text(g, 'Night', -1.75, 1.2, 1.02, { edge: [[34, '#020817'], [18, '#2f8cff']], fill: q => linear(q, 0, -40, 0, 40, [[0, '#ffffff'], [1, '#8fd0ff']]), fit: 3.1 }); text(g, 'Launch', 1.65, 1.2, 1.02, { edge: [[34, '#020817'], [18, '#ff6a10']], fill: q => linear(q, 0, -40, 0, 40, [[0, '#fff0d8'], [1, '#ff9a3a']]), fit: 3.4 });
  },
  comet(g, T, rng) {
    g.fillStyle = '#1c0c63'; g.fillRect(-6, 0, 12, 3); for (let i = 0; i < 36; i++) { g.fillStyle = i % 2 ? '#ff2f8e' : '#ffd21a'; g.beginPath(); g.moveTo(0, 1.2); g.arc(0, 1.2, 7, i / 36 * TAU, (i + 1) / 36 * TAU); g.fill(); } halftone(g, -5.5, 0, 5.5, 2.34, 0.16, (x, y) => Math.max(0, (Math.abs(x) - 3) * 0.035), '#5b25c2'); place(g, -4.55, 1.5, 0.64, -0.12, () => astronaut(g)); place(g, 4.15, 1.45, 0.62, 0, () => comet(g));
    text(g, 'Comet', -1.72, 1.2, 1.2, { edge: [[38, INK, 0, 6], [20, '#fff']], fill: '#e8261a', rot: -0.03, fit: 3.2 }); text(g, 'Comic', 1.72, 1.2, 1.2, { edge: [[38, INK, 0, 6], [20, '#fff']], fill: '#1586d6', rot: -0.03, fit: 3.2 });
  },
  critter(g, T, rng) {
    g.fillStyle = '#1c8cf0'; g.fillRect(-6, 0, 12, 3); for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#1c8cf0' : '#5cc4ff'; g.beginPath(); g.moveTo(0, 2.6); g.arc(0, 2.6, 8, i / 40 * TAU, (i + 1) / 40 * TAU); g.fill(); } ink(g, 'M-6 1.9 Q-3 1.4 0 1.85 Q3 1.4 6 1.9 L6 3 L-6 3Z', '#2fb24a', 0.08); place(g, -4.6, 1.42, 0.76, -0.06, () => CRITTERS.mossy(g)); place(g, 4.65, 1.36, 0.74, 0.06, () => CRITTERS.ember(g));
    text(g, 'Critter', -1.66, 1.15, 1.25, { edge: [[40, INK, 0, 6], [22, '#fff']], fill: q => linear(q, 0, -40, 0, 40, [[0, '#ffd42a'], [1, '#ff8a10']]), rot: -0.03, fit: 3.7 }); text(g, 'Quest', 1.86, 1.15, 1.25, { edge: [[40, INK, 0, 6], [22, '#fff']], fill: q => linear(q, 0, -40, 0, 40, [[0, '#ff6a4a'], [1, '#d0121e']]), rot: -0.03, fit: 3 });
  },
};
export const GLASS_H = 2.34 / 11;
export function paintGlass(id, T, seed) { INK = T.ink; FONT = T.font; const [c, g] = mk(1408, 300), k = 128; g.setTransform(k, 0, 0, k, 5.5 * k, 0); GLASS[id](g, T, makeRng(seed ^ 0x99)); return c; }

/** Small picture for the table picker. */
const POSTER = {
  launch(g) { g.fillStyle = linear(g, 0, -1.2, 0, 1.2, [[0, '#04102e'], [1, '#0c46b4']]); g.fillRect(-2, -1.3, 4, 2.6); starfield(g, makeRng(4), 60, -2, -1.2, 2, 0.6, ['#fff', '#ffd9a0'], 0.05); place(g, -0.2, 2.35, 1, 0, () => marble(g, 1.9, makeRng(6), -1.2)); place(g, 0.25, -0.12, 0.4, 0.42, () => { place(g, 0, 2.3, 1, 0, () => flame(g, 0.5, 3, ['#ff6a10', '#ffb040', '#fff6e0'])); rocket(g); }); },
  comet(g) { g.fillStyle = '#5b25c2'; g.fillRect(-2, -1.3, 4, 2.6); for (let i = 0; i < 24; i += 2) { g.fillStyle = '#ff2f8e'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 3, i / 24 * TAU, (i + 1) / 24 * TAU); g.fill(); } ink(g, ngon(16, 1.35, 0.95), '#ffd21a', 0.06); place(g, 0, 0.05, 0.38, 0.12, () => flagship(g)); },
  critter(g) { g.fillStyle = '#1c8cf0'; g.fillRect(-2, -1.3, 4, 2.6); for (let i = 0; i < 24; i += 2) { g.fillStyle = '#5cc4ff'; g.beginPath(); g.moveTo(0, 1); g.arc(0, 1, 4, i / 24 * TAU, (i + 1) / 24 * TAU); g.fill(); } flat(g, oval(0, 1.7, 3, 1), '#2fb24a'); place(g, 0.72, 0.42, 0.62, 0.08, () => CRITTERS.ember(g)); place(g, -0.5, 0.32, 0.78, -0.05, () => CRITTERS.mossy(g)); },
};
export function paintPoster(id, T) { INK = T.ink; const [c, g] = mk(300, 186); g.setTransform(92, 0, 0, 92, 150, 93); POSTER[id](g); return c; }
