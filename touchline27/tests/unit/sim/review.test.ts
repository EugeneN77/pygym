/** The TMO: what is looked at, how long it takes, and what comes of it. */
import { expect, test } from 'vitest';
import { lengthOf, playbackOf, SHOTS, tmo } from '../../../src/config/tmo';
import { rules } from '../../../src/config/rules';
import { digest, IDLE, STEP } from '../../../src/sim/match';
import { enter, shirt } from '../../../src/sim/flow';
import { choose } from '../../../src/sim/penalty';
import { scoreTry } from '../../../src/sim/scoring';
import { apartIn } from '../../../src/sim/review';
import type { Input } from '../../../src/sim/types';
import { play, playUntil } from './drive';
import { crammed, penaltyAt } from './driveXV';
import { clinging, follow, inDoubt, of, reviewsOf, suspect, thenComes } from './driveTmo';

const QUESTIONS = ['highTackle', 'grounding', 'holdingOn'] as const, FORMATS = ['sevens', 'fifteens'] as const;

test.each(QUESTIONS)('the replay of %s runs through, back, and closer and slower to the moment that matters', what => {
  const all = Array.from({ length: Math.round(lengthOf(what) * 60) }, (_, i) => playbackOf(what, i / 60)), [first, second] = SHOTS[what];
  expect(all[0]).toMatchObject({ shot: 0, frozen: false }); expect(all[0].time).toBeCloseTo(first.from, 5);
  // Half as fast as it was, then backwards, then a fifth, and it stands still at the end.
  const steps = all.slice(1).map((p, i) => ({ shot: p.shot, by: (p.time - all[i].time) * 60 })), forwards = steps.filter(s => s.shot === 0 && s.by > 0.01), back = steps.filter(s => s.by < -0.01), slow = steps.filter(s => s.shot === 1 && s.by > 0.01);
  expect(Math.max(...forwards.map(s => s.by))).toBeLessThan(0.6); expect(back.length / 60).toBeCloseTo(first.back, 1); expect(Math.max(...slow.map(s => s.by))).toBeLessThan(0.3); expect(Math.max(...slow.map(s => s.by))).toBeCloseTo(second.speed, 2);
  const last = all.at(-1)!; expect(last).toMatchObject({ shot: 1, frozen: true, speed: 0 }); expect(last.time).toBeCloseTo(second.to, 5);
  for (const p of all) { expect(p.share).toBeGreaterThanOrEqual(0); expect(p.share).toBeLessThanOrEqual(1); expect(p.time).toBeGreaterThanOrEqual(first.from - 1e-6); expect(p.time).toBeLessThanOrEqual(first.to + 1e-6); }
  expect(playbackOf(what, 99)).toMatchObject({ shot: 1, frozen: true }); expect(playbackOf(what, -1).time).toBeCloseTo(first.from, 5);
  expect(tmo.call + lengthOf(what) + tmo.verdict).toBeGreaterThan(11); expect(tmo.call + lengthOf(what) + tmo.verdict).toBeLessThan(16);
});

