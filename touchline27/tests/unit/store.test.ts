import { beforeEach, expect, test } from 'vitest';
import { suits } from '../../src/config/phones';
import { CHOICES, DEFAULTS, forgetFit, isValid, levelOf, loadFit, loadSettings, saveFit, saveSettings, setupFrom } from '../../src/save/store';
import { empty, store, withFullStorage, withoutStorage } from './helpers/store';

beforeEach(empty);

test('first start: South Africa, 2 minutes, Medium, you kick off, floodlit, sound and vibration on', () => expect(loadSettings()).toEqual({ format: 'sevens', nation: 'RSA', against: 'NZL', minutes: 2, minutesXV: 10, difficulty: 'medium', userKicks: true, weather: 'floodlit', quality: 'auto', fps: 'auto', view: 'tv', sound: true, vibration: true }));
test('Low, Medium and High count as chosen, and Auto gives what suits the phone', () => {
  const fit = suits('Mali-G57'); expect(levelOf({ quality: 'auto' }, fit)).toBe('performance'); for (const quality of ['performance', 'balanced', 'high'] as const) expect(levelOf({ quality }, fit)).toBe(quality);
});
test('graphics from before 0.7.0: Performance was somebody\'s choice and stays, the other two were often only the start and become Auto, once', () => {
  for (const [old, now] of [['performance', 'performance'], ['balanced', 'auto'], ['high', 'auto']]) for (const since of [undefined, 1]) { store(JSON.stringify({ nation: 'NZL', against: 'RSA', quality: old, since })); expect(loadSettings()).toMatchObject({ nation: 'NZL', quality: now, fps: 'auto' }); }
  saveSettings({ ...DEFAULTS, quality: 'high', fps: 60 }); expect(loadSettings()).toMatchObject({ quality: 'high', fps: 60 });
});
test('a phone that turned out weaker is remembered, until the choice is made anew', () => {
  expect(loadFit('Adreno (TM) 730')).toEqual({ quality: 'balanced', fps: 60 }); saveFit('Adreno (TM) 730', { quality: 'balanced', fps: 30 }); expect(loadFit('Adreno (TM) 730')).toEqual({ quality: 'balanced', fps: 30 });
  expect(loadFit('Adreno (TM) 750')).toEqual({ quality: 'high', fps: 60 }); expect(loadFit('Adreno (TM) 730', 2)).toEqual({ quality: 'performance', fps: 30 });
  forgetFit(); expect(loadFit('Adreno (TM) 730')).toEqual({ quality: 'balanced', fps: 60 });
});
test('a remembered phone is never trusted to be better than its chip, nor are damaged words', () => {
  saveFit('Mali-G57', { quality: 'high', fps: 60 }); expect(loadFit('Mali-G57')).toEqual({ quality: 'performance', fps: 30 });
  for (const raw of ['', '{', 'null', '7', '{"gpu":"Mali-G68"}', '{"gpu":"Mali-G68","quality":"constructor","fps":30}', '{"gpu":"Mali-G68","quality":"performance","fps":"30"}']) { localStorage.setItem('tl27.fit', raw); expect(loadFit('Mali-G68')).toEqual({ quality: 'balanced', fps: 30 }); }
  expect(withoutStorage(() => { saveFit('Mali-G68', { quality: 'performance', fps: 30 }); forgetFit(); return loadFit('Mali-G68'); })).toEqual({ quality: 'balanced', fps: 30 });
});
test.each(['', '{', 'null', '[]', '{"minutes":7}', '{"minutes":"2","difficulty":"god"}', '{"format":15,"minutesXV":"80"}', '{"format":null}'])('stored %j is repaired, not trusted', raw => { store(raw); expect(isValid(loadSettings())).toBe(true); });
test('a good value survives a bad neighbour', () => { store('{"nation":"NZL","minutes":7}'); expect(loadSettings()).toMatchObject({ nation: 'NZL', minutes: 2 }); });
test('what version 0.2.1 kept loads as Sevens, with its 14 minutes', () => {
  store('{"nation":"NZL","minutes":14,"difficulty":"hard","userKicks":false,"weather":"rain","quality":"high","sound":false,"vibration":true}');
  expect(loadSettings()).toEqual({ format: 'sevens', nation: 'NZL', against: 'RSA', minutes: 14, minutesXV: 10, difficulty: 'hard', userKicks: false, weather: 'rain', quality: 'auto', fps: 'auto', view: 'tv', sound: false, vibration: true });
});
test('each format has a length of its own, and lengths that it does not offer are not taken', () => {
  store('{"format":"fifteens","minutes":80,"minutesXV":40}'); expect(loadSettings()).toMatchObject({ format: 'fifteens', minutes: 2, minutesXV: 40 }); expect(setupFrom(loadSettings(), 9)).toEqual({ seed: 9, format: 'fifteens', minutes: 40, nation: 'RSA', against: 'NZL', difficulty: 'medium', userKicks: true, autoplay: false });
  store('{"format":"tens","minutes":14,"minutesXV":14}'); expect(loadSettings()).toMatchObject({ format: 'sevens', minutes: 14, minutesXV: 10 }); expect(setupFrom(loadSettings(), 9)).toMatchObject({ format: 'sevens', minutes: 14 });
  expect(CHOICES.minutes).toEqual([1, 2, 3, 5, 14]); expect(CHOICES.minutesXV).toEqual([1, 2, 3, 5, 10, 20, 40, 80]);
});
test('storage that refuses to write does not stop the game', () => expect(withFullStorage(() => saveSettings(DEFAULTS))).toBe(false));
test('nor does storage that cannot even be read', () => expect(withoutStorage(() => [loadSettings(), saveSettings(DEFAULTS)])).toEqual([DEFAULTS, false]));
test('every choice comes back as it was saved, whatever the phone', () => {
  for (const [key, values] of Object.entries(CHOICES)) for (const value of values) { const now = { ...DEFAULTS, [key]: value }; if (now.nation === now.against) continue; expect(saveSettings(now)).toBe(true); expect(loadSettings()).toEqual(now); }
});
test('words that every object knows are not choices', () => { store('{"difficulty":"constructor","weather":"toString"}'); expect(loadSettings()).toEqual(DEFAULTS); });
test('80 minutes were the usual length of Fifteens until version 0.3.0: whoever has them from there starts with 10, and whoever chooses them now keeps them', () => {
  store('{"format":"fifteens","minutes":2,"minutesXV":80}'); expect(loadSettings().minutesXV).toBe(10); store('{"format":"fifteens","minutes":2,"minutesXV":40}'); expect(loadSettings().minutesXV).toBe(40);
  saveSettings({ ...DEFAULTS, minutesXV: 80 }); expect(loadSettings().minutesXV).toBe(80);
});
test('any two countries can meet, but not one with itself', () => {
  store('{"nation":"POR","against":"KEN"}'); expect(loadSettings()).toMatchObject({ nation: 'POR', against: 'KEN' }); expect(setupFrom(loadSettings(), 9)).toMatchObject({ nation: 'POR', against: 'KEN' }); expect(CHOICES.nation).toHaveLength(114);
  for (const [nation, against] of [['POR', 'NZL'], ['NZL', 'RSA'], ['RSA', 'NZL']]) { store(JSON.stringify({ nation, against: nation })); expect(loadSettings()).toMatchObject({ nation, against }); expect(isValid(loadSettings())).toBe(true); }
  expect(isValid({ ...DEFAULTS, against: 'RSA' })).toBe(false); store('{"nation":"XXX","against":"YYY"}'); expect(loadSettings()).toMatchObject({ nation: 'RSA', against: 'NZL' });
});
