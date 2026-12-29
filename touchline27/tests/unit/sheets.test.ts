import { expect, test } from 'vitest';
import { apartOf, plateName } from '../../pipeline/names';
import { startersOf, type Listed } from '../../pipeline/sheets';

const list = (change: (l: Listed[]) => void = () => {}): Listed[] => { const l = Array.from({ length: 23 }, (_, i): Listed => [i + 1, `Player Number${String.fromCharCode(97 + i)}`, i >= 15]); change(l); return l.reverse(); };

test('the fifteen of a sheet come in the order of their shirts', () => { const names = startersOf(list())!; expect(names).toHaveLength(15); expect(names[0]).toBe('Player Numbera'); expect(names[14]).toBe('Player Numbero'); });
test('a starter with the number of a replacement takes the shirt that is missing', () => { const names = startersOf(list(l => { l[2][0] = 17; }))!; expect(names[2]).toBe('Player Numberc'); expect(new Set(names).size).toBe(15); });
test('fourteen starters are no team', () => expect(startersOf(list(l => { l.splice(4, 1); }))).toBeNull());
test('a wrong mark does not cost a team its sheet', () => expect(startersOf(list(l => { for (const p of l) p[2] = true; }))).toHaveLength(15));
test('of two with one number the starter counts', () => expect(startersOf(list(l => { l[20][0] = 9; }))![8]).toBe('Player Numberi'));

test.each([['Example Averyveryverylong Surname', 'SURNAME'], ['Example Quitelong de Surname', 'DE SURNAME'], ['Example Veryverylongfirst-Secondname', 'SECONDNAME'], ['Example Short-Double', 'SHORT-DOUBLE'], ['Example K. Surname', 'SURNAME']])('%s has room on a plate as %s', (full, plate) => expect(plateName(full)).toBe(plate));
test('two of one name in a list of full names are told apart', () => { const names = Array.from({ length: 15 }, (_, i) => `P Name${i}`); names[3] = 'Ann Same'; names[4] = 'Ben Same'; expect(apartOf(names).slice(3, 5)).toEqual(['A. SAME', 'B. SAME']); });
