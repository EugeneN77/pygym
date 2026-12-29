/**
 * Reads real starters from the owner's team sheets into `names.local.json`, which the build puts into the app. Countries that are not in them come from `sheets.local.json`.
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
/** Two of one name in a team get their first letter, and their shirt as well if that is the same. */
function apart(names: Starter[]): Starter[] {
  const same = (a: Starter): Starter[] => names.filter(b => b.plate === a.plate);
  return names.map((n, i) => ({ ...n, plate: same(n).length < 2 ? n.plate : `${n.first}. ${n.plate}${same(n).filter(b => b.first === n.first).length < 2 ? '' : ` ${i + 1}`}` }));
}
/** What fifteen full names have on their plates. */
export const apartOf = (names: readonly string[]): string[] => apart(names.map(starter)).map(n => n.plate);
/** Every whole sheet by the code of its team: fifteen names, shirt 1 first. */
export function readSheets(markdown: string): Record<string, string[]> {
  const sheets: Record<string, string[]> = {};
  for (const section of markdown.split(/^### /m).slice(1)) {
    const code = /^.*\(([A-Z]{3})\)/.exec(section)?.[1]; if (!code) continue;
    const names: Starter[] = [], rest: Starter[] = [];
    for (const [, shirt, name] of section.matchAll(/^\| *(\d+|—) *\| *([^|]+?) *\| *[^|]+\|$/gm)) { const n = Number(shirt); if (n >= 1 && n <= XV && !names[n - 1]) names[n - 1] = starter(name); else rest.push(starter(name)); }
    // Whoever has no number, or that of a replacement, came in for a starter and plays in that starter's place.
    for (let i = 0; i < XV; i++) names[i] ??= rest.shift()!;
    if (rest.length === 0 && names.every(Boolean)) sheets[code] = apart(names).map(n => n.plate);
  }
  return sheets;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const from = process.argv[2]; if (!from) throw new Error('Name the markdown file with the team sheets');
  const sheets = readSheets(readFileSync(from, 'utf8')); for (const code of ['RSA', 'NZL']) if (!sheets[code]) throw new Error(`No whole sheet for ${code}`);
  const local = (name: string): string => fileURLToPath(new URL(`../${name}.local.json`, import.meta.url)), found: Record<string, Sheet> = existsSync(local('sheets')) ? JSON.parse(readFileSync(local('sheets'), 'utf8')) : {};
  for (const code in found) sheets[code] ??= apartOf(found[code].names);
  const missing = COUNTRIES.filter(c => !sheets[c.code]).map(c => c.code);
  writeFileSync(local('names'), JSON.stringify(sheets, null, 1)); console.log(`${Object.keys(sheets).length} teams in names.local.json${missing.length ? `, without ${missing.join(' ')}` : ''}`);
}
