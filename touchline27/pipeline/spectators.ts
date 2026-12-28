/**
 * The people in the stands: twelve of the players' own bodies in everyday clothes, photographed from the front in eight poses,
 * so that a spectator is lit and folded like a person and still costs two triangles. Clothes that are grey here take each spectator's colour.
 */
import sharp from 'sharp';
import { type PlayerLevel, type PlayerPack, NO_HEAD } from '../src/anim/playerPack';
import { BONES, PART } from '../src/anim/skeleton';
import { clamp, qApply, smoothstep } from '../src/core/math';
import { createRng } from '../src/core/rng';
import { POSES, SHEET } from '../src/world/reactions';
import type { Vec3 } from './bvh';
import { RigBody, type Shape } from './moves/body';
import { buildMove, type Key, type Reach } from './moves/poseKit';

/** Pixels a metre on the sheet, and how many times finer it is worked out. */
const SCALE = 80, FINE = 4;
type Colour = readonly [number, number, number];
interface Person { build: number; head: number; /** Place in the pack's hairstyles, or -1. */ hair: number; skin: 0 | 1 | 2 | 3; tint: number; colour: number; beard: number; sleeves: boolean; /** Grey headwear, in the spectator's colour. */ hat: boolean; legs: number; shorts: boolean; coat: number }
const p = (build: number, head: number, hair: number, skin: Person['skin'], colour: number, legs: number, more: Partial<Person> = {}): Person => ({ build, head, hair, skin, colour, legs, tint: 1, beard: 0, sleeves: true, hat: false, shorts: false, coat: 0.62, ...more });
const JEANS = 0x2c3c5e, DARK = 0x1a1f33, KHAKI = 0x8c7046, FADED = 0x5b7196, BROWN = 0x4a3420;
const PEOPLE: readonly Person[] = [
  p(4, 0, 3, 2, 0x4a3018, JEANS), p(0, 1, 8, 2, 0x6b4a2a, DARK, { tint: 1.05 }), p(5, 2, 4, 0, 0x14100c, JEANS, { sleeves: false }), p(2, 3, 0, 2, 0x8a6a3c, KHAKI, { sleeves: false, shorts: true }),
  p(1, 4, 9, 1, 0x16100c, FADED), p(3, 5, -1, 2, 0x8d857c, BROWN, { beard: 1, coat: 0.5 }), p(4, 6, 7, 0, 0x100d0a, DARK, { beard: 0.8 }), p(0, 7, 9, 3, 0x100c0a, JEANS, { coat: 0.75 }),
  p(5, 3, 3, 2, 0xa9a29a, BROWN, { coat: 0.45 }), p(2, 1, 1, 2, 0x8f5a2c, JEANS, { hat: true }), p(1, 0, 8, 2, 0xc09a5a, DARK, { sleeves: false, tint: 1.08 }), p(3, 6, 0, 1, 0x14100c, KHAKI, { hat: true, sleeves: false }),
];

