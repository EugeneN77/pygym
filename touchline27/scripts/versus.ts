/** Plays one country against another many times over, both by the computer. `npm run versus -- fifteens RSA WAL 50 10`: format, the two, how many matches, and minutes. */
import type { Format } from '../src/config/laws';
import type { Nation } from '../src/config/nations';
import { playSeason } from '../src/dev/season';

const [format = 'sevens', a = 'RSA', b = 'WAL', matches = '60', minutes = '14'] = process.argv.slice(2); const wins = [0, 0], points = [0, 0];
for (let seed = 1; seed <= Number(matches); seed++) {
  // They take turns at being the first side.
  const second = seed % 2, [nation, against] = (second ? [b, a] : [a, b]) as Nation[], t = playSeason({ format: format as Format, seed: seed + 900, nation, against, userKicks: seed % 4 < 2, minutes: Number(minutes), difficulty: 'medium', autoplay: true }), mine = [t.points[second], t.points[1 - second]];
  mine.forEach((p, i) => { points[i] += p; if (p > mine[1 - i]) wins[i]++; });
}
console.log(`${a} won ${wins[0]} and ${b} ${wins[1]} of ${matches} matches of ${minutes} minutes, ${(points[0] / Number(matches)).toFixed(1)} to ${(points[1] / Number(matches)).toFixed(1)}`);
