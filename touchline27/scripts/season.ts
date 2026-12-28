/** Plays hundreds of matches on all processor cores and says whether they look like Sevens. `npm run season -- --matches 200` */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { Difficulty } from '../src/config/skill';
import { bot, simple } from '../src/dev/bot';
import type { Match } from '../src/sim/types';
import { FAIR, playSeason, shapeOf, winShare, type Tally } from '../src/dev/season';

const flag = (name: string, or: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const matches = Number(flag('matches', '200')), part = flag('part', ''), LEVELS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const PLAYERS = { bot: (m: Match) => bot(m), simple } as const, WHO = ['bot', 'simple'] as const;
type Result = Record<'shape' | `${Difficulty} ${typeof WHO[number]}`, Tally[]>;

if (part) {
  const [mine, of] = part.split('/').map(Number), result = Object.fromEntries(['shape', ...LEVELS.flatMap(l => WHO.map(w => `${l} ${w}`))].map(key => [key, []])) as unknown as Result;
  for (let seed = 1 + mine; seed <= matches; seed += of) {
    const setup = { seed, nation: seed % 2 ? 'RSA' as const : 'NZL' as const, userKicks: seed % 4 < 2 };
    result.shape.push(playSeason({ ...setup, minutes: 14, difficulty: 'medium', autoplay: true }));
    // Games of two minutes are short, so there are more of them.
    for (const difficulty of LEVELS) for (const who of WHO) for (let k = 0; k < 3; k++) result[`${difficulty} ${who}`].push(playSeason({ ...setup, seed: seed + k * 10007, minutes: 2, difficulty, autoplay: false }, PLAYERS[who]));
  }
  process.stdout.write(JSON.stringify(result));
} else {
  const cores = Math.min(availableParallelism(), matches), started = Date.now();
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise<Result>((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), '--part', `${i}/${cores}`, '--matches', String(matches)], { stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
    child.stdout.on('data', d => { text += d; }); child.on('close', code => { if (code === 0) done(JSON.parse(text) as Result); else fail(new Error(`Part ${i} ended with ${code}`)); });
  })));
  const all = (key: keyof Result): Tally[] => parts.flatMap(p => p[key]), show = (v: number, share: boolean): string => share ? `${(v * 100).toFixed(1)}%` : v.toFixed(2); let bad = 0;
  const row = (name: string, value: string, limits: string, ok: boolean): void => { if (!ok) bad++; console.log(`| ${name} | ${value} | ${limits} | ${ok ? 'ok' : 'OUTSIDE'} |`); };
  console.log(`${matches} matches of 14 minutes, both sides Medium\n\n| | | Limit | |\n| --- | --- | --- | --- |`);
  for (const { name, value, min, max, share } of shapeOf(all('shape'))) row(name, show(value, share), max >= 99 || share && max === 1 ? '–' : `${show(min, share)} to ${show(max, share)}`, value >= min && value <= max);
  console.log(`\n${matches * 3} games of 2 minutes each, with an average person at the controls and with somebody who only holds the stick up\n\n| Difficulty, who | Wins | Points for and against | Limit | |\n| --- | --- | --- | --- | --- |`);
  for (const who of WHO) for (const level of LEVELS) {
    const games = all(`${level} ${who}`), won = winShare(games), mean = (team: 0 | 1): string => (games.reduce((s, t) => s + t.points[team], 0) / games.length).toFixed(1);
    const [least, most] = FAIR[level][who]; row(`${level}, ${who === 'bot' ? 'average' : 'stick up'}`, `${show(won, true)} | ${mean(0)} to ${mean(1)}`, `${show(least, true)} to ${show(most, true)}`, won >= least && won <= most);
  }
  console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s. ${bad ? `${bad} outside the limits.` : 'Everything within the limits.'}`);
  process.exitCode = bad ? 1 : 0;
}
