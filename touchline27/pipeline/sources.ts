/** Free source material, pinned by address and checksum, kept in pipeline/cache/. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const CACHE = fileURLToPath(new URL('./cache/', import.meta.url));
const MAKEHUMAN_COMMIT = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482';
const CMU_COMMIT = '09a07f54f3bbb58797325f009282d0b2048a2871';

export const CMU_CLIPS = {
  '111_28': 'b44410be23d5895756b97960e0e40e78365f71a00ca4400edec6ea806d1a085d',
  '07_01': 'f8d82ea6ed1aab0cb7d9ee680f476b65471e2322e1da84add8a8527a2cb0b9a2',
  '35_17': '50c6469efea1edbba0f7acd46b1fa72e0b74b78e1698aa1b441990bd2a78d730',
  '102_10': '61575e8de393d7d6fa6a1df9af6eff0c34ca57fbbd89b0ea6728a3acad0d315d',
  '139_16': 'ed3b10df446bc12caa2666f625f1fdb190f63b12c0caae9daaddfa7748fb135e',
  '139_18': '32bda531c094690b86e7aad23312a2e839afe2a621452d2bab2c99fdbe2a553d',
  '140_09': 'f436f560e73b6b67d6afc179bb35d584bbfe2f95b34d5166395bcd2dccda6cc2',
  '127_15': '6f8f4bbafe823f15e7d9e8719f49712c12adb6eb7c1815fd26eaee5d0f20a6d7',
  '127_13': '77bcfc6720553045d9461ab2d75eef5a6b6db090979f4a5662a3b62038f1b75a',
  '127_24': 'a707c094b8f213c1e641da584357eb7402fdb75ab55e224bf9113cec89cb8bab',
  '128_11': '7303677b4d3d0d162b05d71d8db81770594cde1ed36924abcbeffcf744f942c6',
  '10_03': 'f958f4a745c3bba254f006ce8fb78448d8ff71a3559ae9638703008fb84a2611',
  '10_06': '338ef1adcf47bfd684b3474006829e2148b1cb31f424f9010e6f418a36caad04',
  '11_01': 'edbc755b10237a9eb3b51076665531766db19eb5ad9f570ffd251395ab0572bd',
  '127_17': '5014cb1d4992f277bc60a1ff79112c4ef4a733730aa0e5d852d88a355aa7a795',
  '77_03': 'c639c5515f8b0c976ee760ff8854cee51598f14eeb1b8cacfe42c0d01885ef83',
} as const;
export type CmuClip = keyof typeof CMU_CLIPS;

/** Two files out of the 1.4 GB archive of 100STYLE (CC BY 4.0), read by their place in it. */
const STYLE_ZIP = 'https://zenodo.org/records/8127870/files/100STYLE.zip?download=1';
const STYLE_CLIPS = {
  Neutral_SR: { at: 732783375, packed: 1107065, sha256: '804046d4d29109515fa3f6268f85873bab1dc3d08b87dabbe644eddbf00aec71' },
  Neutral_BR: { at: 725481442, packed: 1863802, sha256: '5661951058a5ec50e02a6708a5f9d3ccd09ff768051584cac9611aee8402ea13' },
} as const;
export type StyleClip = keyof typeof STYLE_CLIPS;
export type MotionId = `cmu/${CmuClip}` | `style/${StyleClip}`;
export type SourceId = 'makehuman' | 'mhAssets' | MotionId;

interface Source { url: string; sha256: string; file: string; /** Where the file sits inside a larger archive. */ inside?: { at: number; packed: number } }

function describe(id: SourceId): Source {
  if (id === 'makehuman') return {
    url: `https://codeload.github.com/makehumancommunity/makehuman/zip/${MAKEHUMAN_COMMIT}`,
    sha256: '1604d6b35925c8b1c0a7a5e8be8d1f01a53ca8dd80e07dea95c1ba84b192e9b5', file: 'makehuman.zip',
  };
  if (id === 'mhAssets') return {
    url: 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
    sha256: 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107', file: 'mhAssets.zip',
  };
  if (id.startsWith('style/')) {
    const { sha256, ...inside } = STYLE_CLIPS[id.slice(6) as StyleClip];
    return { url: STYLE_ZIP, sha256, file: `${id}.bvh`, inside };
  }
  const clip = id.slice(4) as CmuClip;
  const subject = clip.split('_')[0].padStart(3, '0');
  return {
    url: `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/${CMU_COMMIT}/data/${subject}/${clip}.bvh`,
    sha256: CMU_CLIPS[clip], file: `cmu/${clip}.bvh`,
  };
}

const verified = new Set<string>();

/** Downloads once, checks the contents every run, and returns the local path. */
export async function fetchSource(id: SourceId): Promise<string> {
  const { url, sha256, file, inside } = describe(id);
  const path = CACHE + file;
  if (verified.has(path)) return path;
  if (!existsSync(path)) {
    await mkdir(dirname(path), { recursive: true });
    // curl rather than fetch, so proxy and certificate settings of the machine apply.
    // An entry in a zip starts with a 30-byte header, its name and some extras, all under 1 kB.
    const range = inside ? ['-r', `${inside.at}-${inside.at + inside.packed + 1024}`] : [];
    execFileSync('curl', ['-fsSL', '--retry', '3', ...range, '-o', `${path}.part`, url]);
    if (inside) {
      const zip = await readFile(`${path}.part`), start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
      await writeFile(`${path}.part`, inflateRawSync(zip.subarray(start, start + inside.packed)));
    }
    await rename(`${path}.part`, path);
  }
  const actual = createHash('sha256').update(await readFile(path)).digest('hex');
  if (actual !== sha256) throw new Error(`${file} has checksum ${actual}, expected ${sha256}. Delete it and try again.`);
  verified.add(path);
  return path;
}

const unpacking = new Map<string, Promise<string>>();

async function unpack(id: 'makehuman' | 'mhAssets', entry: string): Promise<string> {
  const out = `${CACHE}${id}/${entry}`;
  if (existsSync(out)) return out;
  const zip = await fetchSource(id);
  const inner = id === 'makehuman' ? `makehuman-${MAKEHUMAN_COMMIT}/makehuman/data/${entry}` : entry;
  await mkdir(dirname(out), { recursive: true });
  // Written under another name first, so nobody ever reads half a file.
  const part = `${out}.${process.pid}.part`;
  await writeFile(part, execFileSync('unzip', ['-p', zip, inner], { maxBuffer: 1 << 28 }));
  await rename(part, out);
  return out;
}

/** Reads one file out of a zip source, unpacking it into the cache the first time. */
export async function readFromZip(id: 'makehuman' | 'mhAssets', entry: string): Promise<Buffer> {
  const key = `${id}/${entry}`;
  if (!unpacking.has(key)) unpacking.set(key, unpack(id, entry));
  return readFile(await unpacking.get(key)!);
}
