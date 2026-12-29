import { describe, expect, test } from 'vitest';
import { apartOf, plateName } from '../../pipeline/names';
import { benchOf, startersOf, type Listed, type Seat } from '../../pipeline/sheets';

const list = (change: (l: Listed[]) => void = () => {}): Listed[] => { const l = Array.from({ length: 23 }, (_, i): Listed => [i + 1, `Player Number${String.fromCharCode(97 + i)}`, i >= 15]); change(l); return l.reverse(); };

test('the fifteen of a sheet come in the order of their shirts', () => { const names = startersOf(list())!; expect(names).toHaveLength(15); expect(names[0]).toBe('Player Numbera'); expect(names[14]).toBe('Player Numbero'); });
test('a starter with the number of a replacement takes the shirt that is missing', () => { const names = startersOf(list(l => { l[2][0] = 17; }))!; expect(names[2]).toBe('Player Numberc'); expect(new Set(names).size).toBe(15); });
test('fourteen starters are no team', () => expect(startersOf(list(l => { l.splice(4, 1); }))).toBeNull());
test('a wrong mark does not cost a team its sheet', () => expect(startersOf(list(l => { for (const p of l) p[2] = true; }))).toHaveLength(15));
test('of two with one number the starter counts', () => expect(startersOf(list(l => { l[20][0] = 9; }))![8]).toBe('Player Numberi'));

test.each([['Example Averyveryverylong Surname', 'SURNAME'], ['Example Quitelong de Surname', 'DE SURNAME'], ['Example Veryverylongfirst-Secondname', 'SECONDNAME'], ['Example Short-Double', 'SHORT-DOUBLE'], ['Example K. Surname', 'SURNAME']])('%s has room on a plate as %s', (full, plate) => expect(plateName(full)).toBe(plate));
test('two of one name in a list of full names are told apart', () => { const names = Array.from({ length: 15 }, (_, i) => `P Name${i}`); names[3] = 'Ann Same'; names[4] = 'Ben Same'; expect(apartOf(names).slice(3, 5)).toEqual(['A. SAME', 'B. SAME']); });

describe('the bench', () => {
  const PLAYS = ['Prop', 'Hooker', 'Prop', 'Lock', 'Lock', 'Flanker', 'Flanker', 'Number 8', 'Scrum Half', 'Fly Half', 'Wing', 'Centre', 'Centre', 'Wing', 'Full Back'];
  /** A match in which these people started, by their shirts, and these came off the bench. The others are nobody in particular. */
  const match = (tag: string, starters: Record<number, string> = {}, bench: Record<number, string> = {}): Seat[] => [...PLAYS.map((plays, i): Seat => ({ shirt: i + 1, name: starters[i + 1] ?? `${tag} Starter${i + 1}`, plays })), ...Object.entries(bench).map(([shirt, name]): Seat => ({ shirt: Number(shirt), name, plays: 'Replacement' }))].reverse();
  const NOW = { 16: 'A Hooker', 17: 'B Prop', 18: 'C Prop', 19: 'D Lock', 20: 'E Loose', 21: 'F Half', 22: 'G Ten', 23: 'H Wing' }, first = (m: Seat[]): string[] => PLAYS.map((_, i) => m.find(p => p.shirt === i + 1 && p.plays !== 'Replacement')!.name);
  const of = (...matches: Seat[][]) => benchOf(first(matches[0]), matches);

  test('those of the sheet come in the order of their shirts', () => expect(of(match('now', {}, NOW))).toEqual(Object.values(NOW)));
  test('with a bench of six forwards, everybody still gets the place that they play in, and earlier matches fill the gaps', () => {
    const now = match('now', {}, { ...NOW, 20: 'E Lock', 21: 'F Flanker', 22: 'G Half' }), was = match('was', { 5: 'E Lock', 7: 'F Flanker', 9: 'G Half', 10: 'I Ten' });
    expect(of(now, was)).toEqual(['A Hooker', 'B Prop', 'C Prop', 'E Lock', 'F Flanker', 'G Half', 'I Ten', 'H Wing']);
  });
  test('the newest match counts first, and a reserve before somebody who started', () => {
    const now = match('now', {}, { ...NOW, 22: 'G Half' }); const known = match('older', { 9: 'G Half', 10: 'Old Ten' }), was = match('was', { 10: 'New Ten' });
    expect(of(now, was, known)[6]).toBe('New Ten'); expect(of(now, known, was)[6]).toBe('Old Ten');
  });
  test('nobody sits on the bench who runs on, and nobody sits there twice', () => {
    const now = match('now', { 7: 'E Loose' }, { ...NOW, 20: 'E Loose', 23: 'B Prop' }), bench = of(now, match('was', { 15: 'J Back', 8: 'K Eight' })); expect(bench[4]).toBe('K Eight'); expect(bench[7]).toBe('J Back'); expect(new Set(bench).size).toBe(8);
  });
  test('a place for which nobody is known stays empty', () => expect(of(match('now', {}, { 16: 'A Hooker' }))).toEqual(['A Hooker', null, null, null, null, null, null, null]));
  test('two of one name on the pitch and on the bench are told apart, and gaps stay gaps', () => { const names = [...Array.from({ length: 15 }, (_, i) => `P Name${i}`), 'Ann Name3', null]; const plates = apartOf(names); expect(plates[3]).toBe('P. NAME3'); expect(plates[15]).toBe('A. NAME3'); expect(plates[16]).toBeNull(); });
});