for (const format of FORMATS) for (const team of [0, 1] as const) {
  test(`${format}, side ${team}: a high tackle is called, looked at and punished`, () => {
    const m = suspect({ format, team }), { state } = m, { tackler, carrier, at } = state.foul!, all = follow(m);
    expect(all.asked - at).toBeCloseTo(0.9, 1); expect(all.stages.map(s => s.stage)).toEqual(['call', 'replay', 'verdict']);
    [tmo.call, lengthOf('highTackle'), tmo.verdict].forEach((s, i) => expect(all.stages[i].seconds).toBeCloseTo(s, 1));
    expect(of(all.events, 'whistle')[0]).toMatchObject({ why: 'stoppage' }); expect(of(all.events, 'review')).toEqual([{ type: 'review', what: 'highTackle', player: tackler, other: carrier }]);
    expect(of(all.events, 'verdict')).toEqual([{ type: 'verdict', what: 'highTackle', upheld: true, team, player: tackler }]);
    expect(of(all.events, 'penalty')).toEqual([{ type: 'penalty', team, why: 'highTackle', player: tackler }]); expect(all.clock).toBe(0);
    const next = thenComes(m); expect(next).toMatchObject({ kind: 'penalty', team }); expect(next.x).toBeCloseTo(3, 5); expect(next.z).toBeCloseTo(0, 5); expect(state.stats.conceded).toEqual(team ? [1, 0] : [0, 1]);
  });
  test(`${format}, side ${team}: a clean one leads to a scrum for those who had the ball`, () => {
    const m = suspect({ format, team, high: false }), all = follow(m); expect(of(all.events, 'verdict')).toMatchObject([{ upheld: false, team }]); expect(of(all.events, 'penalty')).toEqual([]);
    expect(thenComes(m)).toMatchObject({ kind: 'scrum', team, phase: 'scrum' }); expect(m.state.stats.conceded).toEqual([0, 0]);
  });
}
test('the ball of a try is on the turf at the moment that the pictures stop at, and that of one that was held up never is', () => {
  for (const upheld of [true, false]) { const m = inDoubt({ upheld }), { state } = m, { at, player } = state.review!; expect(state.ball.holder).toBe(player); while (state.time < Math.max(at, state.reviewed) - 0.2) m.step(IDLE); while (state.review && !state.review.told && state.time < at + 1) m.step(IDLE); expect([state.ball.holder, state.ball.state]).toEqual(upheld ? [-1, 'dead'] : [player, 'held']); }
});
test('whoever is given a try has time to be glad before the conversion', () => {
  const m = inDoubt({ upheld: true }); follow(m); let t = 0; while (m.state.phase === 'try') { m.step(IDLE); t += STEP; } expect(m.state.phase).toBe('conversion'); expect(t).toBeCloseTo(rules.tryPause + tmo.joy, 1);
});
test.each(FORMATS)('%s: a try in doubt counts five points when it is one, at the moment of the decision', format => {
  const m = inDoubt({ upheld: true, format }), { state } = m, { player } = state.review!; expect(state.score).toEqual([0, 0]); expect(of(state.events, 'try')).toEqual([]);
  const all = follow(m); expect(state.score).toEqual([5, 0]); expect(state.phase).toBe('try'); expect(state.stats.tries).toEqual([1, 0]); expect(of(all.events, 'verdict')).toMatchObject([{ what: 'grounding', upheld: true, team: 0, player }]); expect(of(all.events, 'try')).toMatchObject([{ player, how: 'given' }]);
  // In line with where it was grounded.
  const next = thenComes(m); expect(next).toMatchObject({ kind: 'conversion', team: 0 }); expect(next.x).toBeCloseTo(8, 0);
});
test.each([['sevens', 'dropOut'], ['fifteens', 'goalDropOut']] as const)('%s: and held up it is none', (format, kind) => {
  const m = inDoubt({ upheld: false, format }), all = follow(m); expect(m.state.score).toEqual([0, 0]); expect(of(all.events, 'verdict')).toMatchObject([{ upheld: false, team: 1 }]); expect(of(all.events, 'heldUp')).toHaveLength(1); expect(all.stages.at(-1)).toMatchObject({ stage: 'verdict' });
  expect(thenComes(m)).toMatchObject({ kind, team: 1 });
});
test('holding on is confirmed or not', () => {
  const yes = clinging({ upheld: true }), a = follow(yes); expect(of(a.events, 'verdict')).toMatchObject([{ what: 'holdingOn', upheld: true, team: 1 }]); expect(of(a.events, 'penalty')).toMatchObject([{ team: 1, why: 'holdingOn' }]); expect(thenComes(yes)).toMatchObject({ kind: 'penalty', team: 1 });
  const no = clinging({ upheld: false }); follow(no); expect(thenComes(no)).toMatchObject({ kind: 'scrum', team: 0 });
});

