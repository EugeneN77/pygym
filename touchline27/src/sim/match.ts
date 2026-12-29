/** A whole match, one sixtieth of a second at a time. No graphics, no clock on the wall, and no chance that is not seeded. */
import { rules } from '../config/rules';
import { stream } from '../core/rng';
import { think } from './ai/think';
import { moveBall } from './ball';
import { buttonsOf, useButtons, useStick } from './buttons';
import { emit, enter, extraMinutes, lawsOf, onward, STEP, skillOf } from './flow';
import { stepKick } from './kicking';
import { stepAim } from './dropGoal';
import { stepDropped } from './knockOn';
import { move, separate } from './movement';
import { stepPass } from './passing';
import { stepPenalty } from './penalty';
import { lineUp, stepLines, stepRestart } from './restarts';
import { stepReview } from './review';
import { stepRuck } from './ruck';
import { stepScoring } from './scoring';
import { select } from './selection';
import { stepSetPiece } from './setPieces';
import { opponentOf, rosterOf, squadOf, usualLineup } from './squads';
import { stepLunge, stepTackle } from './tackling';
import { stepTake } from './taking';
import type { Input, Match, MatchSetup, MatchState, Phase, PlayerState, SquadPlayer, StreamName, Team } from './types';

export { endPlay, enter, STEP } from './flow';

export const IDLE: Input = Object.freeze({ x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false });

const STREAMS: StreamName[] = ['pass', 'tackle', 'ruck', 'kick', 'setPiece', 'attack', 'defence', 'review'];
/** The clock stands still in all other phases. */
const RUNS: Readonly<Record<Phase, boolean>> = {
  open: true, tackle: true, ruck: true, lineout: true, scrum: true, tap: true, penalty: false, shot: false, restart: false, try: false, conversion: false, review: false, halfTime: false, fullTime: false,
};

const playerOf = ({ build, pace, tackle, punt, goal }: SquadPlayer, shirt: number, id: number, team: Team, swift: number): PlayerState => ({
  id, team, shirt, build, pace, tackle, punt, goal, x: 0, z: 0, vx: 0, vz: 0, facing: onward(team), mode: 'free', onside: true, tired: 0,
  act: null, busy: 0, lock: 0, plant: 0, slide: 0, rise: 0, dodge: 0, dodgeX: 0, dodgeZ: 0, keeps: 1, wishX: 0, wishZ: 0, look: null, swift,
  // Not all of them in the same step.
  thinks: (id % 7) * 0.045, go: { x: 0, z: 0, vx: 0, vz: 0, pace: 0, chase: false },
});

function newState(setup: MatchSetup, squads: [SquadPlayer[], SquadPlayer[]]): MatchState {
  const first: Team = setup.userKicks ? 0 : 1, { perSide } = lawsOf({ setup }), places = usualLineup(setup.format);
  return {
    setup, time: 0, placed: 0, half: 1, clock: setup.minutes * 30, phase: 'restart', phaseTime: 0, phaseCount: 1, lastPlay: false, late: 0, attacking: first, score: [0, 0],
    players: squads.flatMap((squad, team) => squad.map((p, i) => playerOf(p, places[i], team * perSide + i, team as Team, team === 0 && !setup.autoplay ? 1 : skillOf({ setup }, team as Team).pace))),
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, holder: -1, state: 'dead', last: -1, bounces: 0, odd: stream(setup.seed, 'bounce') },
    selected: perSide - 6, chosenFor: 9, switchedFor: 9, kept: 0, power: 0, landing: null, pass: null, kick: null, take: null, called: 9, brought: false, broughtHalf: false, dropped: null, onsideIn: 0, hold: null, lunge: null, ruck: null, heldFor: 0, caught: false, turnedFor: 9, queued: null, queuedSkip: false, changes: [], scored: null, shot: null, penalty: null, foul: null, review: null, reviewed: -1, aiming: null, meter: null, kicksAt: 0, pressed: { main: false, left: false, right: false, read: false, skipL: false, skipR: false }, stickX: 0, stickY: 0, restart: null, next: { kind: 'kickOff', team: first, x: 0, z: 0, in: 0 }, setPiece: null,
    stats: { passes: [0, 0], offloads: [0, 0], tackles: [0, 0], kicks: [0, 0], interceptions: [0, 0], tries: [0, 0], conversions: [0, 0], penalties: [0, 0], dropGoals: [0, 0], conceded: [0, 0] },
    events: [], dice: Object.fromEntries(STREAMS.map(name => [name, stream(setup.seed, name)])) as MatchState['dice'],
  };
}

