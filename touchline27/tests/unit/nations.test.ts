import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { contrast, COUNTRIES, country, isNation } from '../../src/config/nations';
import { apart, differ, kitsFor, KITS } from '../../src/render/kits';

const path = (to: string): string => fileURLToPath(new URL(`../../${to}`, import.meta.url));
const COLOURS = ['shirt', 'accent', 'collar', 'shorts', 'socks', 'number'] as const;

test('all 114 sides of the ranking are there, best first', () => {
  const list = readFileSync(path('../docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md'), 'utf8').split('## Appendix · Teams in ranking order')[1];
  expect(COUNTRIES.map(c => c.code)).toEqual([...list.matchAll(/ ([A-Z]{3})(?=[,.])/g)].map(m => m[1])); expect(COUNTRIES).toHaveLength(114);
  expect(new Set(COUNTRIES.map(c => c.name)).size).toBe(114); for (let i = 1; i < 114; i++) expect(COUNTRIES[i].points).toBeLessThanOrEqual(COUNTRIES[i - 1].points);
});
test('each has a flag of its own, faces that add up and colours that can be painted', () => {
  expect(new Set(COUNTRIES.map(c => c.flag)).size).toBe(114);
  for (const c of COUNTRIES) {
    expect(existsSync(path(`node_modules/flag-icons/flags/4x3/${c.flag}.svg`)), c.name).toBe(true); expect(c.faces.reduce((a, b) => a + b), c.name).toBe(100);
    for (const k of COLOURS) expect(c.kit[k], `${c.name}, ${k}`).toMatch(/^#[0-9A-F]{6}$/);
  }
});
test('a code is a country, and nothing else is', () => { expect(country('FIJ').name).toBe('Fiji'); expect(isNation('FIJ')).toBe(true); for (const no of ['fij', 'XXX', 'constructor', '', null, 7]) expect(isNation(no)).toBe(false); });

test('South Africa and New Zealand wear what they always did, whoever is at home', () => {
  const [rsa, nzl] = [{ shirt: '#076A32', accent: '#FFCF48', pattern: 'plain', collar: '#FFCF48', shorts: '#F2F2EE', socks: '#076A32', number: '#FFCF48' }, { shirt: '#111214', accent: '#F4F4F4', pattern: 'plain', collar: '#F4F4F4', shorts: '#111214', socks: '#111214', number: '#F4F4F4' }];
  expect(KITS.RSA).toEqual(rsa); expect(KITS.NZL).toEqual(nzl); expect(kitsFor('RSA', 'NZL')).toEqual([rsa, nzl]); expect(kitsFor('NZL', 'RSA')).toEqual([nzl, rsa]);
});
test('any two sides can be told apart, and all numbers can be read', () => {
  const alike: string[] = [];
  for (const us of COUNTRIES) for (const them of COUNTRIES) {
    if (us === them) continue; const [a, b] = kitsFor(us.code, them.code); expect(a).toBe(us.kit);
    if (apart(a.shirt, b.shirt) < 40 || !differ(a.shirt, b.shirt)) alike.push(`${us.code} ${a.shirt} v ${them.code} ${b.shirt}`);
    if (contrast(b.shirt, b.number) < 3) alike.push(`number of ${them.code} against ${us.code}`);
  }
  for (const c of COUNTRIES) if (contrast(c.kit.shirt, c.kit.number) < 3) alike.push(`number of ${c.code}`);
  expect(alike).toEqual([]);
});
test('nor are half of one shirt and half of the other the same: red with white stripes is white with red ones', () => {
  const alike: string[] = [];
  for (const us of COUNTRIES) for (const them of COUNTRIES) { if (us === them) continue; const [a, b] = kitsFor(us.code, them.code); if (a.pattern !== 'plain' && b.pattern !== 'plain' && !differ(a.shirt, b.accent) && !differ(a.accent, b.shirt)) alike.push(`${us.code} v ${them.code}`); }
  expect(alike).toEqual([]);
});
test('red and green of the same brightness are alike for one man in twelve', () => { expect(differ('#C61A27', '#0B7A43')).toBe(false); expect(differ('#C61A27', '#1F3F94')).toBe(true); });
test('a side changes only when it has to', () => {
  expect(kitsFor('FRA', 'WAL')[1]).toBe(country('WAL').kit); expect(kitsFor('WAL', 'TGA')[1]).not.toBe(country('TGA').kit); expect(kitsFor('RSA', 'IRE')[1].shirt).not.toBe(country('IRE').kit.shirt);
});
