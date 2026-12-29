/** The squad of every country. Without team sheets in the build, the names of two are made up and the others wear their positions. */
import type { Format } from '../config/laws';
import { country } from '../config/nations';
import { strength } from '../config/skill';
import { clamp } from '../core/math';
import type { MatchSetup, Nation, SquadPlayer } from './types';

/** Fifteen names for each team, shirt 1 first. The build fills this in from `names.local.json`. */
type Sheets = Partial<Record<string, readonly string[]>> | null;
declare const __NAMES__: Sheets;
const SHEETS: Sheets = typeof __NAMES__ === 'undefined' ? null : __NAMES__;

type Rated = readonly [shirt: number, build: number, pace: number, tackle: number, punt: number, goal: number];
const RATED: Readonly<Record<Format, readonly Rated[]>> = {
  // The three with the builds of forwards (0 to 2) pack down in scrums and jump in lineouts.
  sevens: [[9, 4, 84, 66, 74, 62], [10, 4, 82, 64, 88, 90], [11, 5, 96, 62, 60, 46], [12, 1, 84, 82, 66, 52], [13, 2, 88, 78, 62, 50], [14, 1, 95, 64, 60, 46], [15, 5, 90, 68, 84, 66]],
  fifteens: [
    [1, 0, 58, 78, 34, 32], [2, 1, 64, 80, 36, 32], [3, 0, 55, 79, 32, 30], [4, 2, 62, 82, 34, 31], [5, 2, 63, 81, 35, 31], [6, 1, 72, 86, 40, 33], [7, 1, 76, 88, 42, 34], [8, 3, 74, 83, 45, 36],
    [9, 4, 84, 66, 74, 62], [10, 4, 82, 64, 88, 90], [11, 5, 96, 62, 60, 46], [12, 3, 84, 82, 66, 52], [13, 3, 88, 78, 62, 50], [14, 5, 95, 64, 60, 46], [15, 5, 90, 68, 84, 66],
  ],
};
const POSITIONS = ['PROP', 'HOOKER', 'PROP', 'LOCK', 'LOCK', 'FLANKER', 'FLANKER', 'NUMBER 8', 'SCRUM-HALF', 'FLY-HALF', 'WING', 'CENTRE', 'CENTRE', 'WING', 'FULL-BACK'];
const NAMES: { readonly [N in Nation]?: readonly string[] } = {
  RSA: ['LANGEVELD', 'NDIMANDE', 'ZIETSMAN', 'WESSELINK', 'RADEBE', 'SNYDERS', 'MASHIGWANE', 'BREYTENBOS', 'MABUZA', 'VAN TONDER', 'KHOZA', 'BRANDT', 'DLOMO', 'ADENDORFF', 'MOODLEY'],
  NZL: ['TE MOANA', 'MARSDEN', 'LEALAIFEA', 'PICKERING', 'RAUKAWA', 'HOLLOWELL', 'SIOSAIA', 'CARMODY', 'HARAWIRA', 'KINGSTON', 'TAMIHANA', 'FALEOLO', 'WHITCOMBE', 'PARAONE', 'SEFTON'],
};
export function squadOf(nation: Nation, format: Format = 'sevens', sheets = SHEETS): SquadPlayer[] {
  const behind = Math.max(0, strength.best - country(nation).points), rate = (rating: number, by: number): number => clamp(Math.round(rating - behind * by), Math.min(rating, strength.least), 99);
  return RATED[format].map(([shirt, build, pace, tackle, punt, goal]) => ({ shirt, name: sheets?.[nation]?.[shirt - 1] ?? (NAMES[nation] ?? POSITIONS)[shirt - 1], build, pace: rate(pace, strength.pace), tackle: rate(tackle, strength.tackle), punt: rate(punt, strength.kicks), goal: rate(goal, strength.kicks) }));
}
export const opponentOf = ({ nation, against }: Pick<MatchSetup, 'nation' | 'against'>): Nation => against ?? (nation === 'RSA' ? 'NZL' : 'RSA');
