/**
 * Looks up a whole team sheet for every country that the owner's own sheets leave out: the newest one in World Rugby's match records.
 * It writes `sheets.local.json`, which stays out of the repository. Entries with `"by": "hand"` are kept: they come from squad lists elsewhere.
 * With `--benches <the markdown>` it looks up the reserves of every country that has a sheet and no reserves yet, for `benches.local.json`: those of the match on the sheet, and where they leave a place open, whoever played there last.
 * Usage: npm run sheets [-- CODE CODE] or npm run sheets -- --benches <the markdown> [CODE CODE]. Then `npm run names -- <the markdown>` puts everything together.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const XV = 15, API = 'https://api.wr-rims-prod.pulselive.com/rugby/v3', AT_ONCE = 6, PAGES = 3;
export interface Sheet { from: string; by?: 'hand'; names: (string | null)[] }
/** Number, name, and whether they came on for somebody. */
export type Listed = [shirt: number, name: string, replacement: boolean];
/** The fifteen of a sheet, shirt 1 first, or null if it does not have them all. */
export function startersOf(list: readonly Listed[]): string[] | null {
  const names: string[] = [], rest: string[] = [];
  // The marks for replacements are not to be trusted: a shirt from 1 to 15 counts even so if nobody else has it.
  for (const [shirt, name, came] of [...list].sort((a, b) => Number(a[2]) - Number(b[2]))) if (shirt >= 1 && shirt <= XV && !names[shirt - 1]) names[shirt - 1] = name; else if (!came) rest.push(name);
  // Somebody who came in for a starter keeps the number of a replacement.
  for (let i = 0; i < XV; i++) names[i] ??= rest.shift()!;
  return names.every(Boolean) ? names : null;
}

/** Somebody in a match: the number, the name, and the position they started in, or `Replacement`. */
export interface Seat { shirt: number; name: string; plays: string }
const KIND: Readonly<Record<string, string>> = { Prop: 'prop', Hooker: 'hooker', Lock: 'lock', Flanker: 'loose', 'Number 8': 'loose', 'Scrum Half': 'half', 'Fly Half': 'ten', Centre: 'centre', Wing: 'back', 'Full Back': 'back' };
/** What the shirts 16 to 23 are for, and who else can do it. */
const BENCH: readonly (readonly [kind: string, near?: string])[] = [['hooker'], ['prop'], ['prop'], ['lock', 'loose'], ['loose', 'lock'], ['half'], ['ten', 'centre'], ['back', 'centre']];
/**
 * The reserves for the shirts 16 to 23, or null where nobody is known. `matches` begins with the one on the sheet, and goes back in time from there.
 * Benches are often filled with more forwards than that, so what somebody has started as counts more than their number.
 */
export function benchOf(starters: readonly string[], matches: readonly (readonly Seat[])[]): (string | null)[] {
  const taken = new Set(starters), bench = BENCH.map((): string | null => null), started = new Map<string, Map<string, number>>();
  for (const p of matches.flat()) { const kind = KIND[p.plays]; if (!kind) continue; const of = started.get(p.name) ?? new Map<string, number>(); of.set(kind, (of.get(kind) ?? 0) + 1); started.set(p.name, of); }
  const known = (p: Seat): boolean => started.has(p.name), came = (p: Seat): boolean => !KIND[p.plays], wears = (p: Seat, i: number): boolean => p.shirt === 16 + i;
  /** How well somebody fits there: 3 it is what they usually are, 2 they have done it, 1 they can. */
  const fit = (p: Seat, i: number): number => { const of = started.get(p.name), [kind, near] = BENCH[i]; if (!of) return 0; return of.get(kind) === Math.max(...of.values()) ? 3 : of.has(kind) ? 2 : near && of.has(near) ? 1 : 0; };
  const sheet = matches[0].filter(came), earlier = matches.slice(1).flatMap(m => [...m.filter(came), ...m.filter(p => !came(p))]);
  const fill = (from: readonly Seat[], suits: (p: Seat, i: number) => boolean): void => { for (let i = 0; i < bench.length; i++) { if (bench[i]) continue; const p = from.find(q => !taken.has(q.name) && suits(q, i)); if (p) { bench[i] = p.name; taken.add(p.name); } } };
  fill(sheet, (p, i) => wears(p, i) && fit(p, i) > 1); fill(sheet, (p, i) => fit(p, i) > 2); fill(sheet, (p, i) => fit(p, i) > 1); fill(sheet, (p, i) => wears(p, i) && !known(p));
  fill(earlier, (p, i) => fit(p, i) > 2); fill(earlier, (p, i) => fit(p, i) > 1); fill([...sheet, ...earlier], (p, i) => fit(p, i) > 0); fill(earlier, (p, i) => came(p) && wears(p, i) && !known(p)); return bench;
}

