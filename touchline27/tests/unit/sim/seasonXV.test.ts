/** Whole matches of Fifteens between two sides of the computer. The season of 200 matches is `npm run season -- --format fifteens`. */
import { expect, test } from 'vitest';
import { shapeOf } from '../../../src/dev/season';
import { seasonXV } from './driveXV';

/** Eight matches are too few to say anything about these. */
const RARE = ['conversions good', 'decided games won by the first side', 'draws'];
test('a season of Fifteens looks like rugby', { timeout: 90_000 }, () => { for (const { name, value, min, max } of shapeOf(seasonXV(8, 20), 'fifteens')) if (!RARE.includes(name)) expect(value, name).toBeWithin(min, max); });
