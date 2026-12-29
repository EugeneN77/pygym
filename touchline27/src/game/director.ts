/**
 * Shows what the rules say. The rules know where everybody is and what happens next. The director gives every player the move
 * for it in time, so that boot, hands and ball meet when the rules want them to, and takes the ball from hand to hand between.
 */
import { newAgent, type AgentState, type Animator, type Carry } from '../anim/animator';
import type { MoveId } from '../anim/moves';
import { BONE } from '../anim/skeleton';
import { fullPieces, pieces } from '../config/play';
import { timing } from '../config/timing';
import { BALL } from '../core/ball';
import { HOLDS, type Slot } from '../core/holds';
import { ballInKick, kickTimes } from '../core/kickPath';
import { clamp, hypot, qApply, qAxis, qBetween, qBlend, qMul, smooth, wrapAngle } from '../core/math';
import { STEP } from '../sim/match';
import { other } from '../sim/flow';
import { lastsFor } from '../sim/setPieces';
import { ahead } from '../sim/taking';
import type { Match, MatchState, PlayerState, SimEvent } from '../sim/types';
import { CATCHES, commandFor, type Meets } from './commands';
import { createReferee, type Referee } from './referee';
import { Room } from './room';
import type { Snapshot } from './session';

export interface Director {
  /** Where everybody is drawn and how they move, for the animator. The referee comes after the players. */
  readonly agents: AgentState[];
  /** Where the referee is and which way they turn, for the camera. Null if there is none. */
  readonly official: { readonly x: number; readonly z: number; readonly faces: number } | null;
  /** The level at which the picture draws each player. Nobody is worked out more coarsely than that. */
  readonly drawn: Uint8Array;
  /** How coarsely each of them was worked out in this picture: 0, 1 or 2. */
  readonly levels: Uint8Array;
  /** The ball as drawn: its place, then its rotation. */
  readonly ball: Float64Array;
  /** Whose hands it is in, −1 for nobody's. */
  readonly holder: number;
  /** The moment that is shown, in seconds since the match began. */
  readonly time: number;
  /** Brings everybody to the moment that is `blend` of the way from `before` to now, `dt` seconds after the last one. */
  update(match: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]): void;
}

/** The turf stops a ball even if arms and all go through it, metres. */
const LIES = 0.09;
/** Seconds in which what hand and rules disagree about fades out, and in which it comes in before a catch. */
const FADE = 0.15, COMES = 0.35;
/** Seconds that speed, its changes and turning are smoothed over. */
const STEADY = { speed: 0.04, accel: 0.08, turn: 0.08 };
/** Hardest that somebody is shown to brake or turn, m/s²: it is what they lean against. */
const LEANS = 4.5;
/** Defenders this near make a carrier take both hands, metres, and it takes that much more to let go again. */
const CLOSE = 5, HOLD_ON = 1;
/** Both hands stay on a ball that has just been caught, seconds. The ball changes sides at most this often, and only for somebody clearly on the other side, metres. */
const SURE = 0.5, SIDES = { every: 1.2, clear: 1.5 };
/** Whoever is this near to a carrier gets low, metres, from and to. */
const LOW = { from: 3, full: 1.6 };
/** Where the ball is caught at the least, seen from the shoulders: metres ahead, and below from and to. */
const ARMS = { ahead: 0.3, above: 0.02, below: 0.4 };
/** Players this near to the ball are worked out in full detail, metres. */
const DETAIL = { within: 14, beyond: 17 };
/** Seconds between two cuts of the same player, how much of the run-up to the plant is left out, and the slowest pace for one, m/s. */
export const CUT = { every: 0.9, plantIn: 0.1, from: 2.5 };
/** Slower than this somebody bends down for a ball where they stand, m/s. */
const SLOW = 2;
/** Furthest that a player is drawn from their place for the hands to be at the ball, metres. */
const SHIFTS = 0.42;
/** Seconds in which a ball that somebody has put down for a try comes to rest. */
const LANDS = 0.2;
/** Passers watch the receiver until this long after they let go, seconds. */
const SEES_AFTER = 0.25;
/** How fast a pass spirals and a kick tumbles, radians a second. */
const SPIRAL = 22, TUMBLE = 11;
/** Whoever is this near celebrates with the scorer, metres. */
const WITH_SCORER = 22;
/** How much more readily than players the referee makes room. */
const GIVES_WAY = 40;
/** Seconds after the rules lay a ball down in a ruck at which whoever lies there puts it back. */
const LAYS = 0.1;

const enum Bound { None, Ruck, Steal, Scrum, Lineout }

class Directing implements Director {
  readonly agents: AgentState[]; readonly drawn: Uint8Array; readonly levels: Uint8Array; readonly ball = new Float64Array(7);
  holder = -1; time = 0;
  /** How far the picture is behind the rules, and since the last picture, seconds. */
  private lag = 0; private dt = STEP;
  private readonly n: number;

  // Per player.
  private readonly speeds: Float64Array; // x and z, smoothed, then the heading in the last picture
  private readonly shift: Float64Array; // drawn away from their place: x, z, turn
  private readonly aims: Float64Array; // the same as it should be, and in how many seconds, NaN for none
  private readonly bound: Uint8Array;
  private readonly slot: Uint8Array;
  private readonly frames: Uint16Array; // pictures since they were put where they are
  private readonly cutAt: Float64Array;
  private readonly spinning: Float64Array; // seconds into a spin, −1 for none
  private readonly mood: Float64Array; // the moment at which they begin to celebrate or mourn, Infinity for none
  private readonly glad: Uint8Array;
  private readonly reached: Float64Array; // how far their hands have gone to a ball, 0 to 1
  private readonly reachAt: Float64Array; // and where that is