const chest = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'chest', elbow, palm, fingers });
const model = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'model', elbow, palm, fingers });
/** Both hands alike: `x` is out to the side. */
const both = (make: (s: number) => Reach): Pick<Key, 'handL' | 'handR'> => ({ handL: make(-1), handR: make(1) });
type Pose = (typeof POSES)[number];
/** One pose of one person. `v` gives everybody habits of their own, -1 to 1. */
function pose(body: RigBody, id: Pose, v: (n: number) => number): Shape {
  const hip = body.rig.bind[3 + 1], sits = id === 'sit' || id === 'sink', wide = 0.13 + 0.04 * v(1), look: Vec3 = [3 * v(2), 12 * v(3), 4 * v(4)];
  const legs: Pick<Key, 'pelvis' | 'pelvisTurn' | 'footL' | 'footR'> = sits
    ? { pelvis: [0, 0.56, 0.12], pelvisTurn: [id === 'sink' ? 16 : 2 + 5 * v(5), 0, 0], footL: { at: [-wide - 0.03, 0, -0.34], heading: -12, down: true }, footR: { at: [wide + 0.03, 0, -0.34 + 0.05 * v(6)], heading: 12, down: true } }
    : { pelvis: [0.02 * v(5), hip - 0.02, 0], pelvisTurn: [0, 4 * v(6), 0], footL: { at: [-wide, 0, 0.03 * v(7)], heading: -10, down: true }, footR: { at: [wide, 0, -0.03 * v(7)], heading: 10, down: true } };
  const hang = (s: number): Reach => chest([s * 0.25, -0.47, -0.08], [s * 0.5, -0.5, 0.8]);
  const arms: Record<Pose, Partial<Key>> = {
    sit: { ...both(s => model([s * (0.13 + 0.03 * v(8)), 0.62, -0.24], [s * 0.9, -0.5, 0.4], [0, -1, 0], [-s * 0.35, -0.1, -0.93])), spine: [8 + 6 * v(9), 0, 0], head: look },
    sink: { ...both(s => chest([s * 0.085, 0.40, -0.13], [s * 0.9, 0.1, -0.45], [-s * 0.6, -0.75, 0.2], [-s * 0.45, 0.35, 0.8])), spine: [10, 0, 0], head: [8, 5 * v(3), 0] },
    stand: v(8) > 0.1 ? { ...both(hang), head: look } : { ...both(s => chest([s * 0.06, -0.10 - 0.05 * s, -0.24], [s * 0.9, -0.7, 0.2], [-s * 0.3, 0, 0.95], [-s * 0.95, 0.1, -0.1])), head: look },
    leap: { ...both(s => chest([s * (0.30 + 0.05 * v(8)), 0.62 + 0.05 * s * v(9), -0.10], [s * 0.9, 0.2, 0.1], [-s * 0.3, 0.1, -0.95], [s * 0.15, 0.98, 0])), spine: [-6, 0, 0], head: [-10, 8 * v(3), 0], pelvisTurn: [-3, 5 * v(6), 0] },
    clapOpen: { ...both(s => chest([s * 0.15, 0.07 + 0.05 * v(8), -0.33], [s * 0.85, -0.6, 0.1], [-s * 0.95, 0, 0.1], [-s * 0.1, 0.65, -0.75])), head: look },
    clapShut: { ...both(s => chest([s * 0.022, 0.09 + 0.05 * v(8), -0.33], [s * 0.85, -0.6, 0.1], [-s, 0, 0], [0, 0.65, -0.75])), head: look },
    waveLeft: { handL: hang(-1), handR: chest([0.10, 0.62, -0.10], [0.9, 0.3, 0.1], [0, 0.1, -1], [-0.35, 0.93, 0]), head: [-4, 10 * v(3), 3] },
    waveRight: { handL: hang(-1), handR: chest([0.36, 0.55, -0.10], [0.9, 0.1, 0.1], [0, 0.1, -1], [0.4, 0.92, 0]), head: [-4, 10 * v(3), -2] },
  };
  const take = buildMove(body, null, [{ t: 0, ...legs, ...arms[id] }], { seconds: 0 });
  return body.stand(Float64Array.from(take.rot[0].flat()), take.root[0]);
}

interface Placed { at: Float32Array; normal: Float32Array; l: PlayerLevel; /** Metres from the ground in the bind pose. */ up: Float32Array }
/** A mesh of the pack on this person, in this pose. */
function place(l: PlayerLevel, { build, head, sleeves, shorts }: Person, body: RigBody, { q, p: joints }: Shape, clothed: boolean): Placed {
  const n = l.vertices, bind = body.rig.bind, still = new Float32Array(n * 3), at = new Float32Array(n * 3), up = new Float32Array(n), v = new Float64Array(3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) still[i * 3 + c] = l.position[i * 3 + c] + l.delta[(build * n + i) * 4 + c] + (l.headAt[i] === NO_HEAD ? 0 : l.headDelta[(head * (l.headDelta.length / 4 / 8) + l.headAt[i]) * 4 + c]);
  if (clothed) {
    // Sleeves and trousers hang off the skin.
    const out = normals(still, l.index);
    for (let i = 0; i < n; i++) { const thick = l.part[i] === PART.skin || l.part[i] === PART.sock ? cloth(l, i, still, sleeves, shorts) : 0; for (let c = 0; c < 3; c++) still[i * 3 + c] += out[i * 3 + c] * thick; }
  }
  for (let i = 0; i < n; i++) {
    up[i] = still[i * 3 + 1];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = l.skinWeight[k] / 255, b = l.skinIndex[k]; if (w === 0) continue;
      qApply(v, 0, q, b * 4, still[i * 3] - bind[b * 3], still[i * 3 + 1] - bind[b * 3 + 1], still[i * 3 + 2] - bind[b * 3 + 2]);
      for (let c = 0; c < 3; c++) at[i * 3 + c] += w * (joints[b * 3 + c] + v[c]);
    }
  }
  return { at, normal: normals(at, l.index), l, up };
}
/** How far everyday clothes stand off this spot of bare skin, metres. 0 is skin. */
function cloth(l: PlayerLevel, i: number, still: Float32Array, sleeves: boolean, shorts: boolean): number {
  const bone = BONES[l.skinIndex[i * 4]].name;
  if (/^(thigh|calf|foot|hem|shorts)/.test(bone) || l.part[i] === PART.sock) return shorts && still[i * 3 + 1] < 0.5 ? 0 : 0.016;
  return sleeves && /^(upperArm|foreArm|clavicle)/.test(bone) ? 0.012 : 0;
}
function normals(at: Float32Array, index: Uint32Array): Float32Array {
  const out = new Float32Array(at.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { out[i] += x; out[i + 1] += y; out[i + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const k = 1 / (Math.hypot(out[i], out[i + 1], out[i + 2]) || 1); out[i] *= k; out[i + 1] *= k; out[i + 2] *= k; }
  return out;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), shown = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const hex = (h: number): Colour => [linear((h >> 16) / 255), linear(((h >> 8) & 255) / 255), linear((h & 255) / 255)];
interface Picture { data: Buffer; width: number; height: number; channels: number }
const picture = async (file: string): Promise<Picture> => { const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height, channels: info.channels }; };
const wrap = (x: number, n: number) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n));

