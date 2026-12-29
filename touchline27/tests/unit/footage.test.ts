import { expect, test } from 'vitest';
import { BONE, BONES } from '../../src/anim/skeleton';
import { createFootage, type Posed } from '../../src/game/footage';
import { SHOTS, tmo } from '../../src/config/tmo';

const N = BONES.length;
/** Bodies whose every number says who, what and when. */
const at = (count: number, time: number, off = 0): Posed => ({ count, pose: Float32Array.from({ length: count * N * 12 }, (_, i) => i / 1000 + time + off), jointWorld(agent, bone, out) { out[0] = agent + time; out[1] = bone; out[2] = off; } });
const ball = (time: number): number[] => [time, 1, -time, 0, 0, 0, 1];
const joint = (f: ReturnType<typeof createFootage>, agent: number, bone: number): number[] => { const out = new Float32Array(3); f.still.jointWorld(agent, bone, out); return [...out]; };
/** Films so many seconds at so many pictures a second. */
function film(count: number, seconds: number, hz: number, { cutAt = -1, kind = () => 0 }: { cutAt?: number; kind?: (t: number) => number } = {}) {
  const f = createFootage(count); for (let k = 0; k <= seconds * hz; k++) { const t = k / hz, cut = cutAt >= 0 && Math.abs(t - cutAt) < 0.5 / hz; f.keep(t, at(count, t, cutAt >= 0 && t >= cutAt - 1e-9 ? 100 : 0), new Uint8Array(count).fill(kind(t)), ball(t), cut); } return f;
}

test.each([30, 60, 90, 120])('at %i pictures a second, a moment looks as it did', hz => {
  const f = film(3, 5, hz);
  for (const t of [2.6, 3, 3.51, 4.2, 5]) { expect(f.covers(t)).toBe(true); f.show(t, 4); expect(f.ball[0]).toBeCloseTo(t, 3); expect(f.still.pose[5]).toBeCloseTo(0.005 + t, 3); expect(joint(f, 2, BONE.head)[0]).toBeCloseTo(2 + t, 3); expect(joint(f, 1, BONE.toeR)[1]).toBe(BONE.toeR); }
});
test('what was too long ago or has not been yet cannot be shown', () => { const f = film(2, 5, 60); expect(f.covers(1)).toBe(false); expect(f.covers(7)).toBe(false); expect(createFootage(2).covers(0)).toBe(false); });
test('it holds as much as the longest replay needs, until the whistle and until its last moment', () => {
  for (const [what, looks] of Object.entries(SHOTS)) { const f = film(2, 9, 60), ends = 9, to = Math.max(...looks.map(l => l.to)), happened = ends - Math.max(what === 'highTackle' ? tmo.whistle : 0, to) - 0.1; expect(f.covers(happened + looks[0].from - 0.05), what).toBe(true); expect(f.covers(happened + to)).toBe(true); }
});
test('nobody flies across the pitch: a cut is never crossed, from either side of it', () => {
  const f = film(2, 5, 60, { cutAt: 3.5 });
  f.show(3, 4); expect(joint(f, 0, BONE.head)[2]).toBe(100); expect(f.ball[0]).toBeCloseTo(3.5, 3);
  f.show(4.5, 3.2); expect(joint(f, 0, BONE.head)[2]).toBe(0); expect(f.ball[0]).toBeCloseTo(3.5 - 1 / 60, 3);
  for (let t = 3.4; t < 3.6; t += 0.003) { f.show(t, 4); expect(joint(f, 0, BONE.head)[2]).toBe(100); }
});
test('a hole counts as a cut', () => { const f = film(2, 3, 60); f.keep(20, at(2, 20), [0, 0], ball(20), false); f.keep(20.02, at(2, 20.02), [0, 0], ball(20.02), false); expect(f.covers(10)).toBe(false); f.show(19, 20.01); expect(f.ball[0]).toBeCloseTo(20, 3); });
test('nobody is drawn more finely than they were worked out', () => { const f = film(2, 5, 60, { kind: t => (t < 4 ? 2 : 0) }); f.show(4.5, 4); expect([...f.levels]).toEqual([0, 0]); f.show(3.99, 4); expect([...f.levels]).toEqual([2, 2]); });
test('a ball that turns over in between keeps turning', () => {
  const f = createFootage(1); f.keep(0, at(1, 0), [0], [0, 0, 0, 0, 0, 0.1, 0.995], false); f.keep(0.02, at(1, 0.02), [0], [0, 0, 0, 0, 0, -0.12, -0.993], false); f.show(0.01, 0.01);
  expect(Math.hypot(...f.ball.slice(3))).toBeCloseTo(1, 4); expect(f.ball[5]).toBeCloseTo(0.11, 2);
});
test('a match that begins again forgets the last one', () => { const f = film(1, 5, 60); f.keep(0.1, at(1, 0.1), [0], ball(0.1), true); expect(f.covers(0.1)).toBe(true); f.show(3, 0.1); expect(f.ball[0]).toBeCloseTo(0.1, 3); });
test('one block of memory, at most 26 MB for thirty players and the referee', () => { expect(createFootage(31).bytes).toBeLessThan(26e6); });
