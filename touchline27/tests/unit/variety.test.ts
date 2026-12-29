import { describe, expect, test } from 'vitest';
import { BUILDS } from '../../pipeline/makehuman';
import { COUNTRIES, MIXED } from '../../src/config/nations';
import { createWardrobe, looksOf } from '../../src/game/looks';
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
test('a player looks the same whichever side the user picks, and one match differs from the next', () => {
  const [a, b] = [looksOf({ seed: 7, nation: 'NZL' }), looksOf({ seed: 7, nation: 'RSA' })]; expect(a).toEqual(looksOf({ seed: 7, nation: 'NZL' }));
  // Whichever side the user picks, everybody keeps their face.
  expect(a.map(l => ({ ...l, team: 1 - l.team }))).toEqual([...b.slice(7), ...b.slice(0, 7)]);
  expect(new Set(SEEDS.map(s => looksOfMatch(s).map(signature).join())).size).toBe(SEEDS.length);
});
test('most wear short hair, some a cap or tape, and only the darker have tight curls', () => {
  const all = SEEDS.flatMap(s => looksOfMatch(s)), share = (is: (p: (typeof all)[number]) => boolean) => all.filter(is).length / all.length;
  expect(share(p => p.hair < 4)).toBeGreaterThan(0.45);
  expect(share(p => p.cap)).toBeGreaterThan(0.06); expect(share(p => p.cap)).toBeLessThan(0.2);
  expect(share(p => p.strap > 0)).toBeGreaterThan(0.4); expect(share(p => p.beard === 0)).toBeGreaterThan(0.2);
  expect(all.some(p => (p.hair === 4 || p.hair === 7) && p.skin > 1)).toBe(false);
  for (const v of [...HAIR]) expect(share(p => p.hair === v), `style ${v}`).toBeGreaterThan(0.01);
  for (const s of [0, 1, 2]) expect(share(p => p.socks === s)).toBeGreaterThan(0.05);
});
test('a country has its own faces, and nobody in a match looks like anybody else', () => {
  for (const { code, faces, name } of COUNTRIES) {
    const skins = [0, 0, 0, 0]; let fair = 0;
    for (let seed = 1; seed <= 20; seed++) { const looks = looksOf({ seed, nation: code, against: code === 'WAL' ? 'JPN' : 'WAL', format: 'fifteens' }), ours = looks.slice(0, 15); if (seed < 4) expect(new Set(looks.map(signature)).size, name).toBe(30); for (const l of ours) { skins[l.skin]++; if (l.hairColor > 0x300000) fair++; } }
    skins.forEach((n, s) => expect(Math.abs(n / 3 - faces[s]), `${name}, skin ${s}`).toBeLessThan(code === 'NZL' || faces === MIXED ? 15 : 8)); if (faces[2] < 30) expect(fair, name).toBe(0);
  }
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
