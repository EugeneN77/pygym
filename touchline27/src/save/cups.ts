/** Tournaments that are going on, kept on the phone. A save is what the user chose and their own results: all the rest comes out of those again. Nothing that comes from there is trusted. */
import { CUPS, type CupId } from '../config/cups';
import { LAWS, type Format } from '../config/laws';
import type { Nation } from '../config/nations';
import { rules } from '../config/rules';
import { SKILL, type Difficulty } from '../config/skill';
import { createCup, mine, record, type Cup, type Result } from '../cup/cup';

/** To be raised whenever the same results would no longer make the same tournament. */
const VERSION = 1;
export const cupKey = (id: CupId, format: Format): string => `tl27.cup.${id}.${format}`;

const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
function resultFrom(kept: unknown): Result | null {
  if (!Array.isArray(kept) || kept.length !== 4 || !kept.every(whole)) return null;
  const [a, b, tries, theirs] = kept as number[]; if (tries * rules.tryPoints > a || theirs * rules.tryPoints > b) return null;
  return { points: [a, b], tries: [tries, theirs], won: a === b ? null : a > b ? 0 : 1 };
}
/** The tournament that was going on, or null if there is none that makes sense. */
export function loadCup(id: CupId, format: Format): Cup | null {
  try {
    const kept = JSON.parse(localStorage.getItem(cupKey(id, format)) ?? 'null') as Record<'v' | 'nation' | 'minutes' | 'difficulty' | 'seed' | 'results', unknown> | null, plan = CUPS[id];
    if (!kept || kept.v !== VERSION || !plan.formats.includes(format) || !plan.groups.flat().includes(kept.nation as Nation) || !LAWS[format].minutes.includes(kept.minutes as number) || !Object.hasOwn(SKILL, String(kept.difficulty)) || !whole(kept.seed) || !Array.isArray(kept.results)) return null;
    const cup = createCup({ id, format, nation: kept.nation as Nation, minutes: kept.minutes as number, difficulty: kept.difficulty as Difficulty, seed: kept.seed });
    for (const r of kept.results) { const result = resultFrom(r), f = mine(cup); if (!result || !f || f.decides && result.won === null) return null; record(cup, result); }
    return cup;
  } catch { return null; }
}
/** False when the phone will not keep it. It still goes on until the game is closed. */
export function saveCup({ setup: { id, format, nation, minutes, difficulty, seed }, results }: Cup): boolean {
  try { localStorage.setItem(cupKey(id, format), JSON.stringify({ v: VERSION, nation, minutes, difficulty, seed, results: results.map(r => [...r.points, ...r.tries]) })); return true; } catch { return false; }
}
export function dropCup(id: CupId, format: Format): void { try { localStorage.removeItem(cupKey(id, format)); } catch { /* Then there was nothing kept either. */ } }
/** All that are going on or over, in the order of the list. */
export const keptCups = (): Cup[] => Object.values(CUPS).flatMap(({ id, formats }) => formats.map(f => loadCup(id, f)).filter(c => c !== null));
