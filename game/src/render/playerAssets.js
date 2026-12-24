// Loads players.bin and builds a unique, morphed geometry for every player.
import * as THREE from 'three';

const AT = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, float32: Float32Array };
const HAIR = { black: '#17120f', dbrown: '#2e2018', brown: '#4a3322', lbrown: '#75563a', blond: '#b08d58', ginger: '#8f4a25', grey: '#8a8782' };
const SKIN = { // texture layer, tint, african, asian shape
  L: [0, [1, .97, .95], 0, 0], F: [1, [1.04, 1, .98], 0, 0], T: [0, [.86, .77, .68], .05, 0], J: [0, [.95, .86, .74], 0, 1],
  M: [2, [1.28, 1.2, 1.12], .32, .4], B: [2, [.92, .87, .84], .7, .05], D: [3, [1.12, 1.05, 1], 1, 0] };
const FUR = { buzz: .004, crop: .012, curly: .03 };
export const STYLE_NAMES = ['crew', 'tousled', 'wavy', 'bun', 'pony', 'afro', 'long', 'braid', 'quiff', 'neat'];

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

export class PlayerAssets {
  static async load(base = 'assets/', { skinSize = 1024, onProgress } = {}) {
    const a = new PlayerAssets();
    const img = async n => { const b = await (await fetch(base + n)).blob(); onProgress?.(); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
    const [folds, bin, hair, ...skins] = await Promise.all([img('folds.webp'),
      fetch(base + 'players.bin').then(r => { if (!r.ok) throw new Error('players.bin ' + r.status); return r.arrayBuffer(); }).then(b => { onProgress?.(); return b; }),
      img('hair.webp'), ...['light', 'freckled', 'brown', 'dark'].map(s => img(`skin_${s}.webp`))]);
    const n = new DataView(bin).getUint32(0, true);
    a.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
    a.get = name => { const s = a.meta.sections[name]; return s && new AT[s[0]](bin, 4 + n + s[1], s[2]); };
    a.has = name => name in a.meta.sections;

    const cv = new OffscreenCanvas(skinSize, skinSize), cx = cv.getContext('2d', { willReadFrequently: true });
    const px = new Uint8Array(skinSize * skinSize * 4 * 4);
    skins.forEach((s, i) => { cx.drawImage(s, 0, 0, skinSize, skinSize); px.set(cx.getImageData(0, 0, skinSize, skinSize).data, i * skinSize * skinSize * 4); });
    a.skinTex = new THREE.DataArrayTexture(px, skinSize, skinSize, 4);
    Object.assign(a.skinTex, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    // creases of the simulated kit: four grey pictures (slope along x | y, at ease above mid-stride) packed into one texture
    const fw = folds.width / 2, fh = folds.height / 2, fc = new OffscreenCanvas(folds.width, folds.height), fx = fc.getContext('2d', { willReadFrequently: true }); fx.drawImage(folds, 0, 0);
    const src = fx.getImageData(0, 0, folds.width, folds.height).data, fp = new Uint8Array(fw * fh * 4), W4 = folds.width * 4;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const o = ((fh - 1 - y) * fw + x) * 4, p = y * W4 + x * 4, q = (y + fh) * W4 + x * 4; fp[o] = src[p]; fp[o + 1] = src[p + fw * 4]; fp[o + 2] = src[q]; fp[o + 3] = src[q + fw * 4]; }
    a.foldTex = new THREE.DataTexture(fp, fw, fh); Object.assign(a.foldTex, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 2, needsUpdate: true });
    a.hairTex = new THREE.Texture(hair);
    Object.assign(a.hairTex, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, flipY: false, needsUpdate: true });

