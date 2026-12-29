/** Whole matches without a screen: what must hold in every one of them, and what they add up to. */
import { extraMinutes } from '../sim/flow';
import { LAWS, type Format } from '../config/laws';
import { PITCH } from '../config/rules';
import { hypot } from '../core/math';
import { createMatch, IDLE } from '../sim/match';
import type { Input, Match, MatchSetup } from '../sim/types';

/** How far outside the playing area somebody may get, how fast they may run, how far they may move in one step, and how long play may go on with nothing changing. */
export const LIMITS = { outside: 3, speed: 11, step: 0.3, still: 20 } as const;
const inside = { x: PITCH.halfWidth + LIMITS.outside, z: PITCH.halfLength + PITCH.inGoal + LIMITS.outside };

export interface Tally {
  minutes: number; seconds: number; points: [number, number]; tries: [number, number]; conversions: number; attempts: number; passes: [number, number]; kicks: number; possessions: number; phases: number;
  rucks: number; kept: number; hits: number; misses: number; offloads: number; interceptions: number;
  /** Only in Fifteens. */
  lineouts: number; scrums: number; penalties: number; penaltyGoals: number; dropGoals: number; knockOns: number; heldUp: number; fifties: number;
  /** High tackles that were punished, and reviews. */
  highs: number; reviews: number;
}

