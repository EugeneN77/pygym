/**
 * How thick every body is to the others: thirteen capsules a build, measured from the mesh and kept in contact.json.
 * They are kept because every tackle, hold and fall was judged with exactly these, and the drawn mesh changes for
 * reasons of its own: cut into fewer triangles, or with the hair taken off. (These heads were measured with short hair on.)
 * `npx tsx pipeline/contact.ts` measures again. After that, `npm run motion` and the films need judging again as well.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { COUNT, PART, PART_BONE, PARTS, type PartName } from '../src/anim/bodyShape';
import { loadPlayers, type Contact, type PlayerPack } from '../src/anim/playerPack';
import { BONE, BONES } from '../src/anim/skeleton';

const N = BONES.length, file = new URL('contact.json', import.meta.url);
export const readContact = async (): Promise<Contact[]> => JSON.parse(await readFile(file, 'utf8'));

/** Which capsule a patch of skin belongs to. */
function partOf(bone: string): number {
  const name = bone.replace('Twist', '');
  if (/^(spine[34]|clavicle)/.test(name)) return PART.chest;
  if (/^(pelvis|spine[12])/.test(name)) return PART.pelvis;
  return PART[name.replace(/^toe/, 'foot') as PartName] ?? -1;
}

export function measure(pack: PlayerPack): Contact[] {
  const l = pack.levels[1], owner = new Int8Array(l.vertices);
  for (let v = 0; v < l.vertices; v++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (l.skinWeight[v * 4 + k] > l.skinWeight[v * 4 + best]) best = k;
    owner[v] = partOf(BONES[l.skinIndex[v * 4 + best]].name);
  }
  return pack.builds.map((_, build) => {
    const bind = new Float64Array(N * 3);
    BONES.forEach((b, i) => { for (let c = 0; c < 3; c++) bind[i * 3 + c] = pack.bindLocal[(build * N + i) * 3 + c] + (b.parent < 0 ? 0 : bind[b.parent * 3 + c]); });
    const skin: number[][][] = PARTS.map(() => []);
    for (let v = 0; v < l.vertices; v++) if (owner[v] >= 0) skin[owner[v]].push([0, 1, 2].map(c => l.position[v * 3 + c] + l.delta[(build * l.vertices + v) * 4 + c]));
    const shape = { ends: new Float64Array(COUNT * 6), radius: new Float64Array(COUNT) };
    PARTS.forEach((part, k) => {
      const at = PART_BONE[k] * 3, joint = [bind[at], bind[at + 1], bind[at + 2]], [a, b, r] = fit(part, skin[k], joint, bind);
      for (let c = 0; c < 3; c++) { shape.ends[k * 6 + c] = a[c] - joint[c]; shape.ends[k * 6 + 3 + c] = b[c] - joint[c]; }
      shape.radius[k] = r;
    });
    // Both sides alike, so that a tackle and its mirror image work the same.
    for (const k of [PART.upperArmL, PART.foreArmL, PART.thighL, PART.calfL, PART.footL]) {
      const other = PARTS.indexOf(PARTS[k].replace(/L$/, 'R') as PartName);
      shape.radius[k] = shape.radius[other] = (shape.radius[k] + shape.radius[other]) / 2;
    }
    return { ends: [...shape.ends], radius: [...shape.radius] };
  });
}

const share = (list: number[], k: number) => list.sort((a, b) => a - b)[Math.round((list.length - 1) * k)];
/** Both ends and the radius of the capsule that follows this skin best. */
function fit(part: PartName, skin: number[][], joint: number[], bind: Float64Array): [number[], number[], number] {
  const range = (c: number, trim = 0.03) => { const v = skin.map(p => p[c]); return [share(v, trim), share(v, 1 - trim)]; };
  const [x0, x1] = range(0), [y0, y1] = range(1), [z0, z1] = range(2), x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
  if (part === 'chest' || part === 'pelvis') {
    // Trunks are wider than deep, so these lie across the body.
    const r = (z1 - z0) / 2, wide = Math.max(0.01, (x1 - x0) / 2 - r);
    return [[-wide, y, z], [wide, y, z], r];
  }
  if (part === 'head') { const r = (x1 - x0 + z1 - z0) / 4; return [[0, y0 + r, z], [0, y1 - r, z], r]; }
  if (part.startsWith('foot')) { const r = (y1 - y0) / 2; return [[x, y, z1 - r], [x, y, z0 + r], r]; }
  const next = BONE[part.replace('upperArm', 'x').replace('foreArm', 'hand').replace('x', 'foreArm').replace('thigh', 'y').replace('calf', 'foot').replace('y', 'calf')] * 3;
  const end = [bind[next], bind[next + 1], bind[next + 2]], d = end.map((e, c) => e - joint[c]), long = d.reduce((s, e) => s + e * e, 0);
  const off = skin.map(p => {
    const u = Math.min(1, Math.max(0, p.reduce((s, e, c) => s + (e - joint[c]) * d[c], 0) / long));
    return Math.hypot(...p.map((e, c) => e - joint[c] - d[c] * u));
  });
  return [joint, end, share(off, 0.5)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const players = loadPlayers(Uint8Array.from(await readFile(new URL('../assets/players.bin', import.meta.url))).buffer);
  await writeFile(file, `[\n${measure(players).map(c => JSON.stringify(c)).join(',\n')}\n]\n`);
}