/** The second half, or a period of extra time. They take turns at kicking off. */
function startPeriod(state: MatchState): void {
  const half = state.half + 1, team: Team = state.setup.userKicks === (half % 2 === 1) ? 0 : 1;
  Object.assign(state, { half, clock: half === 2 ? state.setup.minutes * 30 : extraMinutes(state.setup) * 60, lastPlay: false, late: 0, phaseCount: 1, attacking: team, next: { kind: 'kickOff', team, x: 0, z: 0, in: 0 } });
  enter(state, 'restart');
}

function tick(state: MatchState): void {
  if (!RUNS[state.phase]) return;
  if (state.lastPlay) { state.late += STEP; return; }
  state.clock = Math.max(0, state.clock - STEP);
  if (state.clock < 1e-6) { state.clock = 0; state.lastPlay = true; }
}

/** While these go on, somebody can come on without anybody noticing a jump in play. */
const STANDS: Partial<Record<Phase, true>> = { restart: true, penalty: true, conversion: true, shot: true };
/** Whether reserves can come on now. The whistle for half-time blows in the middle of a tackle, so they wait for the kick-off after it. */
const stands = ({ events, phase, next, kick }: MatchState): boolean => events.some(e => e.type === 'setPiece') || !!STANDS[phase] && !next && !kick;

export function createMatch(setup: MatchSetup): Match {
  const squads: [SquadPlayer[], SquadPlayer[]] = [squadOf(setup.nation, setup.format, undefined, setup.lineup), squadOf(opponentOf(setup), setup.format)], state = newState(setup, squads);
  // In place from the first picture on. The first step says so.
  const { perSide } = lawsOf(state), bench = rosterOf(setup.nation, setup.format).filter(p => !squads[0].some(q => q.shirt === p.shirt)), gone: SquadPlayer[] = [];
  const comeOn = (): void => {
    for (const { player, on } of state.changes) {
      const off = squads[0][player], { build, pace, tackle, punt, goal } = on; Object.assign(state.players[player], { build, pace, tackle, punt, goal, tired: 0 });
      squads[0][player] = on; bench.splice(bench.indexOf(on), 1); gone.push(off); emit(state, { type: 'substitute', player, on, off });
    }
    state.changes = [];
  };
  const first = state.next!; lineUp(state, first); state.next = first; state.events.length = 0;
  return {
    setup, squads, state, bench, gone,
    get events() { return state.events; },
    // After the last whistle it goes on as well: people run out, and the ball comes down.
    step(input) {
      state.events.length = 0;
      state.time += STEP; state.phaseTime += STEP;
      if (state.phase === 'halfTime' && state.phaseTime >= rules.halfTimePause) startPeriod(state);
      state.heldFor += STEP; state.turnedFor += STEP; state.switchedFor += STEP;
      think(state, 0, skillOf(state, 0), state.dice.attack); think(state, 1, skillOf(state, 1), state.dice.defence);
      if (!setup.autoplay) { useStick(state, input); useButtons(state, input); stepLunge(state); }
      stepReview(state); stepRestart(state); stepPenalty(state); stepSetPiece(state); stepScoring(state); stepAim(state); stepRuck(state); stepKick(state); stepTake(state); stepDropped(state);
      move(state); separate(state.players, STEP); stepTackle(state, STEP); moveBall(state, STEP); stepPass(state); stepLines(state); select(state);
      tick(state); if (state.changes.length && stands(state)) comeOn();
    },
    buttons: () => buttonsOf(state),
    swap(player, shirt) {
      const on = bench.find(p => p.shirt === shirt); if (!on || state.phase === 'fullTime' || !Number.isInteger(player) || player < 0 || player >= perSide) return false;
      state.changes = [...state.changes.filter(c => c.player !== player && c.on !== on), { player, on }]; return true;
    },
    keep(player) { state.changes = state.changes.filter(c => c.player !== player); },
  };
}

/** Everything about a match in one short word. Two matches with the same digest are the same. */
export function digest(state: MatchState): string {
  const text = JSON.stringify(state); let a = 0x811c9dc5, b = 0x1234567;
  for (let i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), 0x01000193); b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995) ^ (b >>> 15); }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
