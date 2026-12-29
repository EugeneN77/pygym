import { describe, expect, test } from 'vitest';
import { bodiesIn } from '../../src/game/looks';
import { createReplay } from '../../src/game/replay';
import { SHOTS, tmo } from '../../src/config/tmo';
import { replays } from '../../src/config/replay';
import { fromLine } from '../../src/render/sight';
import { dir } from '../../src/sim/flow';
import { seen } from './helpers/camera';
import { filmReview, hiddenBy, inTheWay, inSeats, nearest, plan, point, reviewsIn, type Filmed } from './helpers/replay';
import { suspect } from './sim/driveTmo';

const films: Filmed[] = [...reviewsIn('fifteens', 5, { highTackle: 3 }), ...reviewsIn('sevens', 19, { highTackle: 4, grounding: 1 }), ...reviewsIn('sevens', 45, { grounding: 1 }), ...reviewsIn('fifteens', 2, { highTackle: 1, holdingOn: 1 }), ...reviewsIn('fifteens', 4, { holdingOn: 1 }), ...reviewsIn('fifteens', 8, { grounding: 1 })].map(filmReview);
const named = films.map(f => [`${f.found.format} ${f.found.seed}, ${f.found.what}, ${f.found.upheld ? 'yes' : 'no'}`, f] as const), degrees = (a: number): number => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;

test('all three questions are looked at, with both answers', () => { expect(new Set(films.map(f => f.found.what)).size).toBe(3); expect(new Set(films.map(f => f.found.upheld)).size).toBe(2); });
describe.each(named)('the replay of %s', (_, f) => {
  const [wide, close] = SHOTS[f.review.what], first = f.shown.filter(s => s.shot === 0), second = f.shown.filter(s => s.shot === 1), still = second.filter(s => s.frozen);
  test('shows all of it once and then what matters, slower, and stands still there', () => {
    expect(first[0].time).toBeCloseTo(wide.from, 1); expect(Math.max(...first.map(s => s.time))).toBeCloseTo(wide.to, 1); expect(second[0].time).toBeCloseTo(close.from, 1);
    expect(still.length / 60).toBeCloseTo(close.stands, 1); for (const s of still) expect(s.time).toBe(close.to); expect(f.shown.findIndex(s => s.shot === 1)).toBe(first.length);
  });
  test('ends with a clear view of what matters, in the middle of the picture', () => {
    const { eye } = still[0], p = point(f, 0), [x, y] = seen(still[0], p), way = inTheWay(f, 0, eye, p); expect(Math.abs(x)).toBeLessThan(0.12); expect(Math.abs(y)).toBeLessThan(0.12);
    expect(way.gap, way.who).toBeGreaterThan(0.02); expect(hiddenBy(f, 0, eye)).toBe(0);
  });
  if (f.review.what === 'grounding') test('shows the ball on the turf if it is a try, and above it if it was held up', () => { const y = point(f, 0)[1]; if (f.review.upheld) { expect(y).toBeLessThan(0.2); expect(y).toBeGreaterThan(0.07); } else expect(y).toBeGreaterThan(0.25); });
  test('shows both of them from further away as well', () => {
    const key = first.find(s => s.time >= 0)!, [x, y] = seen(key, point(f, 0)); expect(Math.abs(x)).toBeLessThan(0.3); expect(Math.abs(y)).toBeLessThan(0.4); expect(hiddenBy(f, 0, key.eye)).toBeLessThan(2);
  });
  test('stays out of the seats and off people', () => { for (const s of f.shown) { expect(inSeats(s.eye)).toBe(false); expect(nearest(f, s.time, s.eye)).toBeGreaterThan(0.95); } });
  test('moves without a jerk', () => { for (const look of [first, second]) for (let i = 1; i < look.length; i++) expect(look[i].eye.distanceTo(look[i - 1].eye) + look[i].target.distanceTo(look[i - 1].target), `${look[i].time}`).toBeLessThan(0.5); });
  test('looks from two sides', () => {
    const from = (s: (typeof first)[0]): number => Math.atan2(s.eye.x - s.target.x, s.target.z - s.eye.z); expect(degrees(from(first.find(s => s.time >= 0)!) - from(still[0]))).toBeGreaterThan(25);
  });
});

describe.each(named)('the referee during %s', (_, f) => {
  const { told, asked, decided, review } = f, after = (t: number) => told.find(s => s.time >= t)!, turned = (s: (typeof told)[0]): number => degrees(Math.atan2(s.eye.x - s.referee[0], s.referee[1] - s.eye.z) - s.referee[2]);
  const signals = told.filter(s => s.signal).map(s => ({ at: s.time, id: s.signal!, heading: s.referee[2] }));
  test('calls for the pictures, and shows the decision once', () => {
    const [call, shown, ...more] = signals.filter(s => s.id !== 'whistle'); expect(call.id).toBe('signalTmo'); expect(call.at - asked).toBeLessThan(0.7); expect(shown.at - decided).toBeGreaterThan(0); expect(shown.at - decided).toBeLessThan(0.4); expect(more).toEqual([]);
    if (!review.upheld) expect(shown.id).toBe('noOffence'); else if (review.what === 'grounding') expect(shown.id).toBe('signalTry');
    else { expect(shown.id).toMatch(/^award/); const right = shown.id === 'awardR' ? 1 : -1; expect(Math.sign(Math.sin(shown.heading) * right)).toBe(-dir(review.team)); }
  });
  test('is seen from in front, calling and deciding, by a camera that nobody stands in', () => {
    for (const at of [asked + 1.1, asked + 2, decided + 0.6, decided + 1.6]) {
      const s = after(at); expect(s.mode).toBe('referee'); expect(turned(s), `${(at - asked).toFixed(1)} s`).toBeLessThan(60); const [x, y] = seen(s, [s.referee[0], 1.3, s.referee[1]]); expect(Math.abs(x)).toBeLessThan(0.15); expect(Math.abs(y)).toBeLessThan(0.3);
      expect(inSeats(s.eye)).toBe(false); for (const [px, pz] of s.people) { expect(Math.hypot(px - s.eye.x, pz - s.eye.z)).toBeGreaterThan(0.5); expect(fromLine(s.eye.x, 0, s.eye.z, s.referee[0], 0, s.referee[1], px, 0, pz), `${(at - asked).toFixed(1)} s`).toBeGreaterThan(0.4); }
    }
  });
  test('comes to a stop after the call, and stands still until the decision', () => { const a = after(asked + 1.5), b = after(decided + 1.5); expect(Math.hypot(a.referee[0] - b.referee[0], a.referee[1] - b.referee[1])).toBeLessThan(0.6); });
  test('is watched until play goes on, or the scorer is', () => { const given = review.what === 'grounding' && review.upheld; expect(after(decided + (given ? replays.refTry - 0.1 : 2.4)).mode).toBe('referee'); expect((given ? after(decided + replays.refTry + 0.1) : told.at(-2)!).mode).toBe(given ? 'try' : 'referee'); });
});

test('nothing is shown if nobody filmed it', () => { const m = suspect(), r = createReplay(plan, bodiesIn('sevens')); while (!m.state.review || m.state.review.time < tmo.call + 1) m.step({ x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false }); expect(r.show(m.state, 1)).toBe(false); });