/** Watches every step of a match. Throws with the seed, the time and what is wrong. */
export function watch(match: Match): () => void {
  const { state, setup } = match, { perSide } = LAWS[setup.format ?? 'sevens'], before = state.players.map(p => ({ x: p.x, z: p.z })); let score = 0, phase = state.phase, holder = -1, since = 0;
  const wrong = (what: string): never => { throw new Error(`Seed ${setup.seed}, ${state.time.toFixed(2)} s, ${state.phase}: ${what}`); };
  return () => {
    const { players, ball, events } = state, moved = events.some(e => e.type === 'setPiece'), scores = events.some(e => e.type === 'try' || e.type === 'conversion' || e.type === 'shot' || e.type === 'dropGoal');
    if (players.length !== perSide * 2 || players.filter(p => p.team === 0).length !== perSide) wrong(`not ${perSide} a side`);
    for (const p of players) {
      const was = before[p.id], step = hypot(p.x - was.x, p.z - was.z);
      if (![p.x, p.z, p.vx, p.vz, p.facing, p.tired, p.busy, p.lock].every(Number.isFinite)) wrong(`player ${p.id} is nowhere`);
      if (Math.abs(p.x) > inside.x || Math.abs(p.z) > inside.z) wrong(`player ${p.id} is at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      if (hypot(p.vx, p.vz) > LIMITS.speed) wrong(`player ${p.id} runs at ${hypot(p.vx, p.vz).toFixed(1)} m/s`);
      if (!moved && step > LIMITS.step) wrong(`player ${p.id} jumps ${step.toFixed(2)} m, ${p.mode} ${p.act}`);
      was.x = p.x; was.z = p.z;
    }
    if (![ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz].every(Number.isFinite)) wrong('the ball is nowhere');
    if ((ball.holder >= 0) !== (ball.state === 'held')) wrong(`the ball is ${ball.state} with holder ${ball.holder}`);
    if (state.score[0] + state.score[1] !== score) { if (!scores) wrong('points for nothing'); score = state.score[0] + state.score[1]; }
    // The user may take their time over a kick.
    const waits = !setup.autoplay && (match.buttons().main?.id === 'kickOff' || match.buttons().main?.id === 'convert' || match.buttons().main?.id === 'shoot' || state.phase === 'penalty');
    if (state.phase !== phase || ball.holder !== holder || waits) { phase = state.phase; holder = ball.holder; since = state.time; }
    if (state.time - since > LIMITS.still && state.phase !== 'fullTime') wrong('nothing happens any more');
    // The last play of every period takes as long as it takes, which counts for more in a short match.
    if (state.time > (setup.minutes + Math.max(0, state.half - 2) * extraMinutes(setup)) * 60 * 4 + (setup.minutes < 2 ? 120 : 0)) wrong('it never ends');
  };
}
export function checkInvariants(match: Match, thumbs?: (m: Match) => Partial<Input>): Match { const check = watch(match); while (match.state.phase !== 'fullTime') { match.step({ ...IDLE, ...thumbs?.(match) }); check(); } return match; }

/** Plays one match and counts. */
export function playSeason(setup: MatchSetup, thumbs?: (m: Match) => Partial<Input>): Tally {
  const match = createMatch(setup), { state } = match, check = watch(match);
  const t: Tally = { minutes: setup.minutes, seconds: 0, points: [0, 0], tries: [0, 0], conversions: 0, attempts: 0, passes: [0, 0], kicks: 0, possessions: 0, phases: 0, rucks: 0, kept: 0, hits: 0, misses: 0, offloads: 0, interceptions: 0, lineouts: 0, scrums: 0, penalties: 0, penaltyGoals: 0, dropGoals: 0, knockOns: 0, heldUp: 0, fifties: 0, highs: 0, reviews: 0 };
  let had = -1, rucked = -1;
  while (state.phase !== 'fullTime') {
    match.step({ ...IDLE, ...thumbs?.(match) }); check();
    if (state.phase === 'restart' || state.phase === 'try' || state.phase === 'halfTime') had = -1;
    if (state.phase === 'open' && state.ball.holder >= 0) {
      const team = state.players[state.ball.holder].team;
      if (rucked >= 0) { t.rucks++; if (rucked === team) { t.kept++; t.phases++; } rucked = -1; }
      if (team !== had) { had = team; t.possessions++; t.phases++; }
    }
    if (state.ruck) rucked = state.ruck.team;
    for (const e of state.events) switch (e.type) {
      case 'hit': t.hits++; break;
      case 'miss': t.misses++; break;
      case 'conversion': t.attempts++; if (e.good) t.conversions++; break;
      case 'setPiece': if (e.kind === 'lineout') t.lineouts++; else if (e.kind === 'scrum') t.scrums++; else if (e.kind === 'penalty') t.penalties++; break;
      case 'knockOn': t.knockOns++; break;
      case 'heldUp': t.heldUp++; break;
      case 'fiftyTwentyTwo': t.fifties++; break;
      case 'penalty': if (e.why === 'highTackle') t.highs++; break;
      case 'review': t.reviews++; break;
    }
  }
  const { stats, score } = state, sum = ([a, b]: [number, number]): number => a + b;
  return { ...t, penaltyGoals: sum(stats.penalties), dropGoals: sum(stats.dropGoals), seconds: state.time, points: [...score], tries: [...stats.tries], passes: [...stats.passes], kicks: sum(stats.kicks), offloads: sum(stats.offloads), interceptions: sum(stats.interceptions) };
}

export interface Line { name: string; value: number; min: number; max: number; share: boolean }
/** What a season without a user has to add up to. Fifteens are told for 80 minutes, however long the matches were. */
export function shapeOf(all: Tally[], format: Format = 'sevens'): Line[] {
  const n = all.length, mean = (f: (t: Tally) => number): number => all.reduce((s, t) => s + f(t), 0) / n, wins = (team: 0 | 1): number => all.filter(t => t.points[team] > t.points[1 - team]).length, decided = wins(0) + wins(1);
  const line = (name: string, value: number, min: number, max: number, share = false): Line => ({ name, value, min, max, share });
  if (format === 'fifteens') {
    const per = (f: (t: Tally) => number): number => mean(t => f(t) * 80 / t.minutes), some = (name: string, f: (t: Tally) => number, min: number, max: number): Line => line(name, per(f), min, max);
    return [
      some('points in total', t => t.points[0] + t.points[1], 35, 75), some('tries, first side', t => t.tries[0], 2, 6), some('tries, second side', t => t.tries[1], 2, 6),
      line('decided games won by the first side', wins(0) / decided, 0.4, 0.6, true), line('draws', 1 - decided / n, 0, 0.25, true),
      some('lineouts', t => t.lineouts, 12, 35), some('scrums', t => t.scrums, 5, 20), some('penalties in rucks', t => t.penalties - t.highs, 5, 25), line('reviews in ten minutes', mean(t => t.reviews * 10 / t.minutes), 1, 3.5), some('kicks in play', t => t.kicks, 25, 90),
      line('rucks kept', mean(t => t.kept) / mean(t => t.rucks), 0.85, 0.98, true), line('conversions good', mean(t => t.conversions) / mean(t => t.attempts), 0.55, 0.9, true),
      line('real time against playing time, longest', Math.max(...all.map(t => t.seconds / (t.minutes * 60))), 1, 4),
      line('phases a possession', mean(t => t.phases) / mean(t => t.possessions), 0, 99), line('tackles made', mean(t => t.hits) / mean(t => t.hits + t.misses), 0, 1, true),
      some('penalty goals', t => t.penaltyGoals, 0, 99), some('drop goals', t => t.dropGoals, 0, 99), some('knock-ons', t => t.knockOns, 0, 99), some('held up', t => t.heldUp, 0, 99), some('50:22', t => t.fifties, 0, 99), some('rucks', t => t.rucks, 0, 999), some('interceptions', t => t.interceptions, 0, 99),
    ];
  }
  return [
    line('points in total', mean(t => t.points[0] + t.points[1]), 25, 55), line('tries, first side', mean(t => t.tries[0]), 1.8, 4.5), line('tries, second side', mean(t => t.tries[1]), 1.8, 4.5),
    line('decided games won by the first side', wins(0) / decided, 0.4, 0.6, true), line('draws', 1 - decided / n, 0, 0.15, true),
    line('phases a possession', mean(t => t.phases) / mean(t => t.possessions), 1.2, 4), line('passes a team in 2 minutes', mean(t => (t.passes[0] + t.passes[1]) / t.minutes), 4, 20),
    line('conversions good', mean(t => t.conversions) / mean(t => t.attempts), 0.45, 0.8, true), line('kicks in play a match', mean(t => t.kicks), 1, 20), line('reviews in two minutes', mean(t => t.reviews * 2 / t.minutes), 0.25, 0.9),
    line('real time against playing time, longest', Math.max(...all.map(t => t.seconds / (t.minutes * 60))), 1, 4),
    line('rucks kept', mean(t => t.kept) / mean(t => t.rucks), 0, 1, true), line('tackles made', mean(t => t.hits) / mean(t => t.hits + t.misses), 0, 1, true),
    line('offloads a match', mean(t => t.offloads), 0, 99), line('interceptions a match', mean(t => t.interceptions), 0, 99),
  ];
}
/** What share of games somebody at the controls may win: the bot, who plays like an average person, and somebody who only holds the stick up. */
export const FAIR = {
  sevens: { easy: { bot: [0.75, 0.97], simple: [0.5, 0.9] }, medium: { bot: [0.45, 0.7], simple: [0.12, 0.38] }, hard: { bot: [0.22, 0.48], simple: [0.03, 0.25] }, expert: { bot: [0.08, 0.3], simple: [0, 0.15] } },
  // Few points and many draws bring everybody nearer to the middle.
  fifteens: { easy: { bot: [0.75, 0.98], simple: [0.5, 0.92] }, medium: { bot: [0.35, 0.62], simple: [0.15, 0.45] }, hard: { bot: [0.18, 0.45], simple: [0.08, 0.38] }, expert: { bot: [0.08, 0.35], simple: [0.03, 0.32] } },
} as const;
/** Share of games the user wins; a draw is half a win. */
export const winShare = (all: Tally[]): number => all.reduce((s, t) => s + (t.points[0] > t.points[1] ? 1 : t.points[0] === t.points[1] ? 0.5 : 0), 0) / all.length;