interface Side { id: string; abbreviation: string }
interface Played { matchId: string; status: string; time: { label: string }; teams: (Side | null)[] }
interface Summary { match: Played; teams: { teamList?: { list?: { number: string | null; positionLabel?: string; isReplacement?: boolean; player: { isReplacement?: boolean; name: { display: string } } }[] } }[] }
async function get<T>(path: string): Promise<T> {
  for (let tries = 0; ; tries++) try { const answer = await fetch(`${API}/${path}`); if (!answer.ok) throw new Error(`${answer.status} for ${path}`); return await answer.json() as T; } catch (error) { if (tries === 3) throw error; await new Promise(go => setTimeout(go, 1500 * (tries + 1))); }
}
async function newest(team: Side): Promise<Sheet | null> {
  const today = new Date().toISOString().slice(0, 10);
  for (let page = 0; page < PAGES; page++) {
    const { content, pageInfo } = await get<{ content: Played[]; pageInfo: { numPages: number } }>(`match?startDate=2002-01-01&endDate=${today}&sort=desc&page=${page}&pageSize=50&sports=mru&teams=${team.id}`);
    for (const played of content.filter(m => m.status.startsWith('C')).sort((a, b) => b.time.label.localeCompare(a.time.label))) {
      const { match, teams } = await get<Summary>(`match/${played.matchId}/summary?language=en`), side = match.teams.findIndex(t => t?.id === team.id);
      const names = startersOf((teams[side]?.teamList?.list ?? []).map(p => [Number(p.number), p.player.name.display, p.isReplacement ?? p.player.isReplacement ?? false]));
      if (names) return { from: `World Rugby, match ${played.matchId}, ${played.time.label}`, names };
    }
    if (page + 1 >= pageInfo.numPages) break;
  }
  return null;
}

/** So many matches back is far enough to know who plays where. */
const BACK = 10;
/** The reserves to go with the sheet of that match. */
async function reserves(code: string, id: string, starters: readonly string[]): Promise<Sheet | null> {
  const first = await get<Summary | null>(`match/${id}/summary?language=en`), team = first?.match?.teams.find(t => t?.abbreviation === code); if (!first || !team) return null; const { label } = first.match.time;
  const seats = ({ match, teams }: Summary): Seat[] => (teams[match.teams.findIndex(t => t?.id === team.id)]?.teamList?.list ?? []).filter(p => p.number).map(p => ({ shirt: Number(p.number), name: p.player.name.display, plays: p.positionLabel ?? 'Replacement' }));
  const { content } = await get<{ content: Played[] }>(`match?startDate=2002-01-01&endDate=${label}&sort=desc&page=0&pageSize=50&sports=mru&teams=${team.id}`), matches = [seats(first)];
  for (const m of content.filter(m => m.status.startsWith('C') && m.matchId !== id && m.time.label <= label).sort((a, b) => b.time.label.localeCompare(a.time.label))) { if (matches.length > BACK) break; const then = await get<Summary | null>(`match/${m.matchId}/summary?language=en`), list = then?.match ? seats(then) : []; if (list.length) matches.push(list); }
  return { from: `World Rugby, match ${id}, ${label}, and the ${matches.length - 1} before it`, names: benchOf(starters, matches) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = (name: string): string => fileURLToPath(new URL(`../${name}.local.json`, import.meta.url)), read = <T>(name: string): Record<string, T> => existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : {};
  const at = process.argv.indexOf('--benches'), only = process.argv.slice(at < 0 ? 2 : at + 2), sheets = read<Sheet>('sheets');
  if (at > 0) {
    // The matches of the owner's own sheets stand in the markdown, with their starters. The others are known from here.
    const benches = read<Sheet>('benches'), wanted: [code: string, id: string, starters: string[]][] = [];
    for (const section of readFileSync(process.argv[at + 1], 'utf8').split(/^### /m).slice(1)) { const code = /^.*\(([A-Z]{3})\)/.exec(section)?.[1], id = /\/match\/([^/]+)\//.exec(section)?.[1]; if (code && id) wanted.push([code, id, [...section.matchAll(/^\| *(?:\d+|—) *\| *([^|]+?) *\| *[^|]+\|$/gm)].map(m => m[1])]); }
    for (const code in sheets) { const id = /match ([^,]+),/.exec(sheets[code].from)?.[1]; if (id && !wanted.some(w => w[0] === code)) wanted.push([code, id, sheets[code].names.filter(n => n !== null)]); }
    const queue = wanted.filter(([code]) => only.length ? only.includes(code) : !benches[code]), save = (): void => writeFileSync(file('benches'), JSON.stringify(benches, null, 1));
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let next; (next = queue.shift());) { const bench = await reserves(...next); if (bench) { benches[next[0]] = bench; save(); } console.log(next[0], bench ? bench.names.filter(Boolean).length : 'nothing'); } }));
    console.log(`${Object.keys(benches).length} teams in benches.local.json`); process.exit();
  }
  const named = read<string[]>('names');
  const { entries } = await get<{ entries: { team: Side }[] }>('rankings/mru?language=en');
  const wanted = entries.map(e => e.team).filter(t => only.length ? only.includes(t.abbreviation) : !sheets[t.abbreviation] && !named[t.abbreviation]);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let team; (team = wanted.shift());) if (sheets[team.abbreviation]?.by !== 'hand') { const sheet = await newest(team); if (sheet) sheets[team.abbreviation] = sheet; console.log(`${team.abbreviation} ${sheet?.from ?? 'has no whole sheet'}`); } }));
  writeFileSync(file('sheets'), JSON.stringify(sheets, null, 1)); console.log(`${Object.keys(sheets).length} teams in sheets.local.json`);
}