test.each([0.9, 1.5, 3, 6, 9, 11])('Skip after %f s goes straight to the decision, which is the same', after => {
  const m = suspect(), all = follow(m, t => (t >= after ? { main: true } : {})); expect(all.told - all.asked).toBeCloseTo(after, 1); expect(of(all.events, 'verdict')).toMatchObject([{ upheld: true }]); expect(all.stages.at(-1)).toMatchObject({ stage: 'verdict' }); expect(all.stages.at(-1)!.seconds).toBeCloseTo(tmo.verdict, 1); expect(thenComes(m).kind).toBe('penalty');
});
test('a thumb that is still hammering when the whistle goes skips nothing', () => { const m = suspect(); let i = 0; const all = follow(m, t => (t < tmo.settles - 0.05 ? { main: i++ % 6 < 3 } : {})); expect(all.stages.map(s => s.stage)).toEqual(['call', 'replay', 'verdict']); });
test('nor does one that stays down', () => { const all = follow(suspect(), () => ({ main: true })); expect(all.stages[1].seconds).toBeCloseTo(lengthOf('highTackle'), 1); });
test('the only button is Skip, and there is none while the decision is told', () => {
  const m = suspect(), seen = new Set<string>(); follow(m, (t, s) => { if (s.review) { const { main, ...others } = m.buttons(); expect(Object.values(others).every(b => b === null)).toBe(true); seen.add(`${s.review.told ? 'told' : s.review.time < tmo.settles ? 'early' : 'later'} ${main ? `${main.id} ${main.enabled}` : 'none'}`); } return {}; });
  expect([...seen]).toEqual(['early skipReview false', 'later skipReview true', 'told none']);
});
test('all the other buttons and the stick change nothing', () => { const keys: Partial<Input> = { left: true, right: true, read: true, skipL: true, skipR: true, x: 1, y: -1 }; const m = suspect(), all = follow(m, t => (t >= 0 && Math.floor(t * 10) % 2 ? keys : {})); expect(all.stages.map(s => s.stage)).toEqual(['call', 'replay', 'verdict']); });
test('nobody runs about while they wait, and nobody jumps', () => {
  const m = suspect(), { state } = m; playUntil(m, s => s.review !== null, 2); play(m, 2); const was = state.players.map(p => [p.x, p.z]); play(m, 6); state.players.forEach((p, i) => expect(Math.hypot(p.x - was[i][0], p.z - was[i][1])).toBeLessThan(0.7));
});

test('when time is up a high tackle still means a penalty', () => { const m = suspect({ late: true }); follow(m); const next = thenComes(m); expect(next).toMatchObject({ kind: 'penalty', team: 0 }); choose(m.state, 'tap'); playUntil(m, s => s.phase === 'open', 3); });
test('and a clean one is not even looked at', () => { const m = suspect({ late: true, high: false }); let asked = false; playUntil(m, s => { asked ||= s.review !== null; return s.phase === 'ruck' && s.phaseTime > 0.5; }, 5); expect(asked).toBe(false); expect(m.state.foul).toBeNull(); });
test('a try in doubt after time counts, and held up ends the match', () => {
  const yes = inDoubt({ upheld: true, late: true }); follow(yes); expect(yes.state.score).toEqual([5, 0]); expect(thenComes(yes).kind).toBe('conversion');
  const no = inDoubt({ upheld: false, late: true }); follow(no); expect(no.state.phase).toBe('fullTime'); expect(no.state.score).toEqual([0, 0]);
});
test('holding on after time is not looked at again when it would not hold', () => { const m = clinging({ upheld: false, late: true }); expect(m.state.review).toBeNull(); expect(m.state.penalty).toMatchObject({ team: 1 }); });

