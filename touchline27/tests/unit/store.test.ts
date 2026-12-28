import { beforeEach, expect, test } from 'vitest';
import { CHOICES, DEFAULTS, isValid, loadSettings, saveSettings } from '../../src/save/store';
import { empty, store, withFullStorage, withoutStorage } from './helpers/store';

beforeEach(empty);

test('first start: South Africa, 2 minutes, Medium, you kick off, floodlit, sound and vibration on', () => expect(loadSettings('Mali-G57')).toEqual({ nation: 'RSA', minutes: 2, difficulty: 'medium', userKicks: true, weather: 'floodlit', quality: 'balanced', sound: true, vibration: true }));
test.each([['Adreno (TM) 750', 'high'], ['Adreno (TM) 830', 'high'], ['Adreno (TM) 619', 'balanced'], ['', 'balanced']])('%s starts on %s', (gpu, quality) => expect(loadSettings(gpu).quality).toBe(quality));
test.each(['', '{', 'null', '[]', '{"minutes":7}', '{"minutes":"2","difficulty":"god"}'])('stored %j is repaired, not trusted', raw => { store(raw); expect(isValid(loadSettings(''))).toBe(true); });
test('a good value survives a bad neighbour', () => { store('{"nation":"NZL","minutes":7}'); expect(loadSettings('')).toMatchObject({ nation: 'NZL', minutes: 2 }); });
test('storage that refuses to write does not stop the game', () => expect(withFullStorage(() => saveSettings(DEFAULTS))).toBe(false));
test('nor does storage that cannot even be read', () => expect(withoutStorage(() => [loadSettings(''), saveSettings(DEFAULTS)])).toEqual([DEFAULTS, false]));
test('every choice comes back as it was saved, whatever the phone', () => {
  for (const [key, values] of Object.entries(CHOICES)) for (const value of values) { const now = { ...DEFAULTS, [key]: value }; expect(saveSettings(now)).toBe(true); expect(loadSettings('Adreno (TM) 750')).toEqual(now); }
});
test('words that every object knows are not choices', () => { store('{"difficulty":"constructor","weather":"toString"}'); expect(loadSettings('')).toEqual(DEFAULTS); });
