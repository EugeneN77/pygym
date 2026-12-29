import { describe, expect, test } from 'vitest';
import { BUILDS } from '../../pipeline/makehuman';
import { ASIAN, COUNTRIES, STEPPE, TROPIC } from '../../src/config/nations';
import { TONES } from '../../src/config/tones';
import { createWardrobe, looksOf } from '../../src/game/looks';
import type { PlayerLook } from '../../src/render/players';
import { rosterOf, squadOf, usualLineup } from '../../src/sim/squads';
import { CAP, collar, eyesInSockets, HAIR, hairDraws, HEADS, looksOfMatch, lowest, minHeadDifference, overFace, scalpCovered, signature, triangles } from './helpers/variety';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

test('eight heads that differ, and all still human', () => {
  expect(HEADS.length).toBe(8);
  expect(minHeadDifference()).toBeGreaterThan(0.004); // average metres between surfaces
  for (const h of HEADS) expect(eyesInSockets(h), `head ${h}`).toBe(true);
});
test('ten hairstyles that cover the scalp and stay out of the face', () => {
  expect(HAIR.length).toBe(10);
  const SHAVED = [5, 6]; // an undercut and a mohawk, over a scalp that is painted with stubble
  for (const s of HAIR) { if (!SHAVED.includes(s)) expect(scalpCovered(s), `style ${s}`).toBeGreaterThan(0.95); expect(overFace(s), `style ${s}`).toBe(0); }
  expect(scalpCovered(5, (_, y) => y > 1.86)).toBeGreaterThan(0.95); expect(scalpCovered(5)).toBeLessThan(0.9);
  expect(scalpCovered(6, x => Math.abs(x) < 0.02)).toBeGreaterThan(0.95); expect(scalpCovered(6)).toBeLessThan(0.7);
});
test('a scrum cap covers the head and leaves the face free', () => { expect(scalpCovered(CAP)).toBeGreaterThan(0.95); expect(overFace(CAP)).toBe(0); });
test('no hair hangs over the number', () => { for (const s of HAIR) for (let b = 0; b < BUILDS.length; b++) expect(lowest(s, b), `style ${s} on ${BUILDS[b].id}`).toBeGreaterThan(collar(b) - 0.09); });
test('no two players in a match look alike', () => { for (const seed of SEEDS) { expect(new Set(looksOfMatch(seed).map(signature)).size).toBe(14); expect(new Set(looksOfMatch(seed, 'fifteens').map(signature)).size).toBe(30); } });
test('a full side wears the shirts 1 to 15, on bodies that suit them', () => { const all = looksOfMatch(3, 'fifteens'); for (const team of [0, 1]) expect(all.filter(p => p.team === team).map(p => p.number)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1)); expect(all[0].build).toBe(0); expect(all[3].build).toBe(2); });
test('the budget holds with every style on the pitch', () => {
  expect(triangles('near')).toBeLessThanOrEqual(12_000); expect(triangles('middle')).toBeLessThanOrEqual(4500); expect(triangles('far')).toBeLessThanOrEqual(1200);
  expect(hairDraws(14)).toBeLessThanOrEqual(28); expect(hairDraws(30)).toBeLessThanOrEqual(28);
});
test('a player looks the same whichever side the user picks', () => {
  const [a, b] = [looksOf({ seed: 7, nation: 'NZL' }), looksOf({ seed: 7, nation: 'RSA' })]; expect(a).toEqual(looksOf({ seed: 7, nation: 'NZL' }));
  // Whichever side the user picks, everybody keeps their face.
  expect(a.map(l => ({ ...l, team: 1 - l.team }))).toEqual([...b.slice(7), ...b.slice(0, 7)]);
});
test('and the same in every match, as Sevens or Fifteens and whoever they meet', () => {
  const byShirt = (looks: PlayerLook[]) => new Map(looks.filter(l => l.team === 0).map(l => [l.number, l])), home = byShirt(looksOf({ seed: 1, nation: 'RSA', against: 'NZL', format: 'fifteens' })); let same = 0, all = 0;
  for (const against of ['NZL', 'FRA', 'KEN', 'SAM', 'ZIM', 'WAL'] as const) for (const format of ['sevens', 'fifteens'] as const) for (const seed of [2, 3]) for (const [shirt, look] of byShirt(looksOf({ seed, nation: 'RSA', against, format }))) {
    const then = home.get(shirt)!; expect(look.skin, `shirt ${shirt} against ${against}`).toBe(then.skin); all++; if (signature(look) === signature(then)) same++;
  }
  // Only somebody who would be taken for one of the others changes their hair or beard.
  expect(same / all).toBeGreaterThan(0.95);
});
test('whoever is known has their own skin tone, and the bench too', () => {
  const [first, second, , , , , , , ninth] = rosterOf('RSA', 'fifteens').map(p => p.name), last = rosterOf('RSA', 'fifteens').at(-1)!, known = { RSA: { [first]: 0, [second]: 5, [ninth]: 2, [last.name]: 1 } } as const;
  for (const against of ['NZL', 'KEN', 'POL'] as const) { const w = createWardrobe({ seed: 4, nation: 'RSA', against, format: 'fifteens' }, known); expect([0, 1, 8].map(i => w.looks[i].skin)).toEqual([0, 5, 2]); w.change(14, last); expect(w.looks[14].skin).toBe(1); }
  expect(looksOf({ seed: 4, nation: 'POL', against: 'RSA', format: 'sevens' }, known).find(l => l.team === 1 && l.number === 9)!.skin).toBe(2);
});
test('a face goes with its skin, and tight curls and fair hair too', () => {
  const all = COUNTRIES.flatMap(({ code }) => looksOf({ seed: 1, nation: code, against: code === 'WAL' ? 'JPN' : 'WAL', format: 'fifteens' }).slice(0, 15)), share = (is: (p: PlayerLook) => boolean) => all.filter(is).length / all.length;
  expect(share(p => p.hair < 4)).toBeGreaterThan(0.45); expect(share(p => p.cap)).toBeGreaterThan(0.06); expect(share(p => p.cap)).toBeLessThan(0.2);
  expect(share(p => p.strap > 0)).toBeGreaterThan(0.4); expect(share(p => p.beard === 0)).toBeGreaterThan(0.2);
  expect(all.some(p => (p.hair === 4 || p.hair === 7) && p.skin > 2)).toBe(false); expect(all.some(p => p.hairColor > 0x300000 && p.skin < 5)).toBe(false);
  expect(all.some(p => p.head < 3 && p.skin > 2) || all.some(p => (p.head === 3 || p.head === 4) && p.skin < 3)).toBe(false);
  // Straight hair is not for the darkest, and the face of East Asia is for those who come from there.
  expect(all.some(p => [1, 2, 8, 9].includes(p.hair) && p.skin < 2 && !p.cap && !p.bald)).toBe(false);
  for (const { code, faces } of COUNTRIES) if (faces !== ASIAN && faces !== TROPIC && faces !== STEPPE) expect(looksOf({ seed: 1, nation: code, against: code === 'WAL' ? 'ENG' : 'WAL', format: 'fifteens' }).slice(0, 15).some(p => p.head === 7), code).toBe(false);
  for (const v of [...HAIR]) expect(share(p => p.hair === v), `style ${v}`).toBeGreaterThan(0.01);
  for (const s of [0, 1, 2]) expect(share(p => p.socks === s)).toBeGreaterThan(0.05); for (const t of TONES.keys()) expect(share(p => p.skin === t), `tone ${t}`).toBeGreaterThan(0.04);
});
test('a country has its own faces, and nobody in a match looks like anybody else', () => {
  for (const { code, faces, name } of COUNTRIES) {
    const against = code === 'WAL' ? 'JPN' : 'WAL', setup = { seed: 1, nation: code, against, format: 'fifteens' } as const, w = createWardrobe(setup), tones = TONES.map(() => 0); expect(new Set(w.looks.map(signature)).size, name).toBe(30);
    const ours = [...w.looks.slice(0, 15), ...rosterOf(code, 'fifteens').slice(15).map(p => { w.change(0, p); return w.looks[0]; })]; for (const l of ours) tones[l.skin]++;
    // Of each tone there are as many as the country has, give or take one or two.
    tones.forEach((n, t) => expect(Math.abs(n - faces[t] * 0.23), `${name}, tone ${t}`).toBeLessThan(2)); if (faces[5] < 30) expect(ours.some(l => l.hairColor > 0x300000), name).toBe(false);
  }
});
test('six skin tones, each clearly lighter than the one before', () => {
  expect(TONES.length).toBe(6); const light = TONES.map(t => t.looks.reduce((a, b) => a + b)); for (let i = 1; i < 6; i++) { const step = light[i] - light[i - 1]; expect(step, `tone ${i}`).toBeGreaterThan(40); expect(step, `tone ${i}`).toBeLessThan(100); }
});

