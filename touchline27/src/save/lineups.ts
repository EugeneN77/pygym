/** The teams that the user has picked, kept on the phone: one for every country in each format. The default ones are not kept. Nothing that comes from there is trusted. */
import type { Format } from '../config/laws';
import type { Nation } from '../config/nations';
import { isLineup, usualLineup } from '../sim/squads';

const KEY = 'tl27.teams';
const nameOf = (format: Format, nation: Nation): string => `${format}.${nation}`;
/** Everything that was kept, whatever it is. */
function all(): Record<string, unknown> { const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return typeof kept === 'object' && kept !== null && !Array.isArray(kept) ? { ...kept } : {}; }

/** The shirt in each place, or null for the default team. */
export function loadLineup(format: Format, nation: Nation): number[] | null {
  try { const lineup = all()[nameOf(format, nation)]; return isLineup(format, lineup) ? [...lineup] : null; } catch { return null; }
}
/** False when the phone will not keep it. It still counts until the game is closed. */
export function saveLineup(format: Format, nation: Nation, lineup: readonly number[] | null): boolean {
  let kept: Record<string, unknown>; try { kept = all(); } catch { kept = {}; }
  const usual = usualLineup(format); if (lineup?.some((shirt, place) => shirt !== usual[place])) kept[nameOf(format, nation)] = lineup; else delete kept[nameOf(format, nation)];
  try { if (Object.keys(kept).length) localStorage.setItem(KEY, JSON.stringify(kept)); else localStorage.removeItem(KEY); return true; } catch { return false; }
}
