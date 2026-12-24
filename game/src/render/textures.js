// Small procedural textures generated once at start-up.
import * as THREE from 'three';

const rand = seed => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
function lattice(n, seed) { const r = rand(seed), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
/** tileable value noise, u/v in [0,1) */
export function tile(n, seed) {
  const a = lattice(n, seed);
  return (u, v) => {
    u = (u - Math.floor(u)) * n; v = (v - Math.floor(v)) * n;
    const i = Math.floor(u) % n, j = Math.floor(v) % n, i1 = (i + 1) % n, j1 = (j + 1) % n;
    let x = u - Math.floor(u), y = v - Math.floor(v); x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y);
    return (a[j * n + i] * (1 - x) + a[j * n + i1] * x) * (1 - y) + (a[j1 * n + i] * (1 - x) + a[j1 * n + i1] * x) * y;
  };
}
/** R fabric folds, G cloudy noise, B per-strand random, A fine grain */
export function noiseTexture(size = 256) {
  const px = new Uint8Array(size * size * 4), r = rand(7);
  const w1 = tile(4, 1), w2 = tile(5, 2), f1 = tile(6, 3), f2 = tile(13, 4), g = [tile(4, 5), tile(8, 6), tile(16, 7), tile(32, 8), tile(64, 9)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, wu = u + (w1(u, v) - .5) * .28, wv = v + (w2(u, v) - .5) * .28;
    const ridge = n => 1 - Math.abs(n * 2 - 1), a = ridge(f1(wu, wv)) ** 3 * .7 + ridge(f2(wv, wu)) ** 2 * .3;
    const c = g[0](u, v) * .42 + g[1](u, v) * .27 + g[2](u, v) * .16 + g[3](u, v) * .1 + g[4](u, v) * .05, o = (y * size + x) * 4;
    px[o] = a * 255; px[o + 1] = c * 255; px[o + 2] = r() * 255; px[o + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(px, size, size);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const FONT = '"Barlow Condensed","sans-serif-condensed","Arial Narrow",sans-serif';

const canvasTex = (c, opt = {}) => Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }, opt);

/** Overlay for the shirt: left half = front, right half = back; transparent where the base colour shows. */
export function kitOverlay(team, kit) {
  const c = canvas(1024, 512), x = c.getContext('2d'), S = 512, m = v => v * S; // 1 unit = 1 m of shirt
  const dark = kit.main === '#0d0e10' || kit.main === '#101114';
  for (const off of [0, S]) { // tonal knit pattern
    x.save(); x.translate(off, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip(); x.globalAlpha = dark ? .10 : .055; x.strokeStyle = dark ? '#fff' : '#000'; x.lineWidth = 2;
    for (let i = -S; i < S * 2; i += 15) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 260, S); x.stroke(); x.beginPath(); x.moveTo(i, 0); x.lineTo(i - 260, S); x.stroke(); }
    x.restore();
  }
  const hoops = kit.style === 'hoops', num = hoops ? '#12233f' : kit.num;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  // chest wordmark and shield (generic, no official crests)
  x.fillStyle = num; x.font = `700 ${m(.062)}px ${FONT}`;
  if (hoops) { x.lineWidth = 7; x.strokeStyle = '#f7f8f8'; x.strokeText(team.name.toUpperCase(), S / 2, m(.545)); }
  x.fillText(team.name.toUpperCase(), S / 2, m(.545));
  const sx = S / 2 + m(.088), sy = m(.345), w = m(.034);
  x.beginPath(); x.moveTo(sx - w, sy - w); x.lineTo(sx + w, sy - w); x.lineTo(sx + w, sy + w * .35); x.quadraticCurveTo(sx + w * .8, sy + w * 1.1, sx, sy + w * 1.5); x.quadraticCurveTo(sx - w * .8, sy + w * 1.1, sx - w, sy + w * .35); x.closePath();
  x.fillStyle = team.colors[1]; x.fill(); x.lineWidth = 3; x.strokeStyle = num; x.stroke(); x.save(); x.clip(); x.fillStyle = team.colors[0]; x.fillRect(sx - w, sy - w, w, w * 3); x.restore();
  return canvasTex(c, { premultiplyAlpha: true });
}

/** 4x4 atlas of surname + number, one cell per shirt. */
export function numberAtlas(team, cell = 256) {
  const c = canvas(cell * 4, cell * 4), x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  team.players.forEach((p, i) => {
    const ox = (i % 4) * cell, oy = Math.floor(i / 4) * cell, name = p.last.toUpperCase();
    let s = cell * .185; x.font = `700 ${s}px ${FONT}`; const w = x.measureText(name).width; if (w > cell * .94) s *= cell * .94 / w;
    x.font = `700 ${s}px ${FONT}`; x.fillText(name, ox + cell / 2, oy + cell * .2);
    x.font = `800 ${cell * .82}px ${FONT}`; x.fillText(String(p.no), ox + cell / 2, oy + cell * .87);
  });
  return canvasTex(c, { colorSpace: THREE.NoColorSpace });
}
