/** The tournaments. They follow the big ones of rugby, under names of their own. */
import type { Format } from './laws';
import type { Nation } from './nations';

export type CupId = 'atlas' | 'crownvale' | 'crosswind' | 'meridian' | 'equator' | 'coral' | 'amber' | 'savanna' | 'monsoon' | 'condor' | 'laurel' | 'harbour';
export interface CupPlan {
  readonly id: CupId; readonly name: string;
  /** How it goes, in a few words. */
  readonly about: string;
  readonly formats: readonly Format[]; readonly groups: readonly (readonly Nation[])[];
  /** What the groups are called, if they are not pools. */
  readonly names?: readonly string[];
  /** Who meets whom at first: everybody in their own group once or twice, everybody in the other group, or nobody. */
  readonly play: 'group' | 'twice' | 'across' | 'none';
  /** What decides it: one table, finals between those in the same place of the two tables, or a knockout. */
  readonly then: 'table' | 'places' | 'knockout';
  /** How many of every group go through to the knockout, and how many of the best next ones. */
  readonly through?: { readonly each: number; readonly best: number };
  /** A tour plays the whole thing once in each of these places. */
  readonly legs?: readonly string[];
  readonly tryBonus: 'four' | 'threeMore';
  /** Points for whoever wins all matches of the table. */
  readonly slam: number;
}
const BOTH: readonly Format[] = ['fifteens', 'sevens'], SEVENS: readonly Format[] = ['sevens'];
const NORTH = ['FRA', 'IRE', 'SCO', 'WAL', 'ENG', 'ITA'] as const, plan = (p: Omit<CupPlan, 'formats' | 'tryBonus' | 'slam'> & Partial<CupPlan>): CupPlan => Object.freeze({ formats: BOTH, tryBonus: 'four', slam: 0, ...p });

export const CUPS: Readonly<Record<CupId, CupPlan>> = Object.freeze({
  atlas: plan({
    id: 'atlas', name: 'Atlas Grand Trophy', about: '24 teams in six pools, then a knockout of 16', play: 'group', then: 'knockout', through: { each: 2, best: 4 },
    groups: [['FRA', 'GEO', 'JPN', 'HKG'], ['IRE', 'ITA', 'SAM', 'ROU'], ['NZL', 'FIJ', 'POR', 'BEL'], ['RSA', 'WAL', 'USA', 'CAN'], ['ENG', 'AUS', 'CHI', 'URU'], ['SCO', 'ARG', 'TGA', 'ESP']],
  }),
  crownvale: plan({ id: 'crownvale', name: 'Crownvale Shield', about: 'Six teams, all against all. Win every match for 3 extra points', groups: [NORTH], play: 'group', then: 'table', slam: 3 }),
  crosswind: plan({ id: 'crosswind', name: 'Crosswind Series', about: 'Four southern teams, home and away', groups: [['RSA', 'NZL', 'ARG', 'AUS']], play: 'twice', then: 'table', tryBonus: 'threeMore' }),
  meridian: plan({ id: 'meridian', name: 'Meridian Twelve', about: 'North against south, then a final for every place', groups: [NORTH, ['RSA', 'NZL', 'ARG', 'AUS', 'FIJ', 'JPN']], names: ['North', 'South'], play: 'across', then: 'places' }),
  equator: plan({ id: 'equator', name: 'Equator Twelve', about: 'Two groups of six play each other, for one table', groups: [['CAN', 'CHI', 'SAM', 'TGA', 'URU', 'USA'], ['GEO', 'HKG', 'POR', 'ROU', 'ESP', 'ZIM']], play: 'across', then: 'table' }),
  coral: plan({ id: 'coral', name: 'Coral Seas Cup', about: 'Six teams of the Pacific in two pools, then semi-finals', groups: [['FIJ', 'SAM', 'TGA'], ['JPN', 'USA', 'CAN']], play: 'group', then: 'knockout', through: { each: 2, best: 0 } }),
  amber: plan({ id: 'amber', name: 'Amber Road Cup', about: 'Eight teams of Europe in two pools, then semi-finals', groups: [['GEO', 'ESP', 'NED', 'SUI'], ['POR', 'ROU', 'BEL', 'GER']], play: 'group', then: 'knockout', through: { each: 2, best: 0 } }),
  savanna: plan({ id: 'savanna', name: 'Savanna Crown', about: 'Eight teams of Africa, and whoever loses is out', groups: [['ZIM', 'NAM', 'KEN', 'MAR', 'ALG', 'SEN', 'UGA', 'CIV']], play: 'none', then: 'knockout', through: { each: 8, best: 0 } }),
  monsoon: plan({ id: 'monsoon', name: 'Monsoon Cup', about: 'Four teams of Asia, all against all', groups: [['HKG', 'KOR', 'UAE', 'SRI']], play: 'group', then: 'table' }),
  condor: plan({ id: 'condor', name: 'Condor Cup', about: 'Four teams of South America, all against all', groups: [['URU', 'CHI', 'PAR', 'BRA']], play: 'group', then: 'table' }),
  laurel: plan({ id: 'laurel', name: 'Golden Laurel', about: 'Twelve teams in three pools, then quarter-finals', formats: SEVENS, groups: [['FRA', 'IRE', 'USA', 'URU'], ['RSA', 'ARG', 'KEN', 'SAM'], ['FIJ', 'NZL', 'AUS', 'JPN']], play: 'group', then: 'knockout', through: { each: 2, best: 2 } }),
  harbour: plan({
    id: 'harbour', name: 'Harbour Sevens Tour', about: 'Eight teams, six cities, and points for every place', formats: SEVENS, groups: [['NZL', 'ARG', 'FIJ', 'KEN'], ['FRA', 'RSA', 'AUS', 'ESP']], play: 'group', then: 'knockout', through: { each: 2, best: 0 },
    legs: ['Sandgate', 'Table Cape', 'Kauri Bay', 'Palm Quay', 'Jade Harbour', 'Old Dock'],
  }),
});

/** Points for first to eighth place in one city of a tour. */
export const TOUR_POINTS = [20, 18, 16, 14, 12, 10, 8, 6] as const;
export const tablePoints = { win: 4, draw: 2, close: 1, within: 7, bonus: 1, tries: 4, more: 3 } as const;
/** What the computer makes of a match that nobody plays: points of both sides together for every minute, which short matches have more of, and the most there are, how much of that comes from tries with their conversions, and what being a point of the ranking better does. */
export const guesses = {
  sevens: { aMinute: 8.5, most: 46, tries: 1, better: 0.045, widest: 38 }, fifteens: { aMinute: 2.5, most: 50, tries: 0.76, better: 0.034, widest: 38 }, converted: { sevens: 0.62, fifteens: 0.76 },
} as const;
