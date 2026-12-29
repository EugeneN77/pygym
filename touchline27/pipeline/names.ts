/**
 * Reads real starters from the owner's team sheets into `names.local.json`, which the build puts into the app. Countries that are not in them come from `sheets.local.json`, and the reserves from `benches.local.json`.
 * That file stays out of the repository. Without it the players have made-up names. Usage: npm run names -- <the markdown with the sheets>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRIES } from '../src/config/nations';
import type { Sheet } from './sheets';

const XV = 15;
/** Letters that fit on a plate. */
const ROOM = 18;
/** A name as it stands on the plate over a player: the surname with whatever belongs to it, and of a long one the last part. */
export function plateName(full: string): string {
  const parts = full.trim().replace(/[’‘ʻ`]/g, "'").split(/\s+/).filter((p, i, all) => i === 0 || i === all.length - 1 || !/^.\.?$/.test(p)); if (parts.length > 1) parts.shift();
  while (parts.length > 1 && parts.join(' ').length > ROOM) parts.shift();
  const name = parts.join(' '); return (name.length > ROOM ? name.slice(name.lastIndexOf('-') + 1) : name).toUpperCase().replace(/\bMC(?=[A-Z])/g, 'Mc');
}
interface Starter { plate: string; first: string }
const starter = (full: string): Starter => ({ plate: plateName(full), first: full.trim()[0].toUpperCase() });
/** Two of one name in a team get their first letter. Their shirt is on the plate anyway. */
function apart(names: Starter[]): Starter[] {
  const same = (a: Starter): Starter[] => names.filter(b => b.plate === a.plate);
  return names.map(n => ({ ...n, plate: same(n).length < 2 ? n.plate : `${n.first}. ${n.plate}` }));
}
/** The plates of a team. Null is a shirt whose player nobody knows. */
type Plates = (string | null)[];
function platesOf(names: readonly (Starter | null)[]): Plates { const known = apart(names.filter(n => n !== null)); return names.map(n => n === null ? null : known.shift()!.plate); }
/** What full names have on their plates. */
export const apartOf = (names: readonly (string | null)[]): Plates => platesOf(names.map(n => n === null ? null : starter(n)));
/** Every whole sheet by the code of its team: fifteen names, shirt 1 first, and after them the full names from the benches. */
export function readSheets(markdown: string, benches: Readonly<Record<string, readonly (string | null)[]>> = {}): Record<string, Plates> {
  const sheets: Record<string, Plates> = {};
  for (const section of markdown.split(/^### /m).slice(1)) {
    const code = /^.*\(([A-Z]{3})\)/.exec(section)?.[1]; if (!code) continue;
    const names: Starter[] = [], rest: Starter[] = [];
    for (const [, shirt, name] of section.matchAll(/^\| *(\d+|—) *\| *([^|]+?) *\| *[^|]+\|$/gm)) { const n = Number(shirt); if (n >= 1 && n <= XV && !names[n - 1]) names[n - 1] = starter(name); else rest.push(starter(name)); }
    // Whoever has no number, or that of a replacement, came in for a starter and plays in that starter's place.
    for (let i = 0; i < XV; i++) names[i] ??= rest.shift()!;
    if (rest.length === 0 && names.every(Boolean)) sheets[code] = platesOf([...names, ...(benches[code] ?? []).map(n => n === null ? null : starter(n))]);
  }
  return sheets;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const from = process.argv[2]; if (!from) throw new Error('Name the markdown file with the team sheets');
  const local = (name: string): string => fileURLToPath(new URL(`../${name}.local.json`, import.meta.url)), read = (name: string): Record<string, Sheet> => existsSync(local(name)) ? JSON.parse(readFileSync(local(name), 'utf8')) : {};
  const benches = Object.fromEntries(Object.entries(read('benches')).map(([code, { names }]) => [code, names])), sheets = readSheets(readFileSync(from, 'utf8'), benches), found = read('sheets'); for (const code of ['RSA', 'NZL']) if (!sheets[code]) throw new Error(`No whole sheet for ${code}`);
  for (const code in found) sheets[code] ??= apartOf([...found[code].names, ...(benches[code] ?? [])]);
  const missing = COUNTRIES.filter(c => !sheets[c.code]).map(c => c.code);
  writeFileSync(local('names'), JSON.stringify(sheets, null, 1)); console.log(`${Object.keys(sheets).length} teams in names.local.json, ${Object.values(sheets).filter(s => s.length === 23 && !s.includes(null)).length} of them with a whole bench${missing.length ? `, without ${missing.join(' ')}` : ''}`);
}
