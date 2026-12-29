/** The squads of every country: who runs on, and who sits on the bench. Without team sheets in the build, the names of two are made up and the others wear their positions. */
import type { Format } from '../config/laws';
import { country } from '../config/nations';
import { strength } from '../config/skill';
import { clamp } from '../core/math';
import type { MatchSetup, Nation, SquadPlayer } from './types';

/** Up to twenty-three names for each team, shirt 1 first, and null for somebody whom nobody knows. The build fills this in from `names.local.json`. */
type Sheets = Partial<Record<string, readonly (string | null)[]>> | null;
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
/** The reserves. */
const BENCH: Readonly<Record<Format, readonly Rated[]>> = {
  sevens: [[7, 1, 86, 80, 60, 48], [8, 2, 85, 79, 60, 48], [21, 4, 86, 62, 72, 60], [22, 4, 83, 66, 84, 84], [23, 5, 93, 62, 68, 50]],
  fifteens: [[16, 1, 66, 77, 35, 31], [17, 0, 59, 76, 33, 30], [18, 0, 56, 77, 31, 30], [19, 2, 64, 79, 34, 30], [20, 1, 78, 84, 42, 33], [21, 4, 86, 63, 72, 64], [22, 4, 84, 66, 84, 84], [23, 5, 93, 64, 68, 52]],
};
const POSITIONS = [
  'PROP', 'HOOKER', 'PROP', 'LOCK', 'LOCK', 'FLANKER', 'FLANKER', 'NUMBER 8', 'SCRUM-HALF', 'FLY-HALF', 'WING', 'CENTRE', 'CENTRE', 'WING', 'FULL-BACK',
  'HOOKER', 'PROP', 'PROP', 'LOCK', 'LOOSE FORWARD', 'SCRUM-HALF', 'FLY-HALF', 'OUTSIDE BACK',
];
const NAMES: { readonly [N in Nation]?: readonly string[] } = {
  RSA: [
    'LANGEVELD', 'NDIMANDE', 'ZIETSMAN', 'WESSELINK', 'RADEBE', 'SNYDERS', 'MASHIGWANE', 'BREYTENBOS', 'MABUZA', 'VAN TONDER', 'KHOZA', 'BRANDT', 'DLOMO', 'ADENDORFF', 'MOODLEY',
    'DONGWANA', 'TERBLANS', 'MOKWENA', 'HARTZENBURG', 'SITHEBE', 'VERWAAL', 'NAICKER', 'OOSTERBAAN',
  ],
  NZL: [
    'TE MOANA', 'MARSDEN', 'LEALAIFEA', 'PICKERING', 'RAUKAWA', 'HOLLOWELL', 'SIOSAIA', 'CARMODY', 'HARAWIRA', 'KINGSTON', 'TAMIHANA', 'FALEOLO', 'WHITCOMBE', 'PARAONE', 'SEFTON',
    'ASHBURTON', 'TE WHAREPA', 'BRACKNELL', 'LOLOGAMA', 'STANMORE', 'HINEWAI', 'OXENHAM', 'TAUFALE',
  ],
};
/** The shirts of those who usually run on, in the order of the places. */
export const usualLineup = (format: Format = 'sevens'): number[] => RATED[format].map(([shirt]) => shirt);
/** What somebody with that shirt plays, in words. */
export const positionOf = (shirt: number): string => { const p = POSITIONS[shirt - 1]; return p[0] + p.slice(1).toLowerCase(); };
/** Everybody of a country, those who usually run on first. */
export function rosterOf(nation: Nation, format: Format = 'sevens', sheets = SHEETS): SquadPlayer[] {
  const behind = Math.max(0, strength.best - country(nation).points), rate = (rating: number, by: number): number => clamp(Math.round(rating - behind * by), Math.min(rating, strength.least), 99);
  // Nobody with a made-up name sits among people with real ones.
  const names = sheets?.[nation] ?? NAMES[nation];
  return [...RATED[format], ...BENCH[format]].map(([shirt, build, pace, tackle, punt, goal]) => ({ shirt, name: names?.[shirt - 1] ?? POSITIONS[shirt - 1], build, pace: rate(pace, strength.pace), tackle: rate(tackle, strength.tackle), punt: rate(punt, strength.kicks), goal: rate(goal, strength.kicks) }));
}
/** Whether that is a shirt for every place, and each of them there once. */
export function isLineup(format: Format, lineup: unknown): lineup is readonly number[] {
  const places = RATED[format].length, all = [...RATED[format], ...BENCH[format]].map(([shirt]) => shirt);
  return Array.isArray(lineup) && lineup.length === places && new Set(lineup).size === places && lineup.every(shirt => all.includes(shirt as number));
}
/** Those who run on, in the order of the places. `lineup` says who, if it is one. */
export function squadOf(nation: Nation, format: Format = 'sevens', sheets = SHEETS, lineup?: readonly number[]): SquadPlayer[] {
  const roster = rosterOf(nation, format, sheets); return isLineup(format, lineup) ? lineup.map(shirt => roster.find(p => p.shirt === shirt)!) : roster.slice(0, RATED[format].length);
}
export const opponentOf = ({ nation, against }: Pick<MatchSetup, 'nation' | 'against'>): Nation => against ?? (nation === 'RSA' ? 'NZL' : 'RSA');
