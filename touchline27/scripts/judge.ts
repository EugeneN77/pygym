/** Plays whole matches through the director on all processor cores and says how well the picture agrees with the rules. `npm run judge -- --format fifteens --matches 24`. With `--countries` other countries meet every time, instead of South Africa and New Zealand. */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { bootsOf } from '../pipeline/moves/body';
import { createShapes } from '../src/anim/bodyShape';
import { loadClips } from '../src/anim/clips';
import { loadFalls } from '../src/anim/falls';
import { loadMoves } from '../src/anim/moves';
import { loadPlayers } from '../src/anim/playerPack';
import type { Format } from '../src/config/laws';
import { COUNTRIES } from '../src/config/nations';
import type { Difficulty } from '../src/config/skill';
import type { MatchSetup } from '../src/sim/types';
import { judgeMatch, LIMITS, misses, seldom, SETUP, WORST, type Measure, type Verdict } from '../src/dev/judge';

const flag = (name: string, or: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const matches = Number(flag('matches', '24')), minutes = Number(flag('minutes', '1')) as MatchSetup['minutes'], from = Number(flag('from', '1')), part = flag('part', ''), format = flag('format', 'sevens') as Format, LEVELS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const sides = (seed: number): Partial<MatchSetup> => { if (!process.argv.includes('--countries')) return {}; const n = COUNTRIES.length, a = seed * 37 % n, b = seed * 53 % n; return { nation: COUNTRIES[a].code, against: COUNTRIES[a === b ? (b + 1) % n : b].code }; };
interface Judgement { seed: number; difficulty: Difficulty; verdict: Verdict }
const NAMES: Record<Measure, string> = {
  footSlip: 'Feet that stand slide, m', largestJump: 'Joints turn in one picture, degrees', ballToHand: 'Carried ball from the hand, m', bootToBall: 'Boot from the ball at the kick, m',
  tacklerHands: 'Hands of the tackler from the carrier, m', overlap: 'Bodies in each other, m', ballJump: 'The ball jumps, m', offPlace: 'Hips from the place that the rules have, m',
};

if (part) {
  const file = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(`../assets/${name}.bin`, import.meta.url))).buffer;
  const players = loadPlayers(file('players')), kit = { clips: loadClips(file('clips')), moves: loadMoves(file('moves')), players, falls: await loadFalls(players), shapes: createShapes(players), boots: bootsOf(players) };
  const [mine, of] = part.split('/').map(Number), told: Judgement[] = [];
  for (let seed = from + mine; seed < from + matches; seed += of) { const difficulty = LEVELS[seed % LEVELS.length]; told.push({ seed, difficulty, verdict: judgeMatch(kit, { ...SETUP, format, seed, minutes, difficulty, ...sides(seed) }) }); }
  process.stdout.write(JSON.stringify(told));
} else {
  const cores = Math.min(availableParallelism(), matches), started = Date.now();
  const all = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise<Judgement[]>((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), ...process.argv.slice(2), '--part', `${i}/${cores}`], { stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
    child.stdout.on('data', d => { text += d; }); child.on('close', code => { if (code === 0) done(JSON.parse(text) as Judgement[]); else fail(new Error(`Part ${i} ended with ${code}`)); });
  })))).flat().sort((a, b) => a.seed - b.seed);
  let bad = 0; const share = (v: number): string => `${(v * 100).toFixed(2)}%`;
  console.log(`${matches} matches of ${format}, ${minutes} minutes each\n\n| | Limit | Beyond it, on average | in the worst match | at most | Worst | at most | |\n| --- | --- | --- | --- | --- | --- | --- | --- |`);
  for (const of of Object.keys(LIMITS) as Measure[]) {
    const often = all.map(j => j.verdict.often[of]), worst = all.reduce((a, b) => b.verdict[of] > a.verdict[of] ? b : a), ok = all.every(j => !misses(j.verdict, format).includes(of)); if (!ok) bad++;
    console.log(`| ${NAMES[of]} | ${LIMITS[of]} | ${share(often.reduce((s, v) => s + v, 0) / all.length)} | ${share(Math.max(...often))} | ${share(seldom(of, format))} | ${worst.verdict[of].toFixed(3)}, match ${worst.seed} ${worst.difficulty} | ${WORST[of]} | ${ok ? 'ok' : 'OUTSIDE'} |`);
  }
  console.log('');
  for (const { seed, difficulty, verdict } of all) {
    for (const of of misses(verdict, format)) console.log(`Match ${seed} ${difficulty}, ${of}: ${share(verdict.often[of])}, worst ${verdict.where[of]}`);
    for (const event of verdict.unhandled) { bad++; console.log(`Match ${seed} ${difficulty}, no move for ${event}`); }
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(0)} s. ${bad ? `${bad} outside the limits.` : 'Everything within the limits.'}`);
  process.exitCode = bad ? 1 : 0;
}
