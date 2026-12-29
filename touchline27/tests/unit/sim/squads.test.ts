import { expect, test } from 'vitest';
import { COUNTRIES } from '../../../src/config/nations';
import { squadOf } from '../../../src/sim/squads';

const RATINGS = ['pace', 'tackle', 'punt', 'goal'] as const;
test('ratings stay between 30 and 99 and never rise down the ranking', () => {
  for (const format of ['sevens', 'fifteens'] as const) for (let i = 0; i < COUNTRIES.length; i++) {
    const squad = squadOf(COUNTRIES[i].code, format, null), above = squadOf(COUNTRIES[Math.max(0, i - 1)].code, format, null);
    squad.forEach((p, n) => { for (const r of RATINGS) { expect(p[r], `${COUNTRIES[i].name} ${p.shirt} ${r}`).toBeGreaterThanOrEqual(30); expect(p[r]).toBeLessThanOrEqual(99); expect(p[r], `${COUNTRIES[i].name} ${p.shirt} ${r}`).toBeLessThanOrEqual(above[n][r]); } });
  }
});
test('the best four are as good as South Africa always was, and the last are far behind', () => {
  const ten = (code: Parameters<typeof squadOf>[0]) => squadOf(code, 'fifteens', null)[9]; expect(ten('RSA')).toMatchObject({ pace: 82, tackle: 64, punt: 88, goal: 90 });
  for (const code of ['FRA', 'IRE', 'NZL'] as const) expect({ ...ten(code), name: '' }).toEqual({ ...ten('RSA'), name: '' }); expect(ten('ASA').goal).toBeLessThan(70); expect(ten('ASA').pace).toBeLessThan(ten('JPN').pace);
});