test('a score by those who were fouled forgets it', () => { const m = suspect({ z: -48 }), { state } = m, p = state.players[state.foul!.carrier]; p.z = -50.5; scoreTry(state, p); expect(state.foul).toBeNull(); play(m, 1.2); expect(state.phase).toBe('try'); expect(state.review).toBeNull(); });
test.each([true, false])('a tackle that takes the carrier into touch is looked at all the same, high %s', high => {
  const m = suspect({ high, x: 33.2 }), { state } = m; play(m, 0.2); for (const p of state.players) if (p.mode === 'held') p.x += 1; const all = follow(m); expect(of(all.events, 'whistle').length).toBeLessThanOrEqual(2);
  // Clean, and it is the lineout that it would have been.
  expect(thenComes(m)).toMatchObject(high ? { kind: 'penalty', team: 0 } : { kind: 'lineout', team: 1 });
});
test('into touch after time the match waits for the TMO', () => { const m = suspect({ x: 33.2, late: true }), { state } = m; play(m, 0.2); for (const p of state.players) if (p.mode === 'held') p.x += 1; follow(m); expect(thenComes(m)).toMatchObject({ kind: 'penalty', team: 0 }); });
test('an offload in between is called back', () => { const m = suspect(), { state } = m, c = state.players[state.foul!.carrier], mate = state.players.find(p => p.team === 0 && p !== c)!; Object.assign(mate, { x: c.x + 3, z: c.z + 1 }); play(m, 0.3); m.step({ ...IDLE, right: true }); play(m, 0.3); expect(state.ball.holder).not.toBe(c.id); follow(m); expect(thenComes(m)).toMatchObject({ kind: 'penalty', team: 0 }); });
test.each([[true, 'penalty', 0], [false, 'scrum', 1]] as const)('and so is one that is knocked on, high %s: a %s for side %i', (high, kind, team) => {
  // The whistle for the tackle goes before the one for the hands.
  const m = suspect({ high, format: 'fifteens' }), { state } = m, mate = shirt(state, 0, 13); play(m, 0.4);
  Object.assign(state.ball, { holder: -1, last: mate.id, state: 'loose', x: 6, y: 0.8, z: -2, vx: 0, vy: 0, vz: -2 }); state.hold = null; enter(state, 'open'); state.dropped = { player: mate.id, left: 0.7, x: 6, z: 0 };
  follow(m); expect(thenComes(m)).toMatchObject(high ? { kind, team } : { kind, team, x: 6, z: 0 });
});

test.each(FORMATS)('%s: what comes of the penalty is up to them: tap, touch or posts', format => {
  for (const [what, phase] of [['tap', 'open'], ['touch', 'lineout'], ['posts', 'restart']] as const) {
    const m = suspect({ format, z: -20, x: 0 }); follow(m); playUntil(m, s => s.phase === 'penalty' && !s.next, 3); expect(choose(m.state, what), what).toBe(true);
    if (what === 'posts') { playUntil(m, s => s.phase === 'shot' && s.phaseTime > 0.5 && Math.abs(s.meter!.error) < 0.6, 9); m.step({ ...IDLE, main: true }); playUntil(m, s => s.next !== null, 9); expect(m.state.score).toEqual([3, 0]); }
    playUntil(m, s => s.phase === phase && !s.next, 14);
  }
});

test('whole matches have reviews, well apart, and they go either way', { timeout: 60_000 }, () => {
  const seen = new Set<string>(), all = [...Array.from({ length: 2 }, (_, i) => reviewsOf('fifteens', i + 1, 14)), ...Array.from({ length: 6 }, (_, i) => reviewsOf('sevens', i + 1, 14))];
  for (const { reviews, highs, minutes } of all) {
    expect(reviews.length).toBeGreaterThan(0); reviews.forEach((r, i) => { seen.add(`${r.what} ${r.upheld}`); if (i) expect(r.asked - reviews[i - 1].told).toBeGreaterThan(Math.max(tmo.apart, minutes * 60 * tmo.share)); });
    // Whatever was high has been seen, but for those who scored all the same.
    expect(highs - reviews.filter(r => r.what === 'highTackle' && r.upheld).length).toBeWithin(0, 1);
  }
  expect([...seen]).toEqual(expect.arrayContaining(['highTackle false', 'highTackle true']));
});
test('the longer the match, the further they are apart', () => expect([2, 10, 80].map(minutes => apartIn({ setup: { minutes } } as never))).toEqual([75, 75, 384]));
test.each([[33, 15], [-33, 20], [30, -45], [0, 46], [-33, -46]])('Sevens have penalties as well, and there is room for everybody at %i, %i', (x, z) => {
  for (const team of [0, 1] as const) for (const what of [null, 'tap', 'touch', 'posts'] as const) { const m = penaltyAt(x, z, team, { format: 'sevens' }); if (what && !choose(m.state, what)) continue; expect(crammed(m, 1), `${team} ${what}`).toEqual([]); }
});
test('the same match is the same with its reviews', () => { const twice = [0, 1].map(() => { const m = suspect({ more: { autoplay: true } }); play(m, 30); return digest(m.state); }); expect(twice[0]).toBe(twice[1]); });
