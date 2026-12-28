/** Two squads. Their names are made up, unless the build was given team sheets. */
import type { Nation, SquadPlayer } from './types';

/** Fifteen names for each team, shirt 1 first. The build fills this in from `names.local.json`. */
type Sheets = Partial<Record<string, readonly string[]>> | null;
declare const __NAMES__: Sheets;
const SHEETS: Sheets = typeof __NAMES__ === 'undefined' ? null : __NAMES__;

// The three with the builds of forwards (0 to 2) pack down in scrums and jump in lineouts.
const RATED: [shirt: number, build: number, pace: number, tackle: number, punt: number, goal: number][] = [
  [9, 4, 84, 66, 74, 62], [10, 4, 82, 64, 88, 90], [11, 5, 96, 62, 60, 46], [12, 1, 84, 82, 66, 52], [13, 2, 88, 78, 62, 50], [14, 1, 95, 64, 60, 46], [15, 5, 90, 68, 84, 66],
];
const NAMES: Record<Nation, string[]> = {
  RSA: ['MABUZA', 'VAN TONDER', 'KHOZA', 'BRANDT', 'DLOMO', 'ADENDORFF', 'MOODLEY'],
  NZL: ['HARAWIRA', 'KINGSTON', 'TAMIHANA', 'FALEOLO', 'WHITCOMBE', 'PARAONE', 'SEFTON'],
};
export const squadOf = (nation: Nation, sheets = SHEETS): SquadPlayer[] =>
  RATED.map(([shirt, build, pace, tackle, punt, goal], i) => ({ shirt, name: sheets?.[nation]?.[shirt - 1] ?? NAMES[nation][i], build, pace, tackle, punt, goal }));
