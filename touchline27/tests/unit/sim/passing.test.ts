import { expect, test } from 'vitest';
import { flightTime, pass, receiverOn } from '../../../src/sim/passing';
import { ALL_PHASES, attempts, atSpeed, caughtAt, dropped, inPhase, interceptAt, intercepted, line, lockAfter, match, passing, passToFallenReceiver, play, playUntil, queuedPass, startPass, tap, wayOf } from './drive';

test('the nearest runner on that side who is level or behind gets it', () => expect(receiverOn(line({ carrier: [0, 0], mates: [[-4, 1], [-9, 1], [5, 2]] }), 'L')).toBe(1));
test.each([['ahead of the ball', [-4, -0.5]], ['15 m away', [-15, 1]], ['only 0.85 m across', [-0.85, 2]], ['on the ground', [-4, 1, 'down']], ['on the other side', [4, 1]]] as const)(
  'no pass to someone %s', (_, mate) => expect(receiverOn(line({ carrier: [0, 0], mates: [mate] }), 'L')).toBe(-1));
test('left and right are as the passer sees them, for both teams', () => { expect(wayOf(0, 'L')).toBeLessThan(0); expect(wayOf(1, 'L')).toBeGreaterThan(0); });
test('flight takes 0.18 s plus 0.05 s a metre', () => expect(flightTime(8)).toBeCloseTo(0.58, 2));
test('it leaves the hands when the move lets go, and long is 10 m or more', () => {
  expect(startPass(4)).toMatchObject({ long: false, releaseIn: 0.12, leavesAfter: expect.closeTo(0.12, 1) }); expect(startPass(11)).toMatchObject({ long: true, releaseIn: 0.2, leavesAfter: expect.closeTo(0.2, 1) });
});
test.each([0, 6, 9])('it finds a receiver who runs at %i m/s and keeps their pace', speed => { const c = caughtAt(speed); expect(c.holder).toBe(1); expect(c.jump).toBeLessThan(0.6); expect(c.speed).toBeCloseTo(speed, 0); });
test('one more pass can be queued, not two', () => { const m = passing(); tap(m, 'right'); tap(m, 'left'); expect(m.state.queued).toBe('R'); });
test('the queued pass goes on as soon as the ball is caught', () => expect(queuedPass()).toEqual([1, 2]));
test.each([[0.10, false], [0.20, true], [0.90, true], [0.96, false]])('at %s of the flight an interception is possible: %s', (share, ok) => expect(interceptAt(share)).toBe(ok));
test('an interception turns the defender into the carrier at once', () => { const m = intercepted(); expect(m.state.attacking).toBe(1); expect(m.state.phase).toBe('open'); expect(m.state.stats.interceptions[1]).toBe(1); });
test('a missed interception locks the player out for 0.87 s', () => expect(lockAfter('read')).toBeCloseTo(0.87, 2));
test('a pass nobody can reach becomes a loose ball', () => expect(passToFallenReceiver().state.ball.state).toBe('loose'));
test('passes are counted when they leave the hands', () => { const m = passing(); expect(m.state.stats.passes).toEqual([1, 0]); play(m, 1); expect(m.state.stats.passes).toEqual([1, 0]); });
test('a pass arrives whatever the thumb does meanwhile', () => { for (const mate of [[-4, 1], [-9, 2], [-13, 3]] as const) expect(dropped(mate), String(mate)).toEqual([]); });
test('going for a pass is told as it begins, with the moment at which the hand gets there', () => { const a = attempts(); expect(a.good.told).toEqual(['intercept']); expect(a.good.off).toBeLessThan(0.05); expect(a.missed.told).toEqual(['intercept']); });
test('nobody who is offside may go for a pass', () => { const { offside } = attempts(); expect(offside.told).toEqual([]); expect(offside.got).toBe(false); });
test('a receiver runs onto the ball and on for a moment, even if the thumb has let go', () => { for (const speed of [4, 7]) { const a = atSpeed(speed); expect(a.atCatch).toBeGreaterThan(speed * 0.9); expect(a.after).toBeGreaterThan(speed * 0.8); expect(a.later).toBeLessThan(1); } });

test('a skip goes past the nearest to the next one on that side, and needs one there', () => {
  const three = line({ carrier: [0, 0], mates: [[-5, 1], [-20, 2], [-11, 2], [6, 1]] }); expect(receiverOn(three, 'L', undefined, true)).toBe(3); expect(receiverOn(three, 'R', undefined, true)).toBe(-1); expect(receiverOn(three, 'L')).toBe(1);
  // Whoever could not be passed to is not skipped either.
  expect(receiverOn(line({ carrier: [0, 0], mates: [[-5, 1, 'down'], [-11, 2], [-16, 2]] }), 'L', undefined, true)).toBe(3);
  expect(receiverOn(line({ carrier: [0, 0], mates: [[-5, 1], [-23.5, 2]] }), 'L', undefined, true)).toBe(2); expect(receiverOn(line({ carrier: [0, 0], mates: [[-5, 1], [-24.5, 2]] }), 'L', undefined, true)).toBe(-1);
});
test('a skip has the long wind-up even when it is not far, and flies as long as its way takes', () => {
  const m = match({ carrier: [0, 0], mates: [[-4, 1], [-8, 1]] }); expect(pass(m.state, 'L', false, true)).toBe(true);
  expect(m.state.events.find(e => e.type === 'pass')).toMatchObject({ to: 2, long: true, releaseIn: 0.2 }); expect(m.state.pass!.flight).toBeCloseTo(flightTime(Math.hypot(8, 1)), 5);
  playUntil(m, s => s.ball.holder === 2, 2); expect(m.state.stats.passes).toEqual([1, 0]);
});
test('the buttons for it are there whenever the user may pass, and faint with nobody to skip to', () => {
  const m = match({ carrier: [0, 0], mates: [[-5, 1], [-11, 2], [6, 1]] }); expect(m.buttons()).toMatchObject({ skipL: { id: 'skipL', enabled: true }, skipR: { id: 'skipR', enabled: false }, right: { id: 'passR', enabled: true } });
  tap(m, 'skipR'); expect(m.state.pass).toBeNull(); tap(m, 'skipL'); expect(m.state.pass).toMatchObject({ to: 2, side: 'L' });
  const theirs = match({ carrier: [0, 0], team: 1 }).buttons(); expect(theirs.skipL).toBeNull(); expect(theirs.skipR).toBeNull();
  for (const phase of ALL_PHASES) if (phase !== 'open') { const b = inPhase(phase).buttons(); expect([b.skipL, b.skipR], phase).toEqual([null, null]); }
});
test('a skip asked for while the ball is in the air follows the catch', () => {
  const m = passing(); Object.assign(m.state.players[2], { x: -4, z: 2 }); Object.assign(m.state.players[3], { x: 2, z: 3 }); tap(m, 'skipR'); tap(m, 'left');
  playUntil(m, s => s.ball.holder === 1, 2); expect(m.state.pass).toMatchObject({ by: 1, to: 3, side: 'R' }); expect(m.state.queued).toBeNull();
});
