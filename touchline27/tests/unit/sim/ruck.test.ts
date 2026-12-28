import { expect, test } from 'vitest';
import { timing } from '../../../src/config/timing';
import { keepChance } from '../../../src/sim/ruck';
import { ballOnGround, formed } from '../helpers/hold';
import { moves } from '../helpers/run';
import { afterRuck, ballInRuck, bindings, crowds, firstOver, commitAt, decisionTimes, digging, digsAlone, keptRucks, lostAfterTime, outOfCrowd, outOfRuck, play, rucking, ruckOnTheLine, ruckPlaces, tap, whoDigs } from './drive';

test('Secure or Steal counts once, and only within 1.48 s', () => { const m = rucking(); expect(tap(m, 'main')).toBe(true); expect(tap(m, 'main')).toBe(false); expect(commitAt(1.4)).toBe(true); expect(commitAt(1.5)).toBe(false); });
test('the button is called what it does', () => { expect(rucking().buttons().main).toEqual({ id: 'secure', enabled: true }); expect(rucking({ team: 1 }).buttons().main).toEqual({ id: 'steal', enabled: true }); });
test('it is decided from 1.62 s on, later if support is still arriving, never after 2.5 s', () => { const t = decisionTimes(200); expect(Math.min(...t)).toBeGreaterThanOrEqual(1.62); expect(Math.max(...t)).toBeLessThan(2.5); expect(new Set(t.map(x => x.toFixed(2))).size).toBeGreaterThan(2); });
test('early support, more support and a tap all help', () => { expect(keepChance(1.5, 0.5, 0.5)).toBeGreaterThan(keepChance(0.5, 0.5, 0.5)); expect(keepChance(0, 3, 1)).toBeGreaterThanOrEqual(0.1); expect(keepChance(3, 0, 0)).toBeLessThanOrEqual(0.97); });
test('kept ball adds a phase, lost ball starts again at one', () => { expect(afterRuck('kept').state.phaseCount).toBe(2); expect(afterRuck('kept').state.attacking).toBe(0); expect(afterRuck('lost').state.phaseCount).toBe(1); expect(afterRuck('lost').state.attacking).toBe(1); });
test('there is no phase limit', () => { const { state } = keptRucks(40); expect(state.phase).toBe('open'); expect(state.phaseCount).toBe(41); });
test('the scrum-half, or the nearest free player, plays the ball away', () => expect(whoDigs()).toEqual({ usual: 9, whenShirt9IsDown: 'nearest' }));
test('at most three of each side join, exactly where the moves want them, and nobody jumps there', () => {
  const r = ruckPlaces(); expect(r.joined[0]).toBeWithin(2, 3); expect(r.joined[1]).toBeWithin(1, 3); expect(r.off).toBeLessThan(0.02); expect(r.turned).toBeLessThan(0.02); expect(r.largest).toBeLessThan(0.25);
  expect(r.roles).toEqual(expect.arrayContaining(['clear', 'steal']));
});
test('a tap calls one more of them in', () => expect(ruckPlaces({ commit: true }).joined[0]).toBe(3));
test('the ball leaves the ground and the hands when the move has it so', () => {
  const { marks } = moves.get('digPass'), d = digging(); expect(marks.gather).toBeCloseTo(timing.digGather, 2); expect(marks.release).toBeCloseTo(timing.dig, 2);
  expect(d.releaseIn).toBe(timing.dig); expect(d.inHandsAfter).toBeCloseTo(timing.digGather, 1); expect(d.leavesAfter).toBeCloseTo(timing.dig, 1); expect(d.phases).toEqual(['ruck', 'open']);
});
test('the ball lies where the player on the ground lays it back', () => { const { at } = ballOnGround(formed('ruck'), 0); for (const team of [0, 1] as const) { const [x, z] = ballInRuck(team); expect(Math.hypot(x - at[0], z - at[2])).toBeLessThan(0.03); } });
test('with nobody to pass to, whoever digs runs with it', () => expect(digsAlone()).toEqual({ holder: 'digger', phase: 'open' }));
test('afterwards nobody stays bound', () => { for (const how of ['kept', 'lost'] as const) { const { players, ruck } = play(afterRuck(how), 1, { y: 0.13 }).state; for (const p of players) if (p.mode === 'bound') expect(ruck?.who).toContain(p.id); expect(players.filter(p => p.mode === 'down').length).toBeLessThan(4); } });
test('whoever fetches the ball gets round the others, from every side', () => { for (const how of ['kept', 'lost'] as const) for (const [x, z] of [[0, -3], [-0.9, -1.5], [0.5, -2.2], [2, -1], [-2.5, 0], [0, 3], [-0.4, -0.75], [0.4, -0.7], [0, -0.3]] as const) expect(outOfRuck(how, x, z), `${how} from ${x}, ${z}`).toBeLessThan(3.2); });
test('the ball gets out even when bodies stand all round it', () => { for (const how of ['kept', 'lost'] as const) expect(outOfCrowd(how)).toBeLessThan(5); });
test('after time a ball lost in a ruck does not end the half: only a stoppage does', () => { for (const ahead of [-5, 0, 5]) expect(lostAfterTime(ahead, 40), String(ahead)).toBe('open'); });
test('but a minute later the side in front only needs to win the ball', () => { expect(lostAfterTime(5, 61)).toBe('halfTime'); expect(lostAfterTime(0, 200)).toBe('open'); expect(lostAfterTime(-5, 200)).toBe('open'); });
test('a ruck on the touchline does not send whoever fetches the ball into touch', () => { for (const side of [-1, 1] as const) for (const team of [0, 1] as const) expect(ruckOnTheLine(side, team), `${side} ${team}`).toBe('open'); });
test('a defender who gets there before anybody clears them away goes for the ball, and picks it up on the spot', () => { const f = firstOver(); expect(f.role).toBe('steal'); expect(f.off).toBeLessThan(0.02); expect(f.after).toBeLessThan(0.6); expect(f.holder).toBe('stealer'); });
test('rucks do not jam: the ball is out within four seconds, and hardly anybody walks through others', { timeout: 60_000 }, () => { const c = crowds(); expect(c.rucks).toBeGreaterThan(150); expect(c.jams / c.rucks).toBeLessThan(0.02); expect(c.long / c.rucks).toBeLessThan(0.03); });
test('everybody in a ruck is told whom they hold on to, and told again when that changes', { timeout: 30_000 }, () => { const b = bindings(); expect(b.joins).toBeGreaterThan(300); expect(b.wrong).toEqual([]); });
