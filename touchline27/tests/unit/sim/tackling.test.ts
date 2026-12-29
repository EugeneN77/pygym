import { expect, test } from 'vitest';
import { HITS } from '../../../src/core/hits';
import { timing } from '../../../src/config/timing';
import { createMatch, digest, IDLE } from '../../../src/sim/match';
import { actionTime, beaten, broughtDown, doubleTackle, evasionsIn, held, hitAgainst, largestStep, lateTackle, lockAfter, longestSpell, longestStep, offloadAfterTackle, offloaded, offloadWindow, phasesSeen, placesAfterHit, play, pressedEarly, SETUP, tackled, tackledTwice, tacklersApart, tacklesBy, tackleRate, tackleReach, tap } from './drive';

test('a good tackle brings the carrier down and starts a ruck', () => { const m = tackled(); expect(phasesSeen(m, 3)).toEqual(['tackle', 'ruck']); expect(m.state.players[m.carrier].mode).toBe('down'); });
test.each([['easy', 630], ['medium', 548], ['hard', 507], ['expert', 466]] as const)('on %s the offload window is %i ms', (difficulty, ms) => expect(offloadWindow({ difficulty })).toBeCloseTo(ms / 1000, 1.5));
test('one offload per tackle, none after it', () => { const m = held(); expect(tap(m, 'left')).toBe(true); expect(tap(m, 'right')).toBe(false); expect(offloadAfterTackle()).toBe(false); });
test('an offload keeps play going while the two of them fall', () => {
  const o = offloaded(); expect(o).toMatchObject({ phases: ['tackle', 'open'], holder: 1, carrier: 'down', tackler: 'down', offloads: 1 }); expect(o.leftAfter).toBeCloseTo(timing.passShort, 1);
});
test('a tap of Tackle reaches further than just standing there', () => expect(tackleReach({ manual: true }) - tackleReach({ manual: false })).toBeCloseTo(0.5, 1));
test('a mistimed tackle takes 0.49 s and locks the player out for 1.04 s', () => { expect(actionTime('miss')).toBeCloseTo(0.49, 1.5); expect(lockAfter('main')).toBeCloseTo(1.04, 2); });
test('better tacklers tackle better', () => expect(tackleRate({ tackle: 90, difficulty: 'easy' }) - tackleRate({ tackle: 50, difficulty: 'easy' })).toBeGreaterThan(0.1));
test('a fast carrier and a tackler at their back make it harder', () => {
  const rate = (setup: Parameters<typeof tackleRate>[0]): number => tackleRate({ ...setup, difficulty: 'easy' });
  expect(rate({ speed: 3 }) - rate({ speed: 9 })).toBeGreaterThan(0.05); expect(rate({ from: 0 }) - rate({ from: 180, faces: 90 })).toBeGreaterThan(0.05);
});
test.each([[{ tackle: 99, speed: 0 }, 0.95], [{ tackle: 30, speed: 9.5, from: 180, faces: 120 }, 0.35]])('nobody is certain and nobody without hope: %o', (setup, rate) => expect(tackleRate(setup)).toBeCloseTo(rate, 1));
test('a broken tackle is shown as what it was', () => expect(evasionsIn(200)).toEqual(new Set(['sidestep', 'spin', 'fend', 'cut'])));
test('a side-step takes the carrier past, and the feet do not jump', () => { const b = beaten(); expect(b.how).toBe('sidestep'); expect(b.aside).toBeWithin(0.7, 1.6); expect(b.largest).toBeLessThan(0.2); expect(b.slowest).toBeGreaterThan(0.75); });
test('a second tackler joins without teleporting anyone', () => { const d = doubleTackle(); expect(largestStep(d)).toBeLessThan(0.25); expect(d.hits).toEqual([7, 8]); expect(d.down).toEqual([0, 7, 8]); });
test('two tacklers never end up in each other', { timeout: 60_000 }, () => { const g = tacklersApart(12); expect(g.pairs).toBeGreaterThan(8); expect(g.least).toBeGreaterThan(0.75); });
test.each(['front', 'left', 'right', 'behind'] as const)('a tackler from the %s ends up where the move has them', side => { const p = placesAfterHit(side); expect(HITS[p.hit].side).toBe(side); expect(p.off).toBeLessThan(0.02); expect(p.turned).toBeLessThan(0.02); });
test('they go down up to 2 m on, the way both were going', () => { const d = broughtDown(8); expect(d.on).toBeWithin(1, 3.8); expect(d.afterGround).toBeWithin(0.3, 2); expect(d.aside).toBeLessThan(0.05); expect(d.missesTarget).toBeLessThan(0.05); });
test('both get up again, and the move begins as long before as it takes', () => {
  const { rises } = broughtDown(5, 'front', { frees: true });
  expect(rises[0]).toMatchObject({ player: 0, in: timing.getUpBack }); expect(rises.find(r => r.player === 7)).toMatchObject({ in: timing.getUpFront });
  for (const r of rises) expect(r.took).toBeCloseTo(r.in, 1);
});
test('whoever is offside, down or without a ball to go for does not tackle', () => { expect(hitAgainst({ onside: false })).toBe('locked'); expect(hitAgainst({ mode: 'down' })).toBe('locked'); expect(hitAgainst({ lock: 0.5 })).toBe('locked'); });
test('somebody who is hit while they pass goes down, and the ball still gets away', () => expect(lateTackle()).toEqual({ result: 'hit', carrier: 'down', holder: 1, phase: 'open' }));
test('passing to and fro does not keep defenders off for ever', { timeout: 60_000 }, () => { for (const seed of [1004, 1005, 1006, 1007, 1008, 1012]) expect(longestSpell(seed), `seed ${seed}`).toBeLessThan(45); });
test('Tackle pressed up to a quarter of a second early still works, earlier than that it does not', () => { expect(pressedEarly(0.05)).toBe('hit'); expect(pressedEarly(0.2)).toBe('hit'); expect(pressedEarly(0.5)).toBe('miss'); });
test('pressing Tackle in time is worth a lot more than running into somebody', { timeout: 120_000 }, () => { const never = tacklesBy('never'), timed = tacklesBy('timed'), early = tacklesBy('early'); expect(timed - never).toBeGreaterThan(0.08); expect(never - early).toBeGreaterThan(0.1); });
test('tackles are counted for those who make them', () => expect(tackled().state.stats.tackles).toEqual([0, 1]));
test('a match put away in the middle of a tackle goes on just the same', () => {
  const m = tackled(), n = createMatch(SETUP); Object.assign(n.state, JSON.parse(JSON.stringify(m.state)));
  play(m, 2); for (let i = 0; i < 120; i++) n.step(IDLE);
  expect(digest(n.state)).toBe(digest(m.state));
});
test('a receiver who is tackled at once does not leave the first two bound', () => { const t = tackledTwice(); expect(t.hits).toBe(2); expect(t.held).toBe(0); expect(t.phase).not.toBe('open'); });
test('nobody who joins a tackle jumps into it, wherever they come from', () => expect(longestStep()).toBeLessThan(0.29));
