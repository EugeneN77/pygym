import { expect, test } from 'vitest';
import { plateName, readSheets } from '../../pipeline/names';
import { squadOf } from '../../src/sim/squads';

const SHEET = `## Appendix C · starting XVs

### Example Land (EXA)

2026-01-01 · v Elsewhere · [record](https://example.com/a)

| Shirt | Starter | Position |
| --- | --- | --- |
${[1, 2, 3, 4, 5, 6].map(n => `| ${n} | Player Number${'abcdef'[n - 1]} | Prop |`).join('\n')}
| 8 | Ben Eighth | Flanker |
| — | Paul de Unknown | Number 8 |
${[9, 10, 11, 12, 13, 14].map(n => `| ${n} | Player Back${'abcdef'[n - 9]} | Wing |`).join('\n')}
| 15 | Ina Double-Barrel | Full Back |

[Back](#b)

### Short Side (SHO)

| Shirt | Starter | Position |
| --- | --- | --- |
| 1 | Only One | Prop |
`;

test.each([['Adam Smith', 'SMITH'], ['Paul de Unknown', 'DE UNKNOWN'], ['Jan van der Test', 'VAN DER TEST'], ['Ina Double-Barrel', 'DOUBLE-BARREL'], ['Jan-Piet Klaassen', 'KLAASSEN'], ['Rua Te’sting', "TE'STING"], ['Iain McExample', 'McEXAMPLE'], ['Zoë Müller', 'MÜLLER'], ['Mononym', 'MONONYM']])('%s is %s on the plate', (full, plate) => expect(plateName(full)).toBe(plate));
test('a sheet gives fifteen names in the order of their shirts', () => { const { EXA } = readSheets(SHEET); expect(EXA).toHaveLength(15); expect(EXA[0]).toBe('NUMBERA'); expect(EXA[8]).toBe('BACKA'); expect(EXA[14]).toBe('DOUBLE-BARREL'); });
test('somebody without a number gets the shirt that is missing', () => { const { EXA } = readSheets(SHEET); expect(EXA[7]).toBe('EIGHTH'); expect(EXA[6]).toBe('DE UNKNOWN'); });
test('a sheet that is not whole is left out', () => expect(Object.keys(readSheets(SHEET))).toEqual(['EXA']));
test('two of one name get their first letter, and nobody else does', () => {
  const { EXA } = readSheets(SHEET.replace('Player Backd |', 'Jo van Same |').replace('Player Backe |', 'Ann van Same |')); expect(EXA.slice(11, 13)).toEqual(['J. VAN SAME', 'A. VAN SAME']); expect(EXA[10]).toBe('BACKC');
});
test('the shirt is on the plate already, so two of one name and one first letter get no other mark', () => { const { EXA } = readSheets(SHEET.replace('Player Backd |', 'Jo Same |').replace('Player Backe |', 'Jan Same |')); expect(EXA.slice(11, 13)).toEqual(['J. SAME', 'J. SAME']); });
test('fifteen made-up names a side, all different', () => { for (const nation of ['RSA', 'NZL'] as const) expect(new Set(squadOf(nation, 'fifteens', null).map(p => p.name)).size).toBe(15); });
test('the names of a sheet go to the players with those shirts', () => {
  const names = readSheets(SHEET).EXA, squad = squadOf('RSA', 'sevens', { RSA: names });
  expect(squad.map(p => p.name)).toEqual(squad.map(p => names[p.shirt - 1])); expect(squad.map(p => p.shirt)).toEqual([9, 10, 11, 12, 13, 14, 15]);
});
test('without a sheet the names are made up', () => { expect(squadOf('NZL', 'sevens', { RSA: [] })[0].name).toBe('HARAWIRA'); expect(squadOf('NZL', 'sevens', null)[0].name).toBe('HARAWIRA'); });
test('the reserves come after the fifteen', () => { const { EXA } = readSheets(SHEET, { EXA: ['Rob Reserve', null, 'Zed Eighth'] }); expect(EXA).toHaveLength(18); expect(EXA.slice(15)).toEqual(['RESERVE', null, 'Z. EIGHTH']); expect(EXA[7]).toBe('B. EIGHTH'); });