  // The ball.
  private how: Carry = 'none'; private changedAt = 0; private armUntil = 0; private side: 'left' | 'right' = 'right';
  /** What the shown ball is away from the one of the rules, since when that fades, and what it is now. */
  private readonly off = new Float64Array(3); private fades = 9; private readonly away = new Float64Array(3);
  /** The rules' ball at the moment shown, and in the last picture. */
  private readonly real = new Float64Array(3); private readonly spare = new Float64Array(16);
  private laid = false; private tumbles = 0;
  /** Somebody whose hands are on the way to the ball: who, where in the move those meet, and whether they have it. */
  private taker = -1; private meets: Meets = CATCHES.chest.meets!; private takes: 'pass' | 'take' | 'dig' | 'ruck' | 'scrum' | 'lineout' | 'intercept' = 'take';
  private catchBy = 0; private started = false;
  private lastPass = { by: -1, to: -1, at: -9 };

  private readonly room: Room; private readonly yields: Uint8Array;
  private readonly referee: Referee | null; private readonly where = { x: 0, z: 0, faces: 0 };

  constructor(private readonly animator: Animator, players: number) {
    const n = this.n = players, all = animator.count; this.room = new Room(animator); this.yields = new Uint8Array(all); this.referee = all > n ? createReferee() : null;
    this.agents = Array.from({ length: n }, () => newAgent()); if (this.referee) { this.agents.push(this.referee.agent); this.yields[n] = GIVES_WAY; } this.drawn = new Uint8Array(all).fill(2); this.levels = new Uint8Array(all);
    this.speeds = new Float64Array(n * 3); this.shift = new Float64Array(n * 3); this.aims = new Float64Array(n * 4).fill(NaN);
    this.bound = new Uint8Array(n); this.slot = new Uint8Array(n); this.frames = new Uint16Array(n); this.cutAt = new Float64Array(n).fill(-9);
    this.spinning = new Float64Array(n).fill(-1); this.mood = new Float64Array(n).fill(Infinity); this.glad = new Uint8Array(n);
    this.reached = new Float64Array(n); this.reachAt = new Float64Array(n * 3);
    this.ball[6] = 1;
  }

