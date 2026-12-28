import { expect, test } from 'vitest';
import { kickRange } from '../../../src/sim/kicking';
import { airTime, catchReach, chargedRange, contested, kickBall, kickerStep, offsideCatch, offsideTackle, onsideAfterFiveMetres, onsideAfterKickerPasses, passInRunUp, pickUpRolling, powerAfter, tackledWhileCharging, timeToFullPower, waitsForIt, windUp } from './drive';

test('range follows the spec', () => { expect(kickRange(55, 0)).toBeCloseTo(13, 2); expect(kickRange(88, 1)).toBeCloseTo(42.65, 2); });
test('a tap chips, a full charge takes 0.89 s', () => { expect(powerAfter(0.05)).toBeLessThan(0.1); expect(timeToFullPower()).toBeCloseTo(0.89, 1); });
test('the longer the button is held, the further it goes', () => { expect(chargedRange(0.03)).toBeWithin(12, 16); expect(chargedRange(1.2)).toBeCloseTo(kickRange(88, 1), 0); });
test('the ball leaves the boot 0.416 s after release, 0.650 s for a drop kick', () => { expect(windUp('punt')).toBeCloseTo(0.416, 1.5); expect(windUp('dropKick')).toBeCloseTo(0.65, 1.5); });
test('it leaves from where the boot meets it, and the kicker does not jump', () => { const k = kickerStep(); expect(k.ball).toBeLessThan(0.45); expect(k.kicker).toBeLessThan(0.2); });
test('it hangs for 1.9 to 3.4 s, longer the further it goes', () => { expect(airTime(0)).toBeWithin(1.9, 2.2); expect(airTime(1)).toBeWithin(3, 3.4); expect(airTime(0.5)).toBeGreaterThan(airTime(0)); });
test('it comes down where the ring says', () => { const k = kickBall(0.6, 0.4); expect(k.off).toBeLessThan(0.1); expect(k.x).toBeGreaterThan(5); });
test('being tackled while charging cancels the kick', () => { const m = tackledWhileCharging(); expect(m.state.power).toBe(0); expect(m.state.kick).toBeNull(); expect(m.state.phase).toBe('tackle'); });
test('catching in time reaches 0.7 m further', () => expect(catchReach({ timed: true }) - catchReach({ timed: false })).toBeCloseTo(0.7, 1));
test('hands go up in time for a catch', () => { const c = waitsForIt(); expect(c.holder).toBe(8); expect(c.how).toBe('chest'); expect(c.lead).toBeCloseTo(0.3, 1); });
test('a rolling ball is picked up without a jump, 0.36 s after bending down', () => { const p = pickUpRolling(); expect(p.holder).toBe(true); expect(p.lead).toBeCloseTo(0.36, 1); expect(p.largest).toBeLessThan(0.2); });
test('of two who go for it, the nearer one gets it', () => expect(contested()).toBe('nearer'));
test('a player ahead of the kicker can\'t catch until put onside', () => { expect(offsideCatch()).toBe(false); expect(onsideAfterKickerPasses()).toBe(true); });
test('nor tackle, until the catcher has run 5 m', () => { expect(offsideTackle()).toBe('locked'); expect(onsideAfterFiveMetres()).toBeWithin(4.5, 5.8); });
test('once the kick has begun there is no pass any more', () => expect(passInRunUp()).toEqual(['windUp', 'launch']));
