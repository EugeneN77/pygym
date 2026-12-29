/** Plays hundreds of matches on all processor cores and says whether they look like rugby. `npm run season -- --matches 200`, and the same with `--format fifteens` */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { Format } from '../src/config/laws';
import type { Difficulty } from '../src/config/skill';
import { bot, simple } from '../src/dev/bot';
import type { Match } from '../src/sim/types';
import { FAIR, playSeason, shapeOf, winShare, type Tally } from '../src/dev/season';

const flag = (name: string, or: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const matches = Number(flag('matches', '200')), part = flag('part', ''), format = flag('format', 'sevens') as Format, LEVELS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const PLAYERS = { bot: (m: Match) => bot(m), simple } as const, WHO = ['bot', 'simple'] as const;
/** How long the matches between two sides of the computer and the games of a user are, minutes, and how many of the games there are to a match. A match of Fifteens takes three times as long to play. With half as many games, chance alone moved a share by six points. */
const { long, short, games } = format === 'fifteens' ? { long: 14, short: 5, games: 1 } : { long: 14, short: 2, games: 3 };
type Result = Record<'shape' | `${Difficulty} ${typeof WHO[number]}`, Tally[]>;

if (part) {
  const [mine, of] = part.split('/').map(Number), result = Object.fromEntries(['shape', ...LEVELS.flatMap(l => WHO.map(w => `${l} ${w}`))].map(key => [key, []])) as unknown as Result;
  for (let seed = 1 + mine; seed <= matches; seed += of) {
    const setup = { format, seed, nation: seed % 2 ? 'RSA' as const : 'NZL' as const, userKicks: seed % 4 < 2 };
    result.shape.push(playSeason({ ...setup, minutes: long, difficulty: 'medium', autoplay: true }));
    // Short games in Sevens are cheap, so there are more of them.
    for (const difficulty of LEVELS) for (const who of WHO) for (let k = 0; k < games; k++) result[`${difficulty} ${who}`].push(playSeason({ ...setup, seed: seed + k * 10007, minutes: short, difficulty, autoplay: false }, PLAYERS[who]));
  }
  process.stdout.write(JSON.stringify(result));
} else {
  const cores = Math.min(availableParallelism(), matches), started = Date.now();
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise<Result>((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), '--part', `${i}/${cores}`, '--matches', String(matches), '--format', format], { stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
    child.stdout.on('data', d => { text += d; }); child.on('close', code => { if (code === 0) done(JSON.parse(text) as Result); else fail(new Error(`Part ${i} ended with ${code}`)); });
  })));
  const all = (key: keyof Result): Tally[] => parts.flatMap(p => p[key]), show = (v: number, share: boolean): string => share ? `${(v * 100).toFixed(1)}%` : v.toFixed(2); let bad = 0;
  const row = (name: string, value: string, limits: string, ok: boolean): void => { if (!ok) bad++; console.log(`| ${name} | ${value} | ${limits} | ${ok ? 'ok' : 'OUTSIDE'} |`); };
  console.log(`${matches} matches of ${format} of ${long} minutes between two sides of the computer${format === 'fifteens' ? ', told for 80 minutes' : ''}\n\n| | | Limit | |\n| --- | --- | --- | --- |`);
  for (const { name, value, min, max, share } of shapeOf(all('shape'), format)) row(name, show(value, share), max >= 99 || share && max === 1 ? '–' : `${show(min, share)} to ${show(max, share)}`, value >= min && value <= max);
  console.log(`\n${matches * games} games of ${short} minutes each, with an average person at the controls and with somebody who only holds the stick up\n\n| Difficulty, who | Wins | Points for and against | Limit | |\n| --- | --- | --- | --- | --- |`);
  for (const who of WHO) for (const level of LEVELS) {
    const games = all(`${level} ${who}`), won = winShare(games), mean = (team: 0 | 1): string => (games.reduce((s, t) => s + t.points[team], 0) / games.length).toFixed(1);
    const [least, most] = FAIR[format][level][who]; row(`${level}, ${who === 'bot' ? 'average' : 'stick up'}`, `${show(won, true)} | ${mean(0)} to ${mean(1)}`, `${show(least, true)} to ${show(most, true)}`, won >= least && won <= most);
  }
  console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s. ${bad ? `${bad} outside the limits.` : 'Everything within the limits.'}`);
  process.exitCode = bad ? 1 : 0;
}