describe('reserves', () => {
  test('have looks of their own, on bodies that suit them, and nobody else looks any different because of them', () => {
    for (const format of ['sevens', 'fifteens'] as const) for (const seed of SEEDS.slice(0, 60)) {
      const setup = { seed, nation: 'RSA', format } as const, wardrobe = createWardrobe(setup), roster = rosterOf('RSA', format), n = usualLineup(format).length; expect(wardrobe.looks).toEqual(looksOf(setup));
      const bench = roster.slice(n).map((on, i) => { wardrobe.change(i, on); expect(wardrobe.looks[i]).toMatchObject({ build: on.build, number: on.shirt, team: 0 }); return wardrobe.looks[i]; });
      expect(new Set([...looksOf(setup), ...bench].map(signature)).size).toBe(n * 2 + bench.length);
    }
  });
  test('look the same wherever they play, from the start or later on', () => {
    const usual = usualLineup('fifteens'), lineup = usual.map(s => (s === 10 ? 22 : s === 15 ? 10 : s)), setup = { seed: 5, nation: 'NZL', against: 'RSA', format: 'fifteens' } as const, from = looksOf({ ...setup, lineup }), later = createWardrobe(setup), of = (shirt: number) => squadOf('NZL', 'fifteens', undefined, lineup).find(p => p.shirt === shirt)!;
    later.change(9, of(22)); expect(from[9]).toEqual(later.looks[9]); expect(from[14]).toEqual(looksOf(setup)[9]); expect(from.slice(15)).toEqual(looksOf(setup).slice(15)); expect(from[0]).toEqual(looksOf(setup)[0]);
  });
});
