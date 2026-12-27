/** Free source material, pinned by address and checksum, kept in pipeline/cache/. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CACHE = fileURLToPath(new URL('./cache/', import.meta.url));
const MAKEHUMAN_COMMIT = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482';
const CMU_COMMIT = '09a07f54f3bbb58797325f009282d0b2048a2871';

export const CMU_CLIPS = {
  '111_28': 'b44410be23d5895756b97960e0e40e78365f71a00ca4400edec6ea806d1a085d',
  '07_01': 'f8d82ea6ed1aab0cb7d9ee680f476b65471e2322e1da84add8a8527a2cb0b9a2',
  '35_17': '50c6469efea1edbba0f7acd46b1fa72e0b74b78e1698aa1b441990bd2a78d730',
  '102_10': '61575e8de393d7d6fa6a1df9af6eff0c34ca57fbbd89b0ea6728a3acad0d315d',
} as const;
export type CmuClip = keyof typeof CMU_CLIPS;
export type SourceId = 'makehuman' | 'mhAssets' | `cmu/${CmuClip}`;

interface Source { url: string; sha256: string; file: string }

function describe(id: SourceId): Source {
  if (id === 'makehuman') return {
    url: `https://codeload.github.com/makehumancommunity/makehuman/zip/${MAKEHUMAN_COMMIT}`,
    sha256: '1604d6b35925c8b1c0a7a5e8be8d1f01a53ca8dd80e07dea95c1ba84b192e9b5', file: 'makehuman.zip',
  };
  if (id === 'mhAssets') return {
    url: 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
    sha256: 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107', file: 'mhAssets.zip',
  };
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
  const { url, sha256, file } = describe(id);
  const path = CACHE + file;
  if (verified.has(path)) return path;
  if (!existsSync(path)) {
    await mkdir(dirname(path), { recursive: true });
    // curl rather than fetch, so proxy and certificate settings of the machine apply.
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', `${path}.part`, url]);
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
