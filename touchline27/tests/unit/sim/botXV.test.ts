/** The average person at the controls of a match of Fifteens, and somebody who hits everything. */
import { expect, test } from 'vitest';
import { checkInvariants } from '../../../src/dev/season';
import { bot, masher, wholeMatch } from './drive';
import { afterBoot, botAtPenalty, botGames } from './driveXV';

test('twenty matches of Fifteens keep every invariant', { timeout: 60_000 }, () => { for (let seed = 1; seed <= 20; seed++) checkInvariants(...wholeMatch(seed, seed % 2 ? bot : masher, 'fifteens')); });
test('the bot taps in scrums and lineouts, about as well as people do', { timeout: 60_000 }, () => { const { pieces, taps, well } = botGames(); expect(pieces).toBeGreaterThan(8); expect(taps / pieces).toBeGreaterThan(0.85); expect(well / taps).toBeGreaterThan(0.85); });
test('the bot chooses at penalties and shoots at goal', () => { const { chosen, soon, shots, good } = botAtPenalty(20); expect(chosen).toBe(20); expect(soon).toBeLessThan(4); expect(shots).toBeWithin(6, 18); expect(good / shots).toBeWithin(0.4, 1); });
test('the bot drops for goal when three points win it', () => { expect(afterBoot({ behind: 2 })).toBeGreaterThan(0.6); expect(afterBoot({ behind: 5 })).toBe(0); });
