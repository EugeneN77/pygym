/** Two squads with made-up names. */
import type { Nation, SquadPlayer } from './types';

// The three with the builds of forwards (0 to 2) pack down in scrums and jump in lineouts.
const RATED: [shirt: number, build: number, pace: number, tackle: number, punt: number, goal: number][] = [
  [9, 4, 84, 66, 74, 62], [10, 4, 82, 64, 88, 90], [11, 5, 96, 62, 60, 46], [12, 1, 84, 82, 66, 52], [13, 2, 88, 78, 62, 50], [14, 1, 95, 64, 60, 46], [15, 5, 90, 68, 84, 66],
];
const NAMES: Record<Nation, string[]> = {
  RSA: ['MABUZA', 'VAN TONDER', 'KHOZA', 'BRANDT', 'DLOMO', 'ADENDORFF', 'MOODLEY'],
  NZL: ['HARAWIRA', 'KINGSTON', 'TAMIHANA', 'FALEOLO', 'WHITCOMBE', 'PARAONE', 'SEFTON'],
};
export const squadOf = (nation: Nation): SquadPlayer[] =>
  RATED.map(([shirt, build, pace, tackle, punt, goal], i) => ({ shirt, name: NAMES[nation][i], build, pace, tackle, punt, goal }));
