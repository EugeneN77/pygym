import { expect, test } from 'vitest';
import { stadium } from '../../src/config/stadium';
import { chooseSeats, planStadium, seatsOf, sectionPoint } from '../../src/world/stadiumPlan';
import { PITCH, pitchLines, POSTS } from '../../src/world/pitchPlan';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const across = (z: number) => pitchLines().filter(l => l.along === 'x' && l.at === z);
const covers = (from: number, to: number) => from <= -PITCH.halfWidth && to >= PITCH.halfWidth;
const hasSolidLineAcross = (z: number) => across(z).some(l => !l.dash && covers(l.from, l.to));
const hasDashedLineAcross = (z: number) => across(z).some(l => l.dash && covers(l.from, l.to));

test('line markings are where the laws put them', () => {
  for (const z of [-50, -28, 0, 28, 50]) expect(hasSolidLineAcross(z)).toBe(true);
  for (const z of [-10, 10]) expect(hasDashedLineAcross(z)).toBe(true);
  expect(POSTS).toEqual({ gap: 5.6, crossbar: 3.0, height: 16 });
});
test('touchlines, dead-ball lines and the lineout marks are there too', () => {
  for (const z of [-57, 57]) expect(hasSolidLineAcross(z)).toBe(true);
  for (const z of [-45, 45]) expect(hasDashedLineAcross(z)).toBe(true);
  const along = (x: number) => pitchLines().find(l => l.along === 'z' && l.at === x);
  for (const x of [-34, 34]) expect(along(x)).toMatchObject({ from: -57, to: 57 });
  for (const x of [-29, -19, 19, 29]) expect(along(x)?.dash).toBeTruthy();
});
test('ten seeds give ten different stadiums that all make sense', () => {
  const plans = range(10).map(s => planStadium(s, stadium));
  expect(new Set(plans.map(p => JSON.stringify(p))).size).toBe(10);
  for (const p of plans) {
    expect(p.minDistanceToTouchline).toBeGreaterThanOrEqual(5);
    expect(p.seats).toBeGreaterThanOrEqual(20000);
    expect(p.towers).toHaveLength(4);
    expect(p.towers.every(t => t.height >= 25 && t.height <= 70)).toBe(true);
  }
});
test('the same seed gives the same stadium', () => expect(planStadium(3, stadium)).toEqual(planStadium(3, stadium)));

test('every seat can see the pitch and none is on it', () => {
  for (const s of range(10)) {
    const plan = planStadium(s, stadium), seats = seatsOf(plan);
    expect(seats.length / 4).toBe(plan.seats);
    for (let i = 0; i < seats.length; i += 4 * 97) {
      const [x, y, z, heading] = seats.subarray(i, i + 4);
      expect(Math.abs(x) > PITCH.halfWidth + 5 || Math.abs(z) > PITCH.halfLength + PITCH.inGoal + 3).toBe(true);
      expect(y).toBeGreaterThan(0.5);
      expect(Math.sin(heading) * -x + Math.cos(heading) * z).toBeGreaterThan(0); // facing inwards
    }
  }
});
test('all sections run the same way round, so no stand is built inside out', () => {
  for (const s of range(10)) {
    const plan = planStadium(s, stadium);
    for (const section of plan.sections) {
      const a = sectionPoint(plan, section, 0.45, 5), b = sectionPoint(plan, section, 0.55, 5);
      expect(a.nx * (b.z - a.z) - a.nz * (b.x - a.x)).toBeGreaterThan(0);
    }
  }
});
test('lamps clear the roof so their light reaches the pitch', () => {
  for (const p of range(10).map(s => planStadium(s, stadium))) for (const t of p.towers) expect(t.height).toBeGreaterThan(p.top + 5);
});
test('config edges still give a stadium that makes sense', () => {
  for (const tiers of [1, 2, 3]) for (const roof of ['none', 'sides', 'ring'] as const) for (const towerHeight of [25, 70]) {
    const p = planStadium(27, { tiers, roof, towerHeight });
    expect(p.seats).toBeGreaterThanOrEqual(20000);
    expect(p.roof).toBe(roof);
    for (const t of p.towers) { expect(t.height).toBeGreaterThanOrEqual(25); expect(t.height).toBeLessThanOrEqual(70); expect(t.height).toBeGreaterThan(p.top + 5); }
  }
});
test.each([6000, 12000, 20000])('%i spectators all get a seat', n => {
  const chosen = chooseSeats(planStadium(27, stadium), n, 27), keys = range(chosen.length / 4).map(i => chosen.subarray(i * 4, i * 4 + 3).join());
  expect(new Set(keys).size).toBe(n);
});
