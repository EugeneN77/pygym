import { expect, test } from 'vitest';
import { suits, weaker, type Fit } from '../../src/config/phones';

const words = ({ quality, fps }: Fit): string => `${quality} ${fps}`;

test.each([
  ['high 60', ['Adreno (TM) 740', 'Adreno (TM) 750', 'Adreno (TM) 825', 'Adreno (TM) 830', 'Adreno (TM) 840', 'Xclipse 940', 'Xclipse 950', 'Xclipse 960', 'Mali-G715-Immortalis MC11', 'Immortalis-G720 MC12']],
  ['balanced 60', ['Adreno (TM) 640', 'Adreno (TM) 650', 'Adreno (TM) 660', 'Adreno (TM) 690', 'Adreno (TM) 725', 'Adreno (TM) 730', 'Adreno (TM) 735', 'Xclipse 920', 'Mali-G76', 'Mali-G77 MP11', 'Mali-G78', 'Mali-G710', 'Mali-G720']],
  ['balanced 30', ['Adreno (TM) 642L', 'Adreno (TM) 644', 'Adreno (TM) 710', 'Adreno (TM) 720', 'Adreno (TM) 810', 'Xclipse 530', 'Xclipse 540', 'Mali-G68', 'Mali-G610 MC4', 'Mali-G615 MC2', 'Something New 3000', '']],
  ['performance 30', ['Adreno (TM) 506', 'Adreno (TM) 540', 'Adreno (TM) 610', 'Adreno (TM) 618', 'Adreno (TM) 619', 'Adreno (TM) 630', 'Mali-T830', 'Mali-G31', 'Mali-G51', 'Mali-G52 MC2', 'Mali-G57', 'Mali-G71', 'Mali-G72', 'PowerVR Rogue GE8320', 'PowerVR B-Series BXM-8-256']],
])('%s', (wanted, chips) => { for (const chip of chips) expect(`${chip}: ${words(suits(chip))}`).toBe(`${chip}: ${wanted}`); });
test('a chip counts as itself however the browser wraps its name', () => {
  expect(words(suits('ANGLE (Qualcomm, Adreno (TM) 750, OpenGL ES 3.2 V@0676.42)'))).toBe('high 60'); expect(words(suits('ANGLE (Samsung Xclipse 940) on Vulkan 1.3.264'))).toBe('high 60');
  expect(words(suits('ANGLE (ARM, Mali-G57, OpenGL ES 3.2 v1.r32p1)'))).toBe('performance 30'); expect(words(suits('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'))).toBe('balanced 30');
});
test('a phone with 3 GB of memory stays on Low, whatever it draws with. The browser calls that 2, and 4 for 4 and for 6 GB', () => {
  expect(words(suits('Mali-G68', 2))).toBe('performance 30'); expect(words(suits('Adreno (TM) 750', 1))).toBe('performance 30'); expect(words(suits('Adreno (TM) 650', 4))).toBe('balanced 60'); expect(words(suits('Adreno (TM) 750', undefined))).toBe('high 60');
});

const AUTO = { quality: 'auto', fps: 'auto' } as const;
test('a phone that is slower than it should be goes down step by step, first in pictures and then in looks', () => {
  const seen: string[] = []; for (let fit: Fit | null = suits('Adreno (TM) 750'); fit; fit = weaker(fit, AUTO, fit)) seen.push(words(fit));
  expect(seen).toEqual(['high 60', 'high 30', 'balanced 30', 'performance 30']);
});
test('only what was left to Auto changes', () => {
  const fit = suits('Adreno (TM) 750'); expect(weaker(fit, { quality: 'high', fps: 60 }, fit)).toBeNull(); expect(weaker(fit, { quality: 'high', fps: 'auto' }, fit)).toEqual({ quality: 'high', fps: 30 }); expect(weaker(fit, { quality: 'high', fps: 'auto' }, { quality: 'high', fps: 30 })).toBeNull();
  expect(weaker(fit, { quality: 'auto', fps: 60 }, fit)).toEqual({ quality: 'balanced', fps: 60 });
});
test('a lower level that waits to be built is not lowered once more', () => expect(weaker({ quality: 'balanced', fps: 30 }, AUTO, { quality: 'high', fps: 30 })).toBeNull());