  update({ state }: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]): void {
    if (dt <= 0) return;
    this.dt = dt; this.lag = (1 - blend) * STEP; this.time = state.time - this.lag;
    let first = 0; for (let k = 0; k < events.length; k++) if (events[k].type === 'setPiece') first = k;
    const moved = events.length > 0 && events[first].type === 'setPiece';
    if (moved) this.startAfresh();
    this.place(state, before, blend, moved);
    for (let k = first; k < events.length; k++) this.answer(state, events[k]);
    this.release(state); this.pieces(state); this.ruck(state); this.hands(state); this.moods(state); this.carries(state); this.looks(state); this.shifts();
    this.whistler(state, events, moved);
    this.room.apply(this.agents, dt); this.animator.update(dt, this.agents); for (let i = 0; i < this.levels.length; i++) this.levels[i] = this.agents[i].level ?? 0; this.room.look(this.agents, this.yielding(state), dt);
    this.show(state, before, blend, moved);
    for (let i = 0; i < this.n; i++) if (this.frames[i] < 9999) this.frames[i]++;
  }

  /** Everybody has been put somewhere else. Nothing that went on before does any more. */
  private startAfresh(): void {
    for (let i = 0; i < this.agents.length; i++) this.animator.reset(i); this.room.clear();
    this.shift.fill(0); this.aims.fill(NaN); this.bound.fill(0); this.frames.fill(0); this.spinning.fill(-1); this.mood.fill(Infinity); this.cutAt.fill(-9);
    this.holder = -1; this.how = 'none'; this.fades = 9; this.laid = false; this.taker = -1; this.reached.fill(0); this.lastPass.by = this.lastPass.to = -1;
  }

  /** Puts everybody where they are at the moment shown, with the speed that the pictures really show. */
  private place({ players, ball }: MatchState, before: Snapshot, blend: number, moved: boolean): void {
    const { agents, speeds, dt, spinning } = this, turn = this.animator.moves.get('spin'), follow = 1 - Math.exp(-dt / STEADY.speed);
    for (let i = 0; i < this.n; i++) {
      const p = players[i], a = agents[i], k = i * 3, heading = before.facing[i] + wrapAngle(p.facing - before.facing[i]) * blend;
      const vx = moved ? 0 : (p.x - before.x[i]) / STEP, vz = moved ? 0 : (p.z - before.z[i]) / STEP;
      a.x = before.x[i] + (p.x - before.x[i]) * blend; a.z = before.z[i] + (p.z - before.z[i]) * blend;
      if (moved) { speeds[k] = speeds[k + 1] = 0; speeds[k + 2] = heading; a.speed = a.accel = a.turnRate = a.drift = 0; }
      speeds[k] += (vx - speeds[k]) * follow; speeds[k + 1] += (vz - speeds[k + 1]) * follow;
      const speed = hypot(speeds[k], speeds[k + 1]), rate = wrapAngle(heading - speeds[k + 2]) / dt; speeds[k + 2] = heading;
      a.accel += ((speed - a.speed) / dt - a.accel) * (1 - Math.exp(-dt / STEADY.accel)); a.turnRate += (rate - a.turnRate) * (1 - Math.exp(-dt / STEADY.turn));
      // Nobody leans further than this lets them.
      const pull = hypot(a.accel, speed * a.turnRate), most = pull > LEANS ? LEANS / pull : 1; a.accel *= most; a.turnRate *= most;
      a.speed = speed; a.drift = speed > 0.3 ? wrapAngle(Math.atan2(speeds[k], -speeds[k + 1]) - heading) : 0;
      a.heading = heading; a.build = p.build; a.tired = p.tired;
      if (spinning[i] >= 0) {
        spinning[i] += dt; const f = Math.min(turn.frames - 1, spinning[i] * 60), g = Math.min(turn.frames - 2, Math.floor(f)), { travel } = turn;
        if (this.animator.current(i) !== 'spin' && spinning[i] > dt || spinning[i] >= turn.seconds) { a.heading += this.turned(i); this.unspin(i); } else a.heading += travel[g * 3 + 2] + (travel[g * 3 + 5] - travel[g * 3 + 2]) * (f - g);
      }
      this.detail(i, ball);
    }
  }
  /** How finely somebody is worked out. */
  private detail(i: number, ball: MatchState['ball']): void { const a = this.agents[i], far = hypot(a.x - ball.x, a.z - ball.z); a.level = Math.min(far < DETAIL.within ? 0 : far > DETAIL.beyond ? 1 : a.level, this.drawn[i]) as 0 | 1 | 2; }

  /** The referee follows what the players do in the picture, and watches the ball. */
  get official(): Director['official'] { const { referee } = this; if (!referee) return null; const { where } = this; where.x = referee.agent.x; where.z = referee.agent.z; where.faces = referee.faces; return where; }
  private whistler(state: MatchState, events: readonly SimEvent[], moved: boolean): void {
    const { referee, n, ball, dt } = this; if (!referee) return;
    referee.update(state, events, dt, this.agents, moved); this.detail(n, state.ball);
    if (referee.signal) this.animator.play(n, referee.signal);
    this.animator.look(n, ball[0], ball[1], ball[2], 1);
  }

  /** How far the spin has turned somebody until now. */
  private turned(i: number): number { const { travel, frames } = this.animator.moves.get('spin'); return wrapAngle(travel[Math.min(frames - 1, Math.floor(this.spinning[i] * 60)) * 3 + 2]); }
  /** Ends a spin. Whoever is stopped in the middle of it turns back to where they face bit by bit. */
  private unspin(i: number): void {
    if (this.spinning[i] < 0) return;
    const turn = this.turned(i); this.agents[i].heading -= turn; this.shift[i * 3 + 2] += turn; this.spinning[i] = -1;
  }

  /** Who can make room for others: everybody on their own feet, and whoever gets up. */
  private yielding({ players, kick }: MatchState): Uint8Array {
    for (const p of players) this.yields[p.id] = p.mode === 'free' || p.mode === 'busy' && kick?.by !== p.id || p.mode === 'down' && p.busy <= p.rise && !this.animator.resting(p.id) ? 2 : 0;
    return this.yields;
  }

  /** Starts a move that has been going on for `age` seconds at the moment shown. */
  private play(i: number, id: MoveId, age: number, mirror?: boolean): void { this.animator.play(i, id, { at: age - this.dt, mirror }); }
  private mark(id: MoveId, name: string): number { return this.animator.moves.get(id).marks[name]; }
  /** Whether a movement of the whole body goes on. */
  private busy(i: number): boolean { const id = this.animator.current(i); return id !== null && this.animator.moves.get(id).part === 'full'; }
  /** Whether somebody is to the right of where a player faces. */
  private rightOf(i: number, x: number, z: number): boolean { const a = this.agents[i]; return (x - a.x) * Math.cos(a.heading) + (z - a.z) * Math.sin(a.heading) > 0; }

  // Events

  private answer(state: MatchState, e: SimEvent): void {
    const { animator, agents } = this, { players } = state;
    switch (e.type) {
      case 'hit': { this.free(e.tackler); this.free(e.carrier); this.hit(state, e); return; }
      case 'grounded': { const p = players[e.player]; animator.fall(e.player, p.vx, p.vz, e.x, e.z); return; }
      case 'getUp': this.free(e.player); animator.getUp(e.player, e.in + this.lag); return;
      case 'join': this.join(state, e.player, HOLDS[e.hold][e.slot], e.hold === 'steal' ? Bound.Steal : Bound.Ruck, e.slot, e.on, e.also); return;
      case 'bind': if (this.bound[e.player] === Bound.Ruck) { const s: Slot = HOLDS.ruck[this.slot[e.player]]; animator.rebind(e.player, e.on, s.also === undefined ? e.on : e.also, s.grips); } return;
      case 'conversion': case 'shot': case 'dropGoal': this.cheer(state, players[e.player].team, e.good, e.player); return;
      case 'whistle': if (e.why === 'fullTime' && state.score[0] !== state.score[1]) this.cheer(state, state.score[0] > state.score[1] ? 0 : 1, true, -1); return;
      // Hands that failed, and whoever gave the penalty away.
      case 'knockOn': case 'penalty': this.cheer(state, players[e.player].team, false, e.player); return;
      case 'heldUp': this.cheer(state, other(players[e.player].team), true, -1); return;
      case 'fiftyTwentyTwo': this.cheer(state, e.team, true, -1); return;
      case 'launch': case 'turnover': case 'setPiece': case 'contest': return;
    }
    const i = e.player, a = agents[i], to = e.type === 'pass' || e.type === 'dig' ? players[e.to] : null, right = to !== null && this.rightOf(i, to.x, to.z), c = commandFor(e, right, a.speed < SLOW);
    if (!c) { if (e.type === 'try') this.scored(state, i); return; }
    switch (e.type) {
      case 'windUp': this.play(i, c.move, state.kick ? state.kick.time - this.lag : 0); return;
      case 'pass': this.play(i, c.move, this.mark(c.move, c.mark!) - (state.pass?.by === i ? state.pass.wait : 0) - this.lag); this.lastPass = { by: i, to: e.to, at: Infinity }; return;
      case 'dig': this.play(i, c.move, this.mark(c.move, c.mark!) - e.releaseIn - this.lag, right); this.lastPass = { by: i, to: e.to, at: Infinity }; return;
      case 'catch': this.expect(i, state.pass ? 'pass' : 'take', c.meets!); this.catchBy = c.move === 'catchChest' ? 0 : c.move === 'catchOverhead' ? 1 : c.move === 'catchLow' ? 2 : 3; return;
      case 'intercept': this.play(i, c.move, this.mark(c.move, c.mark!) - e.in - this.lag); this.reachOut(i, 'intercept', c.meets!); return;
      case 'gather':
        this.expect(i, state.take?.player === i ? 'take' : state.setPiece ? 'scrum' : 'ruck', c.meets!); this.started = true;
        // Whoever has their hands on it already only has to take it.
        if (animator.current(i) !== c.move || this.bound[i] !== Bound.Steal) this.play(i, c.move, this.mark(c.move, c.mark!) - e.in - this.lag);
        this.bound[i] = Bound.None; return;
      case 'miss': this.play(i, c.move, 0); return;
      case 'evade': this.evade(state, i, e.how, c.move, e.side); return;
      case 'try': this.play(i, c.move, this.mark(c.move, c.mark!) - e.in - this.lag); this.scored(state, i); return;
    }
  }

  private evade(state: MatchState, i: number, how: Extract<SimEvent, { type: 'evade' }>['how'], move: MoveId, side: 'L' | 'R'): void {
    if (how === 'cut') {
      if (state.players[i].dodge <= 0 && (this.busy(i) || this.time - this.cutAt[i] < CUT.every || this.agents[i].speed < CUT.from)) return;
      this.cutAt[i] = this.time; this.play(i, move, this.mark(move, 'plant') - CUT.plantIn); return;
    }
    // Somebody who spins is past the next one as well.
    if (this.spinning[i] >= 0) return;
    this.cutAt[i] = this.time;
    if (how === 'fend' && this.holder === i) { this.side = side === 'L' ? 'right' : 'left'; this.carry(i, this.side); this.armUntil = this.time + this.animator.moves.get(move).seconds; }
    this.play(i, move, how === 'sidestep' ? this.mark(move, 'plant') - CUT.plantIn : 0);
    if (how === 'spin') this.spinning[i] = 0;
  }

  private hit(state: MatchState, e: Extract<SimEvent, { type: 'hit' }>): void {
    const { hold, pass } = state, age = hold ? hold.time - (e.tackler === hold.second ? hold.joined : 0) - this.lag : -this.lag;
    this.animator.hit(e.carrier, e.tackler, e.hit, age - this.dt, e.high); this.unspin(e.carrier);
    // Arms that have begun to pass go on with it over the fall.
    if (pass && pass.by === e.carrier && pass.wait > 0) { const id = this.rightOf(e.carrier, state.players[pass.to].x, state.players[pass.to].z) ? 'offloadR' : 'offloadL'; this.play(e.carrier, id, this.mark(id, 'release') - pass.wait - this.lag); }
  }

  // Rucks, scrums and lineouts

  private free(i: number): void { this.bound[i] = Bound.None; }
  private join(state: MatchState, i: number, s: Slot, kind: Bound, n: number, on: number, also: number): void {
    const { animator } = this, r = state.ruck, place = kind === Bound.Steal ? HOLDS.ruck.length : n, age = r && r.since[place] >= 0 ? r.time - r.since[place] - this.lag : 0;
    this.bound[i] = kind; this.slot[i] = n;
    if (kind === Bound.Steal) this.play(i, 'stealAttempt', age); else animator.bind(i, s.move as MoveId, on, age - this.dt, s.also === undefined ? on : also, s.grips, s.role === 'bindR');
    animator.keep(i);
  }
  /** Whoever the rules have let go of a ruck does so. */
  private release({ players }: MatchState): void {
    for (let i = 0; i < this.n; i++) {
      const kind = this.bound[i]; if (kind === Bound.None || players[i].mode === 'bound') continue;
      // Jumpers and lifters come down first.
      const id = this.animator.current(i); if (kind === Bound.Lineout && (id === 'lineoutJump' || id === 'lineoutLift')) continue;
      this.bound[i] = Bound.None; this.animator.stop(i);
    }
  }

  /** What everybody in a set piece does, by the time that has passed. */
  private pieces(state: MatchState): void {
    const { animator } = this, piece = state.setPiece;
    if (state.phase === 'tap' && this.holder >= 0) {
      const from = pieces.tap - TAPS, age = state.phaseTime - this.lag - from; if (age >= 0 && animator.current(this.holder) !== 'tapAndGo') this.play(this.holder, 'tapAndGo', age);
    }
    if (!piece) return;
    const t = piece.time - this.lag, scrum = piece.kind === 'scrum', { feeds, throws: thrown, caught } = piece.contest ? fullPieces : pieces;
    piece.who.forEach((i, n) => {
      // They have to be drawn once before anybody can take hold of them.
      if (this.frames[i] < 1) return;
      const s: Slot = HOLDS[piece.places][n], on = s.on === undefined ? -1 : piece.who[s.on], also = s.also === undefined ? on : piece.who[s.also], doing = animator.current(i);
      if (scrum) {
        const drives = t >= feeds, move = !drives ? s.move as MoveId : s.move === 'packBind' ? 'packDrive' : 'scrumDrive';
        if (doing !== move && this.slot[i] !== (drives ? 200 : 100)) { animator.bind(i, move, on, t - (drives ? feeds : 0) - this.dt, also, s.grips); this.bound[i] = Bound.Scrum; this.slot[i] = drives ? 200 : 100; }
        return;
      }
      if (this.bound[i] === Bound.Lineout) return;
      const jumps = caught - this.mark('lineoutJump', 'catch'), throws = thrown - this.mark('lineoutThrow', 'release');
      if (n === 0) { if (t >= throws) { this.play(i, 'lineoutThrow', t - throws); this.bound[i] = Bound.Lineout; } return; }
      if (s.move !== 'lineoutJump' && s.move !== 'lineoutLift' || t < jumps) return;
      if (on < 0) this.play(i, s.move, t - jumps); else animator.bind(i, s.move, on, t - jumps - this.dt, also, s.grips);
      this.bound[i] = Bound.Lineout;
    });
  }

  /** Whoever was tackled with the ball lays it back. */
  private ruck({ ruck: r, players }: MatchState): void {
    if (!r) { this.laid = false; return; }
    const { animator } = this, i = r.tackled, p = players[i];
    if (p.mode !== 'down') return;
    const placing = animator.current(i) === 'presentBall';
    if (!placing && !this.laid && this.holder === i && r.digs < 0 && r.time > LAYS && animator.resting(i)) this.play(i, 'presentBall', 0);
    if (placing || this.laid && animator.current(i) === null) this.aim(i, 0, 0, wrapAngle((r.team === 0 ? 0 : Math.PI) - p.facing), 0.1);
  }

  // Ball and hands

  /** Somebody's hands are about to go to the ball. */
  private expect(i: number, takes: Directing['takes'], meets: Meets): void { this.taker = i; this.takes = takes; this.meets = meets; this.started = false; }
  private reachOut(i: number, takes: Directing['takes'], meets: Meets): void { this.expect(i, takes, meets); this.started = true; }
  /** Seconds until the taker has the ball, or NaN if nothing comes of it. */
  private left({ pass, take, ruck, setPiece }: MatchState): number {
    const i = this.taker;
    switch (this.takes) {
      case 'pass': case 'intercept': return pass && pass.wait <= 0 && (this.takes === 'intercept' || pass.to === i) ? pass.flight - pass.time + this.lag : NaN;
      case 'take': return take?.player === i ? take.in + this.lag : NaN;
      case 'ruck': return ruck && ruck.digger === i && ruck.digs >= 0 ? timing.pickUp - ruck.digs + this.lag : NaN;
      case 'scrum': return setPiece ? lastsFor(setPiece) - setPiece.time + this.lag : NaN;
      default: return NaN;
    }
  }

  private hands(state: MatchState): void {
    const { players, ball } = state, { animator, agents, spare: at } = this, i = this.taker; let want = 0;
    this.comes = 0;
    if (i >= 0) {
      const left = this.left(state), p = players[i];
      if (Number.isNaN(left)) { if (this.takes === 'pass' && state.pass && state.pass.wait > 0) return; this.taker = -1; }
      else {
        const able = p.mode === 'free' || p.mode === 'busy' && p.act !== 'tackle' && p.act !== 'kick', a = agents[i];
        if (this.takes === 'pass' && !this.started && able && left <= timing.catch) { this.play(i, 'catchChest', timing.catch - left); this.started = true; }
        if (this.takes === 'take' && !this.started) { const move = CATCH_BY[this.catchBy]; this.play(i, move, this.mark(move, 'catch') - left); this.started = true; }
        if (able) {
          // Where hands and ball will meet if they go on as they do now, and where the rules' ball will be then.
          const c = Math.cos(a.heading), s = Math.sin(a.heading); let [right, up, back] = this.meets;
          if (this.meets === CATCHES.chest.meets) {
            // Whoever leans forward has to take it further ahead, or there would be no room for the arms.
            let ahead = 0, high = 0; const { joint } = this;
            for (let h = 0; h < 2; h++) { animator.jointWorld(i, h ? BONE.upperArmR : BONE.upperArmL, joint); ahead += (-(joint[0] - a.x) * s + (joint[2] - a.z) * c) / 2; high += joint[1] / 2; }
            back = Math.min(back, ahead - ARMS.ahead); up = clamp(up, high - ARMS.below, high - ARMS.above);
          }
          const x = right * c - back * s, z = right * s + back * c, vx = this.speeds[i * 3], vz = this.speeds[i * 3 + 1];
          this.landing(state, left, at);
          const hx = a.x + this.shift[i * 3] + vx * left + x, hz = a.z + this.shift[i * 3 + 1] + vz * left + z;
          if (this.takes === 'intercept') { at[3] = ball.x; at[4] = ball.y; at[5] = ball.z; }
          else {
            if (this.takes !== 'pass' && at[1] < 0.5) {
              // A ball on the turf stays where it is. The body goes to it.
              const dx = at[0] - (a.x + vx * left + x), dz = at[2] - (a.z + vz * left + z), far = hypot(dx, dz) || 1, k = Math.min(1, SHIFTS / far); this.aim(i, dx * k, dz * k, 0, left);
            }
            at[3] = hx; at[4] = up; at[5] = hz; const most = this.takes === 'pass' ? Math.min(COMES, state.pass!.flight) : COMES;
            this.comes = smooth(1 - left / most); this.to[0] = at[3] - at[0]; this.to[1] = at[4] - at[1]; this.to[2] = at[5] - at[2];
          }
          const reach = hypot(at[3] - a.x - this.shift[i * 3], at[5] - a.z - this.shift[i * 3 + 1]);
          want = this.takes === 'intercept' ? smooth((1.6 - reach) / 0.6) : smooth((0.24 - left) / 0.2);
          this.reachAt[i * 3] = at[3]; this.reachAt[i * 3 + 1] = at[4]; this.reachAt[i * 3 + 2] = at[5];
        }
      }
    }
    // Arms let go of where they reached bit by bit, moving on with the body.
    const { reached, reachAt, speeds } = this;
    for (let j = 0; j < this.n; j++) {
      const to = j === i ? want : 0, was = reached[j]; if (to === 0 && was === 0) continue;
      if (to === 0) { reachAt[j * 3] += speeds[j * 3] * this.dt; reachAt[j * 3 + 2] += speeds[j * 3 + 1] * this.dt; }
      reached[j] = to > was ? Math.min(to, was + this.dt / 0.1) : Math.max(to, was - this.dt / 0.15);
      animator.reachBall(j, reachAt[j * 3], reachAt[j * 3 + 1], reachAt[j * 3 + 2], smooth(reached[j]));
    }
  }
  /** How far the shown ball is on its way from the rules' ball to the hands, 0 to 1, and how far those are from it. */
  private comes = 0; private readonly to = new Float64Array(3);

  private readonly joint = new Float32Array(3);
  /** Where the rules' ball will be in so many seconds. */
  private landing({ ball, pass, setPiece }: MatchState, left: number, out: Float64Array): void {
    if (pass) { out[0] = pass.toX; out[1] = 1.15; out[2] = pass.toZ; return; }
    if (setPiece) { out[0] = ball.x; out[1] = 0.1; out[2] = ball.z; return; }
    const then = ahead(ball, left - this.lag); out[0] = then.x; out[1] = Math.max(0.1, then.y); out[2] = then.z;
  }

  private carry(i: number, how: Carry, from?: Float64Array): void { this.animator.carry(i, how, from); this.how = how; this.changedAt = this.time; }

  /** Who has the ball at the moment shown, and in which arm. */
  private carries(state: MatchState): void {
    const { players, ball, kick, pass, ruck } = state, was = this.holder; let now = ball.holder;
    // The rules are up to a step ahead.
    if (pass && pass.wait <= 0 && pass.time - this.lag < -1e-9 && now < 0) now = pass.by;
    // Nobody ever has one in their hands that stands on the tee.
    const drop = kick ? kickTimes(kick.kind).drop : 0;
    if (kick && (drop === undefined || kick.time - this.lag >= drop) && (now === kick.by || now < 0)) now = -1;
    else if (kick && !kick.launched) now = kick.by;
    // Laid back in a ruck it is nobody's until somebody fetches it.
    if (ruck && now === ruck.tackled) {
      const lays = this.animator.current(now) === 'presentBall';
      if (lays && this.laysFor(now) || ruck.digs >= 0) this.laid = true;
      if (this.laid) now = -1;
    }
    if (now !== was) {
      if (was >= 0) { this.animator.carry(was, 'none'); this.fades = 0; this.dropped = true; if (this.lastPass.by === was) this.lastPass.at = this.time; }
      if (now >= 0) { this.carry(now, 'both', this.frames[now] > 0 && was < 0 ? this.ball : undefined); this.armUntil = this.time + SURE; if (this.taker === now) this.taker = -1; }
      this.holder = now; if (now < 0) this.how = 'none';
      return;
    }
    if (now < 0 || this.time < this.armUntil) return;
    const p = players[now]; if (p.mode !== 'free' || this.busy(now)) return;
    const want = this.arm(state, p); if (want !== this.how) this.carry(now, want);
  }
  private dropped = false;
  /** Whether a player who lays the ball back has got to where they let go of it. */
  private laying = 0;
  private laysFor(i: number): boolean { if (this.layer !== i) { this.layer = i; this.laying = 0; } this.laying += this.dt; return this.laying >= this.mark('presentBall', 'place'); }
  private layer = -1;

  /** Both hands with somebody close or a pass to come, else the arm away from the nearest defender. */
  private arm({ players, pass, kick, phase }: MatchState, p: PlayerState): Carry {
    let least = Infinity, foe = p; for (const q of players) if (q.team !== p.team && q.mode !== 'down') { const far = hypot(q.x - p.x, q.z - p.z); if (far < least) { least = far; foe = q; } }
    if (pass || kick || phase !== 'open' && phase !== 'tackle' || this.agents[p.id].speed < SLOW && least < 2 * CLOSE || least < (this.how === 'both' ? CLOSE + HOLD_ON : CLOSE)) return 'both';
    const a = this.agents[p.id], right = (foe.x - a.x) * Math.cos(a.heading) + (foe.z - a.z) * Math.sin(a.heading);
    if (Math.abs(right) > SIDES.clear && (this.how === 'both' || this.time - this.changedAt > SIDES.every)) this.side = right > 0 ? 'left' : 'right';
    return this.side;
  }

  // Everything else about them

  private moods(state: MatchState): void {
    for (let i = 0; i < this.n; i++) {
      if (this.time < this.mood[i]) continue;
      const p = state.players[i]; this.mood[i] = Infinity;
      if (p.mode === 'down') { this.mood[i] = this.time + 0.3; continue; } if (this.busy(i)) { if (this.animator.current(i) === 'diveScore') { this.animator.getUp(i); } continue; }
      const runs = this.agents[i].speed > 1, one = i % 2 === 0, id = !this.glad[i] ? (runs || one ? 'dejected1' : 'dejected2') : this.holder === i ? 'celebrate1' : !runs ? 'celebrate3' : one ? 'celebrate1' : 'celebrate2';
      // The ball goes up in one hand.
      if (this.holder === i) { this.carry(i, 'right'); this.armUntil = this.time + this.animator.moves.get(id).seconds; }
      this.play(i, id, 0);
    }
  }
  /** One side is glad and the other is not, everybody in their own time. */
  private cheer({ players }: MatchState, team: 0 | 1, good: boolean, only: number): void {
    for (const p of players) { if (only >= 0 && p.id !== only) continue; this.glad[p.id] = Number((p.team === team) === good); this.mood[p.id] = this.time + 0.25 + (p.id * 7 % 11) * 0.07; }
  }
  private scored(state: MatchState, i: number): void {
    const { players } = state, s = players[i];
    for (const p of players) { this.glad[p.id] = Number(p.team === s.team); this.mood[p.id] = p.id === i ? this.time + 1.4 : p.team !== s.team || hypot(p.x - s.x, p.z - s.z) < WITH_SCORER ? this.time + 0.5 + (p.id * 7 % 11) * 0.09 : Infinity; }
  }

  /** Where they look, and how low they are. */
  private looks(state: MatchState): void {
    const { players, ruck, setPiece } = state, { agents, animator, ball, holder } = this, carrier = holder >= 0 ? agents[holder] : null;
    for (let i = 0; i < this.n; i++) {
      const p = players[i], a = agents[i]; let low = 0;
      if (p.mode === 'held' || p.mode === 'down' || this.bound[i] !== Bound.None) animator.look(i, ball[0], ball[1], ball[2], 0);
      else if (this.lastPass.by === i && this.time < this.lastPass.at + SEES_AFTER) { const q = agents[this.lastPass.to]; animator.look(i, q.x, 1.4, q.z, 1); }
      else if (i === holder) { const q = this.threat(state, p); if (q) animator.look(i, agents[q.id].x, 1.4, agents[q.id].z, 0.7); else animator.look(i, a.x, 1.4, a.z, 0); }
      else animator.look(i, ball[0], ball[1], ball[2], 1);
      if (p.mode === 'free' && carrier && p.team !== players[holder].team) low = smooth((LOW.from - hypot(a.x - carrier.x, a.z - carrier.z)) / (LOW.from - LOW.full));
      if (ruck && ruck.digger === i && ruck.digs < 0 && a.speed < 0.5) low = 0.8;
      if (setPiece?.kind === 'scrum' && p.mode === 'free' && a.speed < 0.5 && hypot(a.x - setPiece.x, a.z - setPiece.z) < 3) low = 0.6;
      a.crouch += clamp(low - a.crouch, -4 * this.dt, 4 * this.dt);
    }
  }
  /** The defender whom a carrier has to mind most, of those in front of them. */
  private threat({ players }: MatchState, p: PlayerState): PlayerState | null {
    let best: PlayerState | null = null, least = 15; const s = Math.sin(p.facing), c = Math.cos(p.facing);
    for (const q of players) { if (q.team === p.team || q.mode === 'down') continue; const dx = q.x - p.x, dz = q.z - p.z, far = hypot(dx, dz), ahead = dx * s - dz * c; if (ahead > -1 && far < least) { least = far; best = q; } }
    return best;
  }

  /** From now on a player should be drawn so far from their place, in so many seconds. */
  private aim(i: number, x: number, z: number, turn: number, left: number): void { const k = i * 4; this.aims[k] = x; this.aims[k + 1] = z; this.aims[k + 2] = turn; this.aims[k + 3] = left; }
  /** Moves everybody who is not drawn at their place there or back. */
  private shifts(): void {
    const { shift, aims, agents, dt } = this;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3, m = i * 4, on = !Number.isNaN(aims[m]), share = on ? Math.min(1, dt / Math.max(dt, aims[m + 3])) : 1 - Math.exp(-dt / 0.2);
      for (let c = 0; c < 3; c++) { const to = on ? aims[m + c] : 0, most = (c === 2 ? 5 : 2.5) * dt; shift[k + c] += clamp((to - shift[k + c]) * share, -most, most); }
      aims[m] = NaN; const a = agents[i]; a.x += shift[k]; a.z += shift[k + 1]; a.heading += shift[k + 2];
    }
  }

  // The ball in the picture

  private show(state: MatchState, before: Snapshot, blend: number, moved: boolean): void {
    const { ball, real, off, away, to, spare: v, dt, holder } = this, { kick, phase, shot } = state, b = state.ball, kind = kick ? kick.kind : b.state === 'tee' ? 'placeKick' : null, wasX = real[0], wasY = real[1], wasZ = real[2];
    let path = false;
    if (kind && holder < 0) {
      const t = kick ? kick.time - this.lag : 0, { contact, drop } = kickTimes(kind), a = this.agents[kick ? kick.by : shot!.kicker];
      if (t <= contact + 1e-9 && ballInKick(kind, drop === undefined ? clamp(t, 0, contact) : Math.min(t, contact), v)) {
        const c = Math.cos(a.heading), s = Math.sin(a.heading), x = v[0], z = v[2]; path = true;
        real[0] = a.x + x * c - z * s; real[1] = v[1]; real[2] = a.z + x * s + z * c;
        // The tee stays where it is, and the kicker comes to it.
        if (drop === undefined && shot) { real[0] = shot.x; real[2] = shot.z; if (!kick) this.tumbles = 9; }
        qAxis(v, 8, 0, 1, 0, -a.heading); qMul(v, 8, v, 8, v, 3);
      }
    }
    // The boot has just sent it off.
    const sent = this.struck && !path; this.struck = path;
    if (sent) { real[0] = b.x - b.vx * this.lag; real[1] = b.y - b.vy * this.lag; real[2] = b.z - b.vz * this.lag; }
    else if (!path) { real[0] = before.ball[0] + (b.x - before.ball[0]) * blend; real[1] = before.ball[1] + (b.y - before.ball[1]) * blend; real[2] = before.ball[2] + (b.z - before.ball[2]) * blend; if (moved || b.state === 'dead' && !b.vx && !b.vy && !b.vz) { real[0] = b.x; real[1] = b.y; real[2] = b.z; } }
    if (holder >= 0) { this.animator.ball(holder, ball); ball[1] = Math.max(ball[1], LIES); for (let c = 0; c < 3; c++) away[c] = ball[c] - real[c]; this.fades = 9; this.tumbles = 0; return; }
    if (moved) { away.fill(0); off.fill(0); this.fades = 9; }
    if (sent) { off[0] = ball[0] + b.vx * dt - real[0]; off[1] = ball[1] + b.vy * dt - real[1]; off[2] = ball[2] + b.vz * dt - real[2]; this.fades = 0; }
    if (this.dropped) {
      // It leaves the hands with the speed of the pass, goes on as they threw it in a lineout, or stays where they put it.
      const { pass } = state, on = pass && pass.wait <= 0 ? dt / pass.flight : 0, way = state.setPiece ? 1 : 0;
      off[0] = ball[0] - real[0] + way * (real[0] - wasX) + (pass ? on * (pass.toX - pass.fromX) : 0); off[1] = ball[1] - real[1] + way * (real[1] - wasY); off[2] = ball[2] - real[2] + way * (real[2] - wasZ) + (pass ? on * (pass.toZ - pass.fromZ) : 0);
      this.fades = 0; this.dropped = false;
    }
    else if (this.comes === 0 && this.came > 0) { off.set(away); this.fades = 0; }
    this.came = this.comes; this.fades += dt;
    // A ball that is dead stays where it was put down.
    const lies = phase === 'try' || state.review?.what === 'grounding', keep = lies ? 1 : 1 - smooth(this.fades / FADE), w = this.comes;
    for (let c = 0; c < 3; c++) { away[c] = off[c] * keep * (1 - w) + to[c] * w; ball[c] = real[c] + away[c]; }
    // One that was held above the turf still comes down.
    if (lies && this.fades > 0) { away[1] = off[1] * (1 - smooth(this.fades / LANDS)); ball[1] = real[1] + away[1]; }
    this.turnBall(state, path, dt);
  }
  private came = 0; private struck = false;

  /** Turns a ball that nobody holds: a pass spirals about its long axis, a kick tumbles end over end, and on the turf it rolls until it lies. */
  private turnBall({ ball: b, pass, setPiece }: MatchState, dropped: boolean, dt: number): void {
    const { ball, spare: v } = this, speed = hypot(b.vx, b.vy, b.vz), flat = hypot(b.vx, b.vz);
    if (dropped) { this.tumbles += dt; qBlend(ball, 3, ball, 3, v, 8, smooth(this.tumbles / 0.12)); return; }
    qApply(v, 0, ball, 3, 0, 1, 0);
    if (pass || setPiece?.kind === 'lineout') {
      if (speed > 1) { const sign = v[0] * b.vx + v[1] * b.vy + v[2] * b.vz < 0 ? -1 / speed : 1 / speed; qBetween(v, 4, v[0], v[1], v[2], b.vx * sign, b.vy * sign, b.vz * sign); v[8] = v[9] = v[10] = 0; v[11] = 1; qBlend(v, 4, v, 8, v, 4, 1 - Math.exp(-dt / 0.05)); qMul(ball, 3, v, 4, ball, 3); }
      qApply(v, 0, ball, 3, 0, 1, 0); qAxis(v, 4, v[0], v[1], v[2], SPIRAL * dt); qMul(ball, 3, v, 4, ball, 3); return;
    }
    if (flat > 0.3) { const rate = b.y > 0.35 ? TUMBLE : Math.min(TUMBLE, flat / 0.12); qAxis(v, 4, b.vz / flat, 0, -b.vx / flat, rate * dt); qMul(ball, 3, v, 4, ball, 3); }
    else {
      // It comes to lie on its side.
      const out = hypot(v[0], v[2]); if (out > 1e-3 && Math.abs(v[1]) > 1e-3) { qBetween(v, 4, v[0], v[1], v[2], v[0] / out, 0, v[2] / out); v[8] = v[9] = v[10] = 0; v[11] = 1; qBlend(v, 4, v, 8, v, 4, 1 - Math.exp(-dt / 0.12)); qMul(ball, 3, v, 4, ball, 3); }
    }
    qApply(v, 0, ball, 3, 0, 1, 0); ball[1] = Math.max(ball[1], hypot(v[1] * BALL.length / 2, Math.sqrt(1 - Math.min(1, v[1] * v[1])) * BALL.width / 2));
  }
}
/** Seconds of a quick tap before the player sets off. */
const TAPS = 0.5;
const CATCH_BY = [CATCHES.chest.move, CATCHES.overhead.move, CATCHES.low.move, CATCHES.jump.move] as const;

/** `players` of the bodies play. If there is one more, that is the referee. */
export const createDirector = (animator: Animator, players = animator.count): Director => new Directing(animator, players);
