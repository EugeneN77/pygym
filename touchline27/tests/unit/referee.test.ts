import { describe, expect, test, vi } from 'vitest';
import { COUNTRIES } from '../../src/config/nations';
import { contrast, differ, kitsFor, refereeKit } from '../../src/render/kits';
import { looksOf, refereeLook } from '../../src/game/looks';
import { newAgent } from '../../src/anim/animator';
import { createReferee } from '../../src/game/referee';
import { createMatch } from '../../src/sim/match';
import type { SimEvent } from '../../src/sim/types';
import { alone, watchReferee } from './helpers/referee';

vi.setConfig({ testTimeout: 60_000 });

describe.each([['sevens', 1], ['sevens', 2], ['sevens', 5], ['fifteens', 1], ['fifteens', 3], ['fifteens', 4]] as const)('the referee in %s, match %i', (format, seed) => {
  const w = watchReferee(format, seed);
  test('keeps up with play', () => { expect(w.near).toBeGreaterThan(0.85); /* Two long passes in a row leave anybody behind for a moment. */ expect(w.furthest).toBeLessThan(30); });
  test('runs like a person', () => expect(w.fastest).toBeLessThanOrEqual(8.001));
  test('is in nobody\'s way', () => expect(w.closest, w.closestAt).toBeGreaterThan(0.5));
  test('stays on the pitch, or right beside it', () => expect(w.outside).toBeLessThan(2));
  test('blows the whistle whenever play stops', () => {
    const stops = w.events.filter(({ e }) => e.type === 'whistle' && e.why !== 'try'); expect(stops.length).toBeGreaterThan(3);
    // Unless both arms have to go up at that very moment, for a goal, or out, for a miss.
    for (const { at, e } of stops) expect(w.signals.some(s => (s.id === 'whistle' || s.id === 'signalTry' || s.id === 'noOffence') && s.at >= at - 1e-6 && s.at < at + 0.1), `${at.toFixed(1)} s, ${JSON.stringify(e)}`).toBe(true);
  });
  test('shows who gets the ball: the arm goes up on the side of those who get it', () => {
    let shown = 0;
    for (const { at, e } of w.events) {
      if (e.type !== 'setPiece' || !['scrum', 'lineout', 'freeKick', 'penalty', 'dropOut', 'goalDropOut'].includes(e.kind)) continue;
      // After a review the arm has been up since the decision.
      const told = w.events.find(o => o.e.type === 'verdict' && o.e.upheld && o.e.what !== 'grounding' && o.at < at && o.at > at - 4 && e.kind === 'penalty'), from = told ? told.at : at;
      const s = w.signals.find(s => /^award/.test(s.id) && s.at > from && s.at < from + 0.5); expect(s, `${at.toFixed(1)} s`).toBeDefined(); shown++;
      // Their side of the pitch is +z for team 0. The right of somebody who faces (sin, −cos) is (cos, sin).
      const right = Math.sin(s!.heading) * (e.team === 0 ? 1 : -1); expect(Math.abs(right), 'faces across the pitch').toBeGreaterThan(0.7); expect(s!.id, `${at.toFixed(1)} s`).toBe(right > 0 ? 'awardR' : 'awardL');
    }
    expect(shown).toBeGreaterThan(2);
  });
  test('an arm goes up for every try and every goal, and nobody\'s for a miss', () => {
    for (const { at, e, cut } of w.events) {
      const id = e.type === 'try' ? 'signalTry' : e.type === 'conversion' || e.type === 'shot' || e.type === 'dropGoal' ? (e.good ? 'signalTry' : 'noOffence') : null; if (!id || cut < at + 1) continue;
      expect(w.signals.some(s => s.id === id && s.at >= at - 1e-6 && s.at < at + 1), `${at.toFixed(1)} s ${e.type}`).toBe(true);
    }
  });
});
test('a goal with the last kick is shown, not whistled away', () => {
  const m = createMatch({ seed: 1, minutes: 2, difficulty: 'medium', nation: 'RSA', userKicks: false }), r = createReferee(), agents = m.state.players.map(() => newAgent()), seen: string[] = [];
  const events: SimEvent[] = [{ type: 'conversion', player: 3, good: true }, { type: 'whistle', why: 'fullTime' }];
  for (let k = 0; k < 60; k++) { r.update(m.state, k === 5 ? events : [], 1 / 60, agents, k === 0); if (r.signal) seen.push(r.signal); } expect(seen).toEqual(['signalTry']);
});
test('nothing in a match depends on the referee', () => expect(watchReferee('sevens', 1).digest).toBe(alone('sevens', 1, 4)));

test('the shirt is like neither side\'s, whoever plays', () => {
  const wrong: string[] = [], worn = new Set<string>();
  for (const us of COUNTRIES) for (const them of COUNTRIES) {
    if (us === them) continue; const kits = kitsFor(us.code, them.code), kit = refereeKit(kits); worn.add(kit.shirt);
    if (kits.some(k => !differ(k.shirt, kit.shirt))) wrong.push(`${us.code} ${them.code}`);
  }
  expect(wrong).toEqual([]); expect(worn.size).toBeLessThan(7); for (const shirt of worn) expect(contrast(shirt, '#3f6b2a'), shirt).toBeGreaterThan(1.5); // stands out from grass
});
test('the referee looks like nobody else, and has no number', () => {
  for (let seed = 1; seed < 30; seed++) {
    const setup = { seed, nation: 'RSA', against: 'NZL', format: 'fifteens' } as const, all = looksOf(setup), r = refereeLook(setup), plain = (l: typeof r) => [l.head, l.skin, l.beard, l.cap, l.bald, l.hair, l.hairColor].join();
    expect(r).toMatchObject({ team: 2, number: 0, cap: false, strap: 0, socks: 0 }); expect(all.map(plain)).not.toContain(plain(r)); expect(refereeLook(setup)).toEqual(r);
  }
});
