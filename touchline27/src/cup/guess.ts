/** The result of a match that nobody plays. */
import { guesses } from '../config/cups';
import type { Format } from '../config/laws';
import { country, type Nation } from '../config/nations';
import { rules } from '../config/rules';
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import type { Result } from './cup';

/** How often something happens that happens so often on average. */
function happens(rng: Rng, mean: number): number { const least = Math.exp(-mean); let n = 0; for (let p = rng.next(); p > least; p *= rng.next()) n++; return n; }

export function guess(rng: Rng, { format, minutes, decides }: { format: Format; minutes: number; decides: boolean }, a: Nation, b: Nation): Result {
  const { aMinute, most, tries: fromTries, better, widest } = guesses[format], good = guesses.converted[format], total = Math.min(most, aMinute * minutes);
  const by = clamp(country(a).points - country(b).points, -widest, widest) * better, points: [number, number] = [0, 0], tries: [number, number] = [0, 0];
  for (const i of [0, 1] as const) {
    const share = Math.exp(i ? -by : by); tries[i] = happens(rng, total / 2 * fromTries / (rules.tryPoints + rules.conversionPoints * good) * share); points[i] = tries[i] * rules.tryPoints;
    for (let t = 0; t < tries[i]; t++) if (rng.next() < good) points[i] += rules.conversionPoints;
    if (fromTries < 1) points[i] += happens(rng, total / 2 * (1 - fromTries) / rules.penaltyPoints * Math.sqrt(share)) * rules.penaltyPoints;
  }
  if (decides && points[0] === points[1]) {
    // Extra time, which the first points end.
    const i = rng.next() < 1 / (1 + Math.exp(-3 * by)) ? 0 : 1; if (fromTries < 1 && rng.next() < 0.5) points[i] += rules.penaltyPoints; else { tries[i]++; points[i] += rules.tryPoints; }
  }
  return { points, tries, won: points[0] === points[1] ? null : points[0] > points[1] ? 0 : 1 };
}
