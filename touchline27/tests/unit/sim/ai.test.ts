import { expect, test } from 'vitest';
import { afterTime, decision, deepestSupport, defence, earliestPass, fiveMetresOut, fullMatch, kickShare, offloadShare, open, openGrass, pinnedInOwn22, playersNearBall, rates, reached, receives, runDown, scrambled, support, twoOnOne, underAKick } from './drive';

test('support runs behind the ball on both sides', () => { const s = support(open(3)); expect(s.ahead).toBe(0); expect(s.left).toBeGreaterThanOrEqual(1); expect(s.right).toBeGreaterThanOrEqual(1); });
test('defenders form a line that moves up together, with one sweeper', () => { const d = defence(open(3)); expect(d.lineDepth).toBeLessThan(3); expect(d.sweepers).toBe(1); expect(d.widestGap).toBeLessThan(13); });
test('out of any disorder they are in line again before the first of them gets there', () => { for (let seed = 1; seed <= 12; seed++) { const d = defence(scrambled(seed)); expect(d.lineDepth).toBeLessThan(6.5); expect(d.widestGap).toBeLessThan(24); } }); // From up to 15 m apart. One gap is where the first of them left it.
test.each([['easy', 790], ['medium', 540], ['hard', 415], ['expert', 290]] as const)('%s waits %i ms before the first pass', (difficulty, ms) => expect(earliestPass({ difficulty })).toBeGreaterThanOrEqual(ms / 1000 - 0.02));
test('a runner with open grass runs, one about to be caught passes', () => { expect(decision(openGrass)).toBe('run'); expect(decision(twoOnOne)).toBe('pass'); });
test('opponents kick when stuck deep, not on the try line', () => { expect(kickShare(pinnedInOwn22)).toBeWithin(0.1, 0.6); expect(kickShare(fiveMetresOut)).toBeLessThan(0.02); });
test('some tackles are beaten by an offload, most are not', () => expect(offloadShare()).toBeWithin(0.1, 0.5));
test('under a high kick somebody is there, and two chase it', () => { const k = underAKick(); expect(k.caught).toBeGreaterThan(0.8); expect(k.chasers).toBeWithin(1, 4); });
test('harder opponents convert more', { timeout: 30_000 }, () => { const all = rates('conversion'); expect(all).toEqual([...all].sort((a, b) => a - b)); expect(all[0]).toBeGreaterThan(0.4); });
test('nobody chases like a swarm', () => expect(playersNearBall(fullMatch(4))).toBeLessThan(4.5)); // average within 5 m in open play
test('the user\'s own player is left alone, the others are not', () => { const m = open(3, { autoplay: false }), { players, selected } = m.state; expect(players[selected].wishX ** 2 + players[selected].wishZ ** 2).toBe(0); expect(players.filter(p => Math.hypot(p.vx, p.vz) > 1).length).toBeGreaterThan(6); });
test('whoever runs beside the carrier or right behind them goes for them, and mostly brings them down', () => { for (const [x, z] of [[1.8, 0], [-1.8, 0.5], [0.6, 1.9], [0, 2.4]] as const) expect(runDown(x, z), `from ${x}, ${z}`).toBeGreaterThan(0.7); });
test.each([[0, 8], [2.5, 8], [-2.5, 8], [4, 12], [-4, 12], [5, 20]])('a lone defender %d m aside and %d m ahead gets to a carrier who comes at full speed', (x, z) => expect(reached(x, z, false)).toBeGreaterThan(0.95));
test.each([[0, 10], [2, 14], [-3, 14]])('and to most of those who veer off, from %d m aside and %d m ahead', (x, z) => expect(reached(x, z, true)).toBeGreaterThan(0.7));
test('with time up, the side in front puts the ball into touch and the side behind plays on', () => { expect(afterTime(3)).toBeGreaterThan(0.8); expect(afterTime(-3)).toBeLessThan(0.2); expect(afterTime(0, 1)).toBeGreaterThan(0.8); });
test('a draw is played on for a while, and then they settle for it', () => { expect(afterTime(0)).toBeLessThan(0.2); expect(afterTime(0, 2, 50)).toBeGreaterThan(0.8); });
test('support stays on the pitch behind a carrier who runs back into their own in-goal', () => expect(deepestSupport()).toBeLessThan(57));
test.each([['up', 0, 1], ['down', 0, -1], ['left', -1, 0], ['right', 1, 0], ['not at all', 0, 0]])('teammates take a kick-off when the user pushes the stick %s', (_, x, y) => expect(receives(x, y)).toBeGreaterThan(0.9));
