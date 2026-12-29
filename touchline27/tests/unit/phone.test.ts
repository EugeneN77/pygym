import { afterEach, expect, test, vi } from 'vitest';
import { keepAwake, readHeat } from '../../src/phone';

const phone = (heat: () => unknown, awake: (on: boolean) => void = () => {}): void => { vi.stubGlobal('window', { tl27Phone: { heat, awake } }); };
afterEach(() => vi.unstubAllGlobals());

test('a browser tells nothing, and nothing breaks', () => { vi.stubGlobal('window', {}); expect(readHeat()).toBeNull(); keepAwake(true); });
test('an app tells how warm the phone is', () => { phone(() => '{"status":1,"headroom":0.72,"battery":38.5,"saver":true}'); expect(readHeat()).toEqual({ status: 1, headroom: 0.72, battery: 38.5, saver: true }); });
test('what the phone does not know stays unknown', () => { phone(() => '{"status":null,"headroom":null,"battery":31,"saver":false}'); expect(readHeat()).toEqual({ status: NaN, headroom: NaN, battery: 31, saver: false }); });
test('nonsense counts as unknown or as nothing, and an app that fails does not stop the game', () => {
  phone(() => '{"status":"3","headroom":[2],"battery":{},"saver":1}'); expect(readHeat()).toEqual({ status: NaN, headroom: NaN, battery: NaN, saver: false });
  for (const answer of ['', '{', 'null', '[]', undefined, 7]) { phone(() => answer); expect(readHeat() ?? 'nothing').toEqual(answer === '[]' || answer === 7 ? { status: NaN, headroom: NaN, battery: NaN, saver: false } : 'nothing'); }
  phone(() => { throw new Error('gone'); }, () => { throw new Error('gone'); }); expect(readHeat()).toBeNull(); keepAwake(true);
});
test('the app is told when the screen has to stay on', () => { const told: boolean[] = []; phone(() => '{}', on => told.push(on)); keepAwake(true); keepAwake(false); expect(told).toEqual([true, false]); });
