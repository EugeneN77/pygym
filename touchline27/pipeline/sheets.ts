/**
 * Looks up a whole team sheet for every country that the owner's own sheets leave out: the newest one in World Rugby's match records.
 * It writes `sheets.local.json`, which stays out of the repository. Entries with `"by": "hand"` are kept: they come from squad lists elsewhere.
 * Usage: npm run sheets [-- CODE CODE]. Then `npm run names -- <the markdown>` puts both together.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const XV = 15, API = 'https://api.wr-rims-prod.pulselive.com/rugby/v3', AT_ONCE = 6, PAGES = 3;
export interface Sheet { from: string; by?: 'hand'; names: string[] }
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

interface Side { id: string; abbreviation: string }
interface Played { matchId: string; status: string; time: { label: string }; teams: (Side | null)[] }
interface Summary { match: Played; teams: { teamList?: { list?: { number: string; isReplacement?: boolean; player: { isReplacement?: boolean; name: { display: string } } }[] } }[] }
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = (name: string): string => fileURLToPath(new URL(`../${name}.local.json`, import.meta.url)), read = <T>(name: string): Record<string, T> => existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : {};
  const sheets = read<Sheet>('sheets'), named = read<string[]>('names'), only = process.argv.slice(2);
  const { entries } = await get<{ entries: { team: Side }[] }>('rankings/mru?language=en');
  const wanted = entries.map(e => e.team).filter(t => only.length ? only.includes(t.abbreviation) : !sheets[t.abbreviation] && !named[t.abbreviation]);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let team; (team = wanted.shift());) if (sheets[team.abbreviation]?.by !== 'hand') { const sheet = await newest(team); if (sheet) sheets[team.abbreviation] = sheet; console.log(`${team.abbreviation} ${sheet?.from ?? 'has no whole sheet'}`); } }));
  writeFileSync(file('sheets'), JSON.stringify(sheets, null, 1)); console.log(`${Object.keys(sheets).length} teams in sheets.local.json`);
}