    // attributes shared by all players
    const N = a.meta.n, part = a.get('part'), t = a.get('t'), ao = a.get('ao'), mask = a.get('mask');
    const aux = new Uint8Array(N * 4), mk = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { aux[i * 4] = part[i]; aux[i * 4 + 1] = t[i]; aux[i * 4 + 2] = ao[i]; mk[i * 4] = mask[i * 4]; mk[i * 4 + 1] = mask[i * 4 + 1]; mk[i * 4 + 2] = mask[i * 4 + 2]; }
    a.shared = { uv: new THREE.BufferAttribute(a.get('uv'), 2, true), aBi: new THREE.BufferAttribute(a.get('skinIndex'), 4), aBw: new THREE.BufferAttribute(a.get('skinWeight'), 4, true),
      aAux: new THREE.BufferAttribute(aux, 4), aMask: new THREE.BufferAttribute(mk, 4, true) };
    a.lods = [0, 1, 2].map(i => new THREE.BufferAttribute(a.get('lod' + i), 1));
    a.rest = a.decode('pos', a.meta.q, a.meta.cy);
    a.shared.aRest = new THREE.BufferAttribute(a.rest, 3);
    return a;
  }

  decode(name, q, cy = 0) { const s = this.get(name), o = new Float32Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s[i] * q + (i % 3 === 1 ? cy : 0); return o; }

  /** Deterministic look for a player: morph weights + colours. */
  look(p) {
    const r = rng(hash(p.name)), bmi = p.kg / (p.cm / 100) ** 2, [layer, tint, afr, asi] = SKIN[p.skin], pick = s => (r() * 2 - 1) * s;
    const heavy = Math.min(Math.max((bmi - 27.5) / 8.5, 0), 1.15), lean = Math.min(Math.max((26.8 - bmi) / 6, 0), .9), fwd = p.no <= 8;
    const m = { heavy, lean, african: afr, asian: asi, neck: (fwd ? .7 : .25) + heavy * .5 + pick(.2), fat: heavy * .35 + pick(.18), square: r() * .55, oval: r() * .35, round: r() * .3, age: r() * .3,
      long: pick(.35), chin: pick(.7), chinw: pick(.6), jaw: r() * .8, nosew: pick(.55), hump: pick(.8), nosel: pick(.7), noseup: pick(.5), cheek: r() * .8, cheekv: pick(.6), brow: pick(.5), mouthw: pick(.6), lips: pick(.6), ears: pick(.6) };
    const tj = 1 + pick(.05);
    return { morph: m, layer, tint: tint.map(v => v * tj), hair: lin(HAIR[p.hairColor] || p.hairColor), eye: 'LF'.includes(p.skin) ? Math.floor(r() * 3) : 0,
      beard: p.beard === 'm' ? 4 : +p.beard, boots: lin(p.boots || ['#f2f2ee', '#16171a', '#e8562a', '#d8e23a', '#e84f8a', '#2d7fd6', '#f4f4f0', '#1c1d20'][Math.floor(r() * 8)]), seed: r() };
  }

  /** kind: hair style name etc. Returns {body:[3 geometries], hair, joints, scale} */
  build(p, row, { furLayers = 5 } = {}) {
    const L = this.look(p), M = this.meta, N = M.n, pos = new Float32Array(this.rest), joints = new Float32Array(this.get('joints'));
    let g = 0;
    for (const k of M.morphs) {
      const w = L.morph[k]; if (!w) continue;
      const idx = this.get(`m.${k}.i`), d = this.get(`m.${k}.d`), j = this.get(`m.${k}.j`), s = w * M.qd;
      for (let i = 0; i < idx.length; i++) { const o = idx[i] * 3; pos[o] += d[i * 3] * s; pos[o + 1] += d[i * 3 + 1] * s; pos[o + 2] += d[i * 3 + 2] * s; }
      for (let i = 0; i < joints.length; i++) joints[i] += j[i] * w;
      g += M.sections[`m.${k}.g`] * w;
    }
    const sc = p.cm / 100 / M.height;
    for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - (i % 3 === 1 ? g : 0)) * sc;
    for (let i = 0; i < joints.length; i++) joints[i] *= sc;

    // smooth normals across uv seams
    const idx = this.lods[0].array, weld = this.get('weld'), acc = new Float32Array(M.welds * 3), nrm = new Int8Array(N * 4);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { const o = weld[k / 3] * 3; acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz; }
    }
    for (let i = 0; i < N; i++) { const o = weld[i] * 3, l = 127 / (Math.hypot(acc[o], acc[o + 1], acc[o + 2]) || 1); nrm[i * 4] = acc[o] * l; nrm[i * 4 + 1] = acc[o + 1] * l; nrm[i * 4 + 2] = acc[o + 2] * l; }

    const inst = {
      iA: new THREE.InstancedBufferAttribute(new Float32Array([row, L.layer, p.no - 1, L.beard]), 4),
      iHair: new THREE.InstancedBufferAttribute(new Float32Array([...L.hair, p.hair === 'bald' ? 0 : FUR[p.hair] ? 1 : .5]), 4),
      iTint: new THREE.InstancedBufferAttribute(new Float32Array([...L.tint, L.eye]), 4),
      iBoot: new THREE.InstancedBufferAttribute(new Float32Array([...L.boots, L.seed]), 4), iWear: new THREE.InstancedBufferAttribute(new Float32Array(1), 1) };
    const position = new THREE.BufferAttribute(pos, 3), normal = new THREE.BufferAttribute(nrm, 4, true);
    const body = this.lods.map(ix => { const b = new THREE.InstancedBufferGeometry(); b.instanceCount = 1; b.setIndex(ix); Object.entries({ position, normal, ...this.shared, ...inst }).forEach(([k, v]) => b.setAttribute(k, v)); return b; });
    return { look: L, wear: inst.iWear, body, hair: this.buildHair(p, L, sc, g, inst, furLayers), joints, scale: sc };
  }

  buildHair(p, L, sc, g, inst, layers) {
    const M = this.meta, out = { pos: [], nrm: [], uv: [], kind: [], spine: [], idx: [], rest: [] };
    const piece = (name, kind, opt = {}) => {
      const pos = this.decode(`h.${name}.pos`, M.q, M.cy), uv = this.get(`h.${name}.uv`), idx = this.get(`h.${name}.idx`), sp = this.get(`h.${name}.spine`), n = pos.length / 3, rest = Float32Array.from(pos);
      for (const k of M.morphs) { const d = L.morph[k] && this.get(`h.${name}.m.${k}`); if (d) for (let i = 0; i < d.length; i++) pos[i] += d[i] * M.qd * L.morph[k]; }
      for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - (i % 3 === 1 ? g : 0)) * sc;
      let nr = this.get(`h.${name}.nrm`); const mask = this.get(`h.${name}.mask`);
      if (nr) nr = Float32Array.from(nr, v => v / 127);
      else { nr = new Float32Array(n * 3); // radial-ish normals make card hair shade like a volume
        const c = this.headCentre || (this.headCentre = [0, 1.585, .02]);
        for (let i = 0; i < n; i++) { let x = pos[i * 3] - c[0], y = pos[i * 3 + 1] - c[1] * sc * 1.0, z = pos[i * 3 + 2] - c[2]; if (y < 0) y *= .4; const l = Math.hypot(x, y, z) || 1; nr[i * 3] = x / l; nr[i * 3 + 1] = y / l; nr[i * 3 + 2] = z / l; } }
      const reps = opt.len ? layers : 1;
      for (let r = 0; r < reps; r++) {
        const o = out.pos.length / 3, f = opt.len ? (r + .6) / reps : 0;
        for (let i = 0; i < n; i++) {
          const mk = mask ? mask[i] / 255 : 1, e = opt.len ? opt.len * f * sc : 0;
          out.pos.push(pos[i * 3] + nr[i * 3] * e, pos[i * 3 + 1] + nr[i * 3 + 1] * e - e * (opt.sag || 0) * f, pos[i * 3 + 2] + nr[i * 3 + 2] * e);
          out.rest.push(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); out.nrm.push(nr[i * 3], nr[i * 3 + 1], nr[i * 3 + 2]); out.uv.push(uv[i * 2], uv[i * 2 + 1]);
          out.kind.push(kind, f, mask ? mask[i] / 255 * (opt.sel ? opt.sel(pos, i, sc) : 1) : 1, opt.freq || 1); out.spine.push(sp[i] / 255);
        }
        for (const k of idx) out.idx.push(k + o);
      }
    };
    const style = p.hair;
    if (p.cap) piece('cap', 2);
    else if (STYLE_NAMES.includes(style)) { piece(style, 0); if (style === 'afro' || style === 'tousled') piece('scalp', 1, { len: .012, freq: 1 }); }
    else if (FUR[style]) piece('scalp', 1, { len: FUR[style], freq: style === 'curly' ? .38 : 1 });
    piece(L.seed > .5 ? 'brows' : 'brows2', 0);
    if (L.beard === 2) piece('beard', 3, { len: .006, sag: .5 }); if (L.beard === 3) piece('beard', 3, { len: .022, sag: .9, freq: .6 });
    const b = new THREE.InstancedBufferGeometry(); b.instanceCount = 1;
    b.setIndex(new THREE.BufferAttribute(new Uint16Array(out.idx), 1));
    b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.pos), 3)); b.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(out.nrm.map(v => v * 127)), 3, true));
    b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.uv), 2)); b.setAttribute('aRest', new THREE.BufferAttribute(new Float32Array(out.rest), 3)); b.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(out.kind), 4)); b.setAttribute('aSpine', new THREE.BufferAttribute(new Float32Array(out.spine), 1));
    const cap = p.cap ? lin(p.cap) : L.hair;
    b.setAttribute('iA', inst.iA); b.setAttribute('iHair', new THREE.InstancedBufferAttribute(new Float32Array([...L.hair, L.seed]), 4)); b.setAttribute('iBoot', new THREE.InstancedBufferAttribute(new Float32Array([...cap, 0]), 4));
    return b;
  }
}
