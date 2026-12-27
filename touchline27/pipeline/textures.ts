/** Shrinks the CC0 source textures to phone size. */
import sharp from 'sharp';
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

  // Boots go grey so the game can tint them, which also removes the original colourway.
  await sharp(await readFromZip('mhAssets', 'clothes/shoes05/shoes05_diffuse.png')).removeAlpha().resize(512, 512)
    .grayscale().webp({ quality: 86 }).toFile(`${out}boots.webp`);
  await sharp(await readFromZip('mhAssets', 'hair/short04/short04_diffuse.png')).ensureAlpha().resize(512, 512)
    .webp({ quality: 86, alphaQuality: 90 }).toFile(`${out}hair.webp`);
}