export async function buildSpectators(pack: PlayerPack, dir: string): Promise<void> {
  const [skins, styles, face] = await Promise.all([Promise.all([0, 1, 2, 3].map(i => picture(`${dir}skin${i}.webp`))), Promise.all(pack.hair.map(h => picture(`${dir}hair${h.picture}.webp`))), picture(`${dir}face.webp`)]);
  const W = Math.round(SHEET.width * SCALE), H = Math.round(SHEET.height * SCALE), w = W * FINE, h = H * FINE, sheet = new Float32Array(W * PEOPLE.length * H * POSES.length * 4), across = W * PEOPLE.length;
  const bodies = pack.builds.map((_, b) => new RigBody(pack, b)), light: Vec3 = [0.30, 0.80, -0.52];
  PEOPLE.forEach((who, i) => {
    const rng = createRng(27).fork(`spectator ${i}`), habits = Array.from({ length: 10 }, () => rng.range(-1, 1)), hairs = hex(who.colour), legs = hex(who.legs), coat = linear(who.coat);
    POSES.forEach((id, row) => {
      const depth = new Float32Array(w * h).fill(Infinity), colour = new Float32Array(w * h * 3), body = bodies[who.build], shape = pose(body, id, n => habits[n]);
      const meshes = [place(pack.levels[0], who, body, shape, true), ...(who.hair < 0 ? [] : [place(pack.hair[who.hair].levels[0], who, body, shape, false)])];
      meshes.forEach(({ at, normal, l }, m) => {
        for (let t = 0; t < l.index.length; t += 3) {
          const tri = [l.index[t], l.index[t + 1], l.index[t + 2]], part = m ? PART.hair : l.part[tri[0]], sx = tri.map(k => (0.5 - at[k * 3]) * w), sy = tri.map(k => h - 1.5 * FINE - at[k * 3 + 1] * SCALE * FINE), sz = tri.map(k => at[k * 3 + 2]);
          const area = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sy[1] - sy[0]) * (sx[2] - sx[0]); if (Math.abs(area) < 1e-9 || (!m && area > 0)) continue;
          const wears = part === PART.skin || part === PART.sock ? Math.min(...tri.map(k => cloth(l, k, l.position, who.sleeves, who.shorts))) : 0, calf = part === PART.sock || /^(thigh|calf|foot)/.test(BONES[l.skinIndex[tri[0] * 4]].name);
          const x0 = Math.max(0, Math.floor(Math.min(...sx))), x1 = Math.min(w - 1, Math.ceil(Math.max(...sx))), y0 = Math.max(0, Math.floor(Math.min(...sy))), y1 = Math.min(h - 1, Math.ceil(Math.max(...sy)));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = x + 0.5, py = y + 0.5, a = ((sx[1] - px) * (sy[2] - py) - (sy[1] - py) * (sx[2] - px)) / area, b = ((sx[2] - px) * (sy[0] - py) - (sy[2] - py) * (sx[0] - px)) / area, c = 1 - a - b;
            if (a < 0 || b < 0 || c < 0) continue;
            const o = y * w + x, z = a * sz[0] + b * sz[1] + c * sz[2]; if (z >= depth[o]) continue;
            const mixed = (list: Float32Array, size: number, k: number) => a * list[tri[0] * size + k] + b * list[tri[1] * size + k] + c * list[tri[2] * size + k], u = mixed(l.uv, 2, 0), v = 1 - mixed(l.uv, 2, 1);
            let paint: Colour;
            if (part === PART.hair) {
              const s = styles[who.hair], top = (wrap(v, s.width) * s.width + wrap(u, s.width)) * s.channels; if (s.data[top + s.width * s.width * s.channels] < 102) continue;
              const bright = linear(s.data[top] / 255) * 1.6 + 0.35; paint = who.hat ? [coat * bright, coat * bright, coat * bright] : [hairs[0] * bright, hairs[1] * bright, hairs[2] * bright];
            } else if (part === PART.shirt || (wears > 0 && !calf)) paint = [coat, coat, coat];
            else if (part === PART.shorts || (wears > 0 && calf)) paint = legs;
            else if (part === PART.boot) paint = [0.02, 0.017, 0.015];
            else if (part === PART.sock) paint = [0.5, 0.48, 0.44];
            else if (part === PART.eye) paint = [0.08, 0.07, 0.065];
            else {
              const s = skins[who.skin], k = (wrap(v, s.height) * s.width + wrap(u, s.width)) * s.channels, g = (wrap(v, face.height) * face.width + wrap(u, face.width)) * face.channels;
              const brow = face.data[g] / 255 * 0.82, beard = face.data[g + 1] / 255 * who.beard, scalp = face.data[g + 2] / 255 * (who.hair < 0 ? 0.45 : 1);
              paint = [0, 1, 2].map(c => { let x = linear(s.data[k + c] / 255) * who.tint; x += (hairs[c] * 0.7 - x) * brow; x += (x * 0.35 + hairs[c] * 0.25 - x) * beard; return x + (x * 0.28 + hairs[c] * 0.45 - x) * scalp; }) as unknown as Colour;
            }
            const nx = mixed(normal, 3, 0), ny = mixed(normal, 3, 1), nz = mixed(normal, 3, 2), k = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz)), sun = Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) * k), lit = 0.34 + 0.16 * ny * k + 0.78 * sun;
            depth[o] = z; for (let c = 0; c < 3; c++) colour[o * 3 + c] = paint[c] * lit;
          }
        }
      });
      // Whatever has something close in front of it, or beside it, gets less light.
      const rays = Array.from({ length: 24 }, (_, k) => { const far = (k % 3 + 1) * 0.034 * SCALE * FINE, turn = k * 2.399963; return [Math.round(Math.cos(turn) * far), Math.round(Math.sin(turn) * far)]; });
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        let r = 0, g = 0, b = 0, cover = 0;
        for (let y = Y * FINE; y < (Y + 1) * FINE; y++) for (let x = X * FINE; x < (X + 1) * FINE; x++) {
          const o = y * w + x; if (depth[o] === Infinity) continue;
          let hidden = 0; for (const [dx, dy] of rays) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const d = depth[o] - depth[ny * w + nx]; if (d > 0.012) hidden += clamp((d - 0.012) / 0.05, 0, 1) * (1 - 0.6 * smoothstep(0.1, 0.4, d)); }
          const open = 1 - 0.85 * hidden / rays.length; r += colour[o * 3] * open; g += colour[o * 3 + 1] * open; b += colour[o * 3 + 2] * open; cover++;
        }
        const o = ((row * H + Y) * across + i * W + X) * 4; if (cover) { sheet[o] = r / cover; sheet[o + 1] = g / cover; sheet[o + 2] = b / cover; } sheet[o + 3] = cover / (FINE * FINE);
      }
    });
  });
  // Clear pixels take the colour beside them, or a dark rim would show round everybody.
  const height = H * POSES.length, known = Uint8Array.from({ length: across * height }, (_, o) => (sheet[o * 4 + 3] > 0 ? 1 : 0));
  for (let pass = 1; pass <= 6; pass++) for (let y = 0; y < height; y++) for (let x = 0; x < across; x++) {
    const o = y * across + x; if (known[o]) continue; let n = 0; const sum = [0, 0, 0];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, k = Y * across + X; if (X < 0 || Y < 0 || X >= across || Y >= height || !known[k] || known[k] > pass) continue; n++; for (let c = 0; c < 3; c++) sum[c] += sheet[k * 4 + c]; }
    if (n) { known[o] = pass + 1; for (let c = 0; c < 3; c++) sheet[o * 4 + c] = sum[c] / n; }
  }
  const data = Buffer.alloc(sheet.length); for (let o = 0; o < sheet.length; o++) data[o] = Math.round(255 * clamp(o % 4 === 3 ? sheet[o] : shown(sheet[o]), 0, 1));
  await sharp(data, { raw: { width: across, height, channels: 4 } }).webp({ quality: 90, alphaQuality: 90, exact: true }).toFile(`${dir}crowd.webp`);
}
