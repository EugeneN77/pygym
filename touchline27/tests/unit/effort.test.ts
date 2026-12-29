import { expect, test } from 'vitest';
import { suits } from '../../src/config/phones';
import { effortOf } from '../../src/render/effort';

const S24 = suits('Adreno (TM) 750'), A53 = suits('Mali-G68'), warm = (warmth: 0 | 1 | 2 | 3, saver = false) => ({ warmth, saver }), STEPS = [0, 1, 2, 3] as const;
const table = (asked: 'auto' | 30 | 60, saver = false): string[] => STEPS.map(w => { const { fps, most } = effortOf(asked, S24, 'high', warm(w, saver)); return `${fps} at ${most}`; });

test('Auto on a phone that suits it: less sharp when warm, half the pictures when hot, both at their least when very hot', () => expect(table('auto')).toEqual(['60 at 1', '60 at 0.8', '30 at 0.8', '30 at 0.6']));
test('whoever asks for 60 keeps them until the phone is very hot', () => expect(table(60)).toEqual(['60 at 1', '60 at 0.8', '60 at 0.8', '30 at 0.6']));
test('whoever asks for 30 has them', () => expect(table(30)).toEqual(['30 at 1', '30 at 0.8', '30 at 0.8', '30 at 0.6']));
test('Auto gives what the phone can carry, and 30 on Low', () => { expect(effortOf('auto', A53, 'high', warm(0)).fps).toBe(30); expect(effortOf('auto', S24, 'performance', warm(0)).fps).toBe(30); expect(effortOf('auto', S24, 'balanced', warm(0)).fps).toBe(60); expect(effortOf(60, A53, 'performance', warm(0)).fps).toBe(60); });
test('the battery saver of Android means 30, unless 60 was asked for', () => { expect(table('auto', true)[0]).toBe('30 at 1'); expect(table(60, true)[0]).toBe('60 at 1'); });
test('graphics above what suits the phone mean 30 on Auto, and those at or below it do not', () => {
  const S21 = suits('Mali-G78'); expect(effortOf('auto', S21, 'high', warm(0)).fps).toBe(30); expect(effortOf('auto', S21, 'balanced', warm(0)).fps).toBe(60); expect(effortOf(60, S21, 'high', warm(0)).fps).toBe(60); expect(effortOf('auto', S24, 'high', warm(0)).fps).toBe(60);
});
