/** Tries are shown again from close by: the run to the line, and then the ball going down. */
import { describe, expect, test } from 'vitest';
import { bodiesIn } from '../../src/game/looks';
import { createReplay } from '../../src/game/replay';
import { SHOTS } from '../../src/config/tmo';
import { hypot } from '../../src/core/math';
import { IDLE } from '../../src/sim/match';
import { seen, tallOnScreen } from './helpers/camera';
import { filmTry, hiddenBy, inSeats, inTheWay, nearest, plan, point, scorerAt, triesIn, type Shown } from './helpers/replay';
import { runOver } from './sim/drive';

const films = [...triesIn('sevens', 3, 4), ...triesIn('sevens', 40, 2), ...triesIn('fifteens', 3, 4)].map(f => filmTry(f)), named = films.map((f, i) => [`${i + 1}, ${f.found.format} ${f.found.seed} at ${f.found.at.toFixed(0)} s, side ${f.review.team}`, f] as const);
const [run, down] = SHOTS.try, forwards = (all: Shown[]): Shown[] => all.filter((s, i) => i > 0 && s.time > all[i - 1].time);

test('both sides score some of them', () => expect(new Set(films.map(f => f.review.team)).size).toBe(2));
describe.each(named)('try %s', (_, f) => {
  const first = f.shown.filter(s => s.shot === 0), second = f.shown.filter(s => s.shot === 1), from = Math.max(run.from, f.placed);
  test('shows the run once, and then the ball going down, slower', () => {
    expect(first[0].time).toBeCloseTo(from, 1); expect(Math.max(...first.map(s => s.time))).toBeCloseTo(run.to, 1); expect(second[0].time).toBeCloseTo(down.from, 1); expect(second.at(-1)!.time).toBeCloseTo(down.to, 2); expect(f.shown.findIndex(s => s.shot === 1)).toBe(first.length);
  });
  test('goes along with the scorer, who fills more than a third of the picture all the way', () => {
    for (const s of first) { const { hips } = scorerAt(f, s.time), [x, y] = seen(s, hips); expect(Math.abs(x), `${s.time}`).toBeLessThan(0.45); expect(Math.abs(y), `${s.time}`).toBeLessThan(0.45); expect(tallOnScreen(s, hips), `${s.time}`).toBeGreaterThan(1 / 3); }
  });
  test('sees them from the front', () => {
    const a = scorerAt(f, Math.max(from, -1.5)).hips, b = scorerAt(f, -0.3).hips, dx = b[0] - a[0], dz = b[2] - a[2], long = hypot(dx, dz); if (long < 2) return;
    for (const s of forwards(first)) { const { hips } = scorerAt(f, s.time), ex = s.eye.x - hips[0], ez = s.eye.z - hips[2]; expect((ex * dx + ez * dz) / long / hypot(ex, ez), `${s.time}`).toBeGreaterThan(0); }
  });
  test('and nobody hides them for long', () => { const all = forwards(first); expect(all.filter(s => hiddenBy(f, s.time, s.eye) > 1).length / all.length).toBeLessThan(1 / 3); });
  test('then the ball is in the middle, and there is a clear view of it on the turf', () => {
    for (const s of second.filter(s => s.time > -0.25)) { const [x, y] = seen(s, point(f, s.time)); expect(Math.abs(x), `${s.time}`).toBeLessThan(0.25); expect(Math.abs(y), `${s.time}`).toBeLessThan(0.3); }
    const end = second.at(-1)!, p = point(f, end.time), way = inTheWay(f, end.time, end.eye, p); expect(p[1]).toBeWithin(0.07, 0.25); expect(way.gap, way.who).toBeGreaterThan(0);
  });
  test('stays out of the seats and off people', () => { for (const s of f.shown) { expect(inSeats(s.eye)).toBe(false); expect(nearest(f, s.time, s.eye), `${s.time}`).toBeGreaterThan(0.75); } });
  test('moves without a jerk', () => { for (const look of [first, second]) for (let i = 1; i < look.length; i++) expect(look[i].eye.distanceTo(look[i - 1].eye) + look[i].target.distanceTo(look[i - 1].target), `${look[i].time}`).toBeLessThan(look[i].time < look[i - 1].time ? 1 : 0.4); });
});
test('nothing is shown if nobody filmed it, and the match goes on all the same', () => { const m = runOver(), r = createReplay(plan, bodiesIn('sevens')); while (m.state.phase === 'try') { m.step(IDLE); expect(r.show(m.state, 1)).toBe(false); } expect(m.state.phase).toBe('conversion'); });
