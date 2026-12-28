/** Whole matches of Fifteens between two sides of the computer. The season of 200 matches is `npm run season -- --format fifteens`. */
import { expect, test } from 'vitest';
import { shapeOf } from '../../../src/dev/season';
import { seasonXV } from './driveXV';

/** Eight matches are too few to say anything about these, and amounts may be this much beyond what a whole season has to keep to. */
const RARE = ['conversions good', 'decided games won by the first side', 'draws'], CHANCE = 0.3;
test('a season of Fifteens looks like rugby', { timeout: 90_000 }, () => { for (const { name, value, min, max } of shapeOf(seasonXV(8, 20), 'fifteens')) if (!RARE.includes(name)) { const more = max > 1 ? CHANCE : 0; expect(value, name).toBeWithin(min * (1 - more), max * (1 + more)); } });
