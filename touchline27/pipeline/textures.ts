/** Shrinks the CC0 source textures to phone size. */
import sharp from 'sharp';
import type { PlayerLevel } from '../src/anim/playerPack';
import { PART } from '../src/anim/skeleton';
import { clamp } from '../src/core/math';
import { createRng } from '../src/core/rng';
import { readFromZip } from './sources';
import { PICTURES } from './variety';

const SKINS = [
  'skins/young_african_male/young_darkskinned_male_diffuse.png',
  'skins/middleage_african_male/middleage_darkskinned_male_diffuse.png',
  'skins/young_caucasian_male/young_lightskinned_male_diffuse.png',
  'skins/young_asian_male/young_lightskinned_male_diffuse3.png',
];
const SUIT = 'clothes/male_casualsuit06/male_casualsuit06';

export async function buildTextures(out: string): Promise<void> {
  await Promise.all(SKINS.map(async (path, i) =>
    sharp(await readFromZip('mhAssets', path)).removeAlpha().resize(1024, 1024).webp({ quality: 86 }).toFile(`${out}skin${i}.webp`)));

  // Cloth: fold direction in red and green, soft shadow in blue. Folds are so soft that half the size of the skins shows them just as well.
  const raw = async (path: string) =>
    sharp(await readFromZip('mhAssets', path)).removeAlpha().resize(1024, 1024).raw().toBuffer();
  const [normal, shade] = await Promise.all([raw(`${SUIT}_normal.png`), raw(`${SUIT}_ao.png`)]);
  const cloth = Buffer.alloc(1024 * 1024 * 3);
  for (let i = 0; i < cloth.length; i += 3) { cloth[i] = normal[i]; cloth[i + 1] = normal[i + 1]; cloth[i + 2] = shade[i]; }
  await sharp(cloth, { raw: { width: 1024, height: 1024, channels: 3 } }).resize(512, 512).webp({ quality: 92 }).toFile(`${out}cloth.webp`);

  // Boots go grey so the game can tint them. Plain panels cover the stripes, which looked like a maker's mark.
  const panels = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><filter id="f"><feGaussianBlur stdDeviation="2"/></filter>
    <g fill="#cdcdcd" filter="url(#f)"><path d="M108 268L196 256L202 330L198 374L84 384L92 318Z"/><path d="M298 256L386 268L408 318L412 378L300 374Z"/>
    <circle cx="150" cy="95" r="14" fill="#262626"/></g></svg>`);
  const grey = await sharp(await readFromZip('mhAssets', 'clothes/shoes05/shoes05_diffuse.png')).removeAlpha().resize(512, 512).grayscale().png().toBuffer();
  await sharp(grey).composite([{ input: panels }]).webp({ quality: 86 }).toFile(`${out}boots.webp`);
  await Promise.all(PICTURES.map((from, i) => buildHair(from, `${out}hair${i}.webp`)));
  await buildCap(`${out}hair${PICTURES.length}.webp`);
}

const HAIR_SIZE = 512;
/**
 * Strands as grey, all styles equally bright on average, for the game to colour.
 *
 * The upper half says how bright a spot is and the lower half how much of it is hair, because a browser forgets the colour of anything see-through.
 */
async function buildHair(style: string, to: string): Promise<void> {
  const file = `hair/${style}/${style === 'afro01' ? 'afro' : style}_diffuse.png`;
  const { data } = await sharp(await readFromZip('mhAssets', file)).ensureAlpha().resize(HAIR_SIZE, HAIR_SIZE).raw().toBuffer({ resolveWithObject: true });
  const light = (i: number) => (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
  let sum = 0, square = 0, n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { const x = light(i); sum += x; square += x * x; n++; }
  const average = sum / n, spread = Math.sqrt(square / n - average * average);
  const texels = data.length / 4, both = Buffer.alloc(texels * 2);
  for (let i = 0; i < texels; i++) { both[i] = data[i * 4 + 3] < 8 ? 128 : Math.round(255 * clamp(0.5 + (light(i * 4) - average) / spread * 0.17, 0.08, 1)); both[texels + i] = data[i * 4 + 3]; }
  await grey(both, to);
}
const grey = (both: Buffer, to: string) => sharp(both, { raw: { width: HAIR_SIZE, height: HAIR_SIZE * 2, channels: 1 } }).webp({ quality: 88 }).toFile(to);

/** The scrum cap seen from above with its sides laid out flat: the brow at the bottom, an ear left and right. The dark corner is the strap. */
async function buildCap(to: string): Promise<void> {
  const pad = (d: string) => `<path d="${d}"/>`, ear = (x: number) => [[0, -26], [0, 0], [0, 26], [x < 256 ? -22 : 22, -13], [x < 256 ? -22 : 22, 13]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${268 + dy}" r="8"/>`).join('');
  const stripes = [-1, 0, 1].map(i => pad(`M${256 + i * 62 - 25} 92 h50 v330 h-50 Z`)).join('');
  const sides = [-1, 1].map(s => { const x = (d: number) => 256 + s * d; return pad(`M${x(98)} 118 L${x(136)} 96 L${x(196)} 172 L${x(172)} 190 L${x(98)} 190 Z`) + pad(`M${x(98)} 202 L${x(236)} 202 L${x(240)} 330 L${x(98)} 330 Z`) + pad(`M${x(98)} 342 L${x(176)} 342 L${x(196)} 356 L${x(140)} 424 L${x(98)} 398 Z`); }).join('');
  const picture = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><filter id="f"><feGaussianBlur stdDeviation="3"/></filter>
    <rect width="512" height="512" fill="#5c5c5c"/><circle cx="256" cy="256" r="250" fill="none" stroke="#a0a0a0" stroke-width="14"/>
    <g fill="#9c9c9c" stroke="#8a8a8a" stroke-width="7" stroke-linejoin="round" filter="url(#f)">${stripes}${sides}</g><g fill="#1c1c1c">${ear(76)}${ear(436)}</g><rect width="40" height="40" y="472" fill="#707070"/></svg>`);
  const shade = await sharp(picture).removeAlpha().grayscale().raw().toBuffer();
  await grey(Buffer.concat([shade, Buffer.alloc(shade.length, 255)]), to);
}

/** Joins points given as [x, y] with straight lines. */
function line(points: [number, number][], x: number): number {
  let i = 1;
  while (i < points.length - 1 && x > points[i][0]) i++;
  const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
  return y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1);
}
/** 1 inside, 0 outside, soft across `soft` metres. `d` grows inwards. */
const edge = (d: number, soft: number) => { const t = clamp(d / soft + 0.5, 0, 1); return t * t * (3 - 2 * t); };

/** Height of the hairline on the average head, all the way round, metres. */
export const hairline = (x: number, z: number): number =>
  line([[0, 1.843], [0.45, 1.846], [0.8, 1.836], [1, 1.805], [1.12, 1.772], [1.4, 1.768], [1.5, 1.79], [2, 1.735], [2.5, 1.708], [3.2, 1.702]], Math.atan2(Math.abs(x), -(z + 0.05)));

/** How much eyebrow, beard and scalp hair grows at a point on the average head, in metres. */
function growth(px: number, y: number, z: number): [brow: number, beard: number, scalp: number] {
  const x = Math.abs(px);
  const brow = z < -0.11 && x > 0.008 && x < 0.062
    ? edge(line([[0.01, 0.0042], [0.03, 0.0046], [0.048, 0.003], [0.057, 0.0008]], x) - Math.abs(y - line([[0.01, 1.787], [0.026, 1.7905], [0.043, 1.7935], [0.057, 1.787]], x)), 0.003)
      * edge(x - 0.0105, 0.005) * edge(0.056 - x, 0.006)
    : 0;
  const cheek = line([[0, 1.7145], [0.024, 1.711], [0.034, 1.698], [0.052, 1.702], [0.066, 1.722], [0.074, 1.748]], x);
  const lips = edge(1 - Math.hypot(x / 0.027, (y - 1.6945) / 0.0105), 0.25);
  const beard = z < -0.045 ? edge(cheek - y, 0.016) * edge(y - line([[-0.16, 1.645], [-0.1, 1.632], [-0.045, 1.66]], z), 0.014) * (1 - lips) : 0;
  return [brow, beard, edge(y - hairline(x, z), 0.01)];
}

/** Paints eyebrows (red), beard (green) and scalp hair (blue) for the game to tint. */
export async function buildFace(near: PlayerLevel, out: string): Promise<void> {
  const size = 1024, data = Buffer.alloc(size * size * 3), rng = createRng(27);
  const grain = Float32Array.from({ length: size * size }, () => rng.next());
  for (let t = 0; t < near.index.length; t += 3) {
    const tri = [...near.index.subarray(t, t + 3)];
    if (near.part[tri[0]] !== PART.skin || tri.some(i => near.position[i * 3 + 1] < 1.6)) continue;
    const [a, b, c] = tri.map(i => [near.uv[i * 2] * size, (1 - near.uv[i * 2 + 1]) * size]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    const range = (k: number) => [Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]) - 1)), Math.min(size - 1, Math.ceil(Math.max(a[k], b[k], c[k]) + 1))];
    const [x0, x1] = range(0), [y0, y1] = range(1), slack = Math.min(0.3, 1.5 / Math.sqrt(Math.abs(area)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const wa = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, wb = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w = [wa, wb, 1 - wa - wb];
      if (w.some(v => v < -slack)) continue;
      const at = (k: number) => tri.reduce((sum, i, n) => sum + near.position[i * 3 + k] * w[n], 0);
      const rough = grain[y * size + x];
      growth(at(0), at(1), at(2)).forEach((g, k) => {
        const o = (y * size + x) * 3 + k, strength = k === 0 ? 0.7 + 0.3 * rough : 0.55 + 0.45 * rough;
        data[o] = Math.max(data[o], Math.round(255 * g * strength));
      });
    }
  }
  await sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 88, smartSubsample: true }).toFile(`${out}face.webp`);
}
