/** Shrinks the CC0 source textures to phone size. */
import sharp from 'sharp';
import type { PlayerLevel } from '../src/anim/playerPack';
import { PART } from '../src/anim/skeleton';
import { clamp } from '../src/core/math';
import { createRng } from '../src/core/rng';
import { readFromZip } from './sources';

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

  // Cloth: fold direction in red and green, soft shadow in blue.
  const raw = async (path: string) =>
    sharp(await readFromZip('mhAssets', path)).removeAlpha().resize(1024, 1024).raw().toBuffer();
  const [normal, shade] = await Promise.all([raw(`${SUIT}_normal.png`), raw(`${SUIT}_ao.png`)]);
  const cloth = Buffer.alloc(1024 * 1024 * 3);
  for (let i = 0; i < cloth.length; i += 3) { cloth[i] = normal[i]; cloth[i + 1] = normal[i + 1]; cloth[i + 2] = shade[i]; }
  await sharp(cloth, { raw: { width: 1024, height: 1024, channels: 3 } }).webp({ quality: 92 }).toFile(`${out}cloth.webp`);

  // Boots go grey so the game can tint them. Plain panels cover the stripes, which looked like a maker's mark.
  const panels = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><filter id="f"><feGaussianBlur stdDeviation="2"/></filter>
    <g fill="#cdcdcd" filter="url(#f)"><path d="M108 268L196 256L202 330L198 374L84 384L92 318Z"/><path d="M298 256L386 268L408 318L412 378L300 374Z"/>
    <circle cx="150" cy="95" r="14" fill="#262626"/></g></svg>`);
  const grey = await sharp(await readFromZip('mhAssets', 'clothes/shoes05/shoes05_diffuse.png')).removeAlpha().resize(512, 512).grayscale().png().toBuffer();
  await sharp(grey).composite([{ input: panels }]).webp({ quality: 86 }).toFile(`${out}boots.webp`);
  await sharp(await readFromZip('mhAssets', 'hair/short04/short04_diffuse.png')).ensureAlpha().resize(512, 512)
    .webp({ quality: 86, alphaQuality: 90 }).toFile(`${out}hair.webp`);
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
  const around = Math.atan2(x, -(z + 0.05));
  const hairline = line([[0, 1.843], [0.45, 1.846], [0.8, 1.836], [1, 1.805], [1.12, 1.772], [1.4, 1.768], [1.5, 1.79], [2, 1.735], [2.5, 1.708], [3.2, 1.702]], around);
  return [brow, beard, edge(y - hairline, 0.01)];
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
