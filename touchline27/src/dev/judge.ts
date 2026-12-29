/** Plays whole matches the way the phone does and measures what a viewer would see: feet, joints, hands, ball and bodies. */
import { Animator } from '../anim/animator';
import { closest, COUNT, handGap, PART, PARTS, shapeOf, type BodyShapes } from '../anim/bodyShape';
import type { ClipSet } from '../anim/clips';
import type { Falls } from '../anim/falls';
import type { MoveSet } from '../anim/moves';
import type { PlayerPack } from '../anim/playerPack';
import { BONE, BONES, LEVEL_BONES } from '../anim/skeleton';
import { LAWS, type Format } from '../config/laws';
import { bodiesIn } from '../game/looks';
import { timing } from '../config/timing';
import { ballIn } from '../core/ball';
import { HOLDS } from '../core/holds';
import { kickTimes } from '../core/kickPath';
import { hypot, qApply } from '../core/math';
import { createDirector, CUT, type Director } from '../game/director';
import { createSession, type Session, type Snapshot } from '../game/session';
import { IDLE, STEP } from '../sim/match';
import type { Match, MatchSetup, SimEvent } from '../sim/types';
import { bot } from './bot';

/** Most that a joint should turn in one picture, degrees. The fingertips of somebody who offloads or dives over the line do nearly that in the moves themselves. */
export const JUMP_LIMIT = 50;
/** All of these are metres except for `largestJump`. */
export const LIMITS = { footSlip: 0.02, largestJump: JUMP_LIMIT, ballToHand: 0.03, bootToBall: 0.02, tacklerHands: 0.05, overlap: 0.04, ballJump: 0.12, offPlace: 0.5 } as const;
export type Measure = keyof typeof LIMITS;
/**
 * Matches are never the same twice, and somebody who is hit from two sides in the middle of a spin may be beyond a limit for a
 * picture or two. That may happen this seldom, as a share of all pictures, and never by more than this.
 */
export const SELDOM: Record<Measure, number> = { footSlip: 0, largestJump: 0.002, ballToHand: 0.002, bootToBall: 0, tacklerHands: 0.005, overlap: 0.03, ballJump: 0.002, offPlace: 0.05 };
/** Fifteens spends nearly half of a match in rucks and Sevens a quarter, with more players in each, so that bodies touch in more pictures although they do so no more often in a ruck. */
export const seldom = (of: Measure, format: Format = 'sevens'): number => of === 'overlap' && LAWS[format].full ? 0.045 : SELDOM[of];
/** Hips may end up a body's length from the place in the rules: somebody who hardly moves and is hit from behind falls that far. */
export const WORST: Record<Measure, number> = { footSlip: 0.02, largestJump: 95, ballToHand: 0.3, bootToBall: 0.02, tacklerHands: 0.55, overlap: 0.25, ballJump: 0.3, offPlace: 1.7 };
export interface Verdict extends Record<Measure, number> {
  /** Share of all pictures in which something was beyond the limit. */
  often: Record<Measure, number>;
  /** When, to whom and in what the worst of each happened. */
  where: Record<Measure, string>;
  /** Events that no move answered. */
  unhandled: string[];
}
export interface Kit { clips: ClipSet; moves: MoveSet; players: PlayerPack; falls: Falls | null; shapes: BodyShapes; /** Skin of both boots in the world, three numbers a point. */ boots(animator: Animator, agent: number): Float64Array }

const N = BONES.length, DEG = 180 / Math.PI;
/** Trunk and head, which nobody ever walks through. */
const TRUNK = [PART.head, PART.chest, PART.pelvis];
/** Seconds before and after an event in which its move has to begin, and for how long a cut counts for the next one. */
const EARLY = 0.8, LATE = 0.5, SAME_CUT = 1.2;
/** How far behind their place the hips of a tackler are who goes for the legs, metres, and for how long after the hit, seconds. */
const HIPS_BEHIND = 0.2, DIVES = 0.6;
/** Bodies may brush through each other for less than this many pictures: at that speed nobody sees it. */
const WHILE = 9;
/** A ball that has just come into the hands has this long to settle there, seconds. */
const SETTLES = 0.2;

export interface Started { player: number; move: string; at: number }
/** Writes down every move that a director begins. */
export function record(animator: Animator, now: () => number): Started[] {
  const log: Started[] = [], add = (player: number, move: string): void => { log.push({ player, move, at: now() }); }, { play, bind, hit, fall } = animator;
  animator.play = (agent, id, how) => { add(agent, id); play.call(animator, agent, id, how); };
  animator.bind = (agent, id, ...rest) => { add(agent, id); bind.call(animator, agent, id, ...rest); };
  // Nobody can tackle somebody who is on the way down already, so that tackler has done all they can.
  animator.hit = (carrier, tackler, id, at) => { add(tackler, id); return hit.call(animator, carrier, tackler, id, at); };
  animator.fall = (agent, ...rest) => { add(agent, 'fall'); return fall.call(animator, agent, ...rest); };
  return log;
}

/** The moves that answer an event, any one of them, or null if it needs none. */
function answers(e: SimEvent): { player: number; moves: RegExp } | null {
  switch (e.type) {
    case 'windUp': return { player: e.player, moves: new RegExp(`^${e.kick}$`) };
    case 'pass': return { player: e.player, moves: e.offload ? /^offload/ : e.long ? /^passLong/ : /^passShort|^offload/ };
    case 'catch': return { player: e.player, moves: /^catch/ };
    // Hands that fail have reached for it first.
    case 'intercept': case 'knockOn': return { player: e.player, moves: /^catch/ };
    // Whoever stands over the ball already has their hands on it.
    case 'gather': return { player: e.player, moves: e.how === 'dive' ? /^diveOnBall/ : /^pickUp|^stealAttempt/ };
    case 'hit': return { player: e.tackler, moves: new RegExp(`^${e.hit}$`) };
    case 'miss': return { player: e.player, moves: /^tackleMiss/ };
    case 'grounded': return { player: e.player, moves: /^fall/ };
    case 'getUp': return { player: e.player, moves: /^getUp/ };
    case 'evade': return { player: e.player, moves: new RegExp(`^${e.how}`) };
    case 'join': return { player: e.player, moves: new RegExp(`^${HOLDS[e.hold][e.slot].move}`) };
    case 'dig': return { player: e.player, moves: /^digPass/ };
    case 'try': return e.how === 'tackled' || e.how === 'given' ? null : { player: e.player, moves: e.how === 'dive' ? /^diveScore/ : /^touchDown/ };
    default: return null;
  }
}

/** One match on its way through the director, watched picture by picture. */
export class Judged {
  readonly animator: Animator; readonly director: Director; readonly session: Session; readonly log: Started[];
  readonly verdict: Verdict;
  /** Everybody has just been moved somewhere else, so nothing can be compared with the picture before. */
  cut = true;
  private before: Float32Array | null = null;
  /** How deep each pair of players was in each other in the last pictures. */
  private readonly deep: Float64Array; private readonly n: number;
  private readonly anchors: Float64Array; private readonly levels: Uint8Array; private readonly stood: Uint8Array;
  private readonly balls = new Float64Array(12); private seen = 0;
  private readonly spare = new Float64Array(7); private readonly near = new Float64Array(6);
  private readonly shapes: Float64Array[];
  private readonly asked: { event: SimEvent; player: number; moves: RegExp; at: number; slow: boolean }[] = [];
  private holder = -1; private heldFor = 0;

  constructor(private readonly kit: Kit, setup: MatchSetup, thumbs: (match: Match) => object = bot) {
    const n = this.n = bodiesIn(setup.format); this.deep = new Float64Array(n * n * WHILE); this.levels = new Uint8Array(n); this.stood = new Uint8Array(n * 2); this.shapes = Array.from({ length: n }, () => new Float64Array(COUNT * 6));
    this.animator = new Animator(kit.clips, kit.moves, kit.players, n, setup.seed); this.animator.setFalls(kit.falls);
    this.log = record(this.animator, () => this.session.match.state.time);
    this.director = createDirector(this.animator, n - 1);
    this.session = createSession({
      setup, input: () => ({ ...IDLE, ...thumbs(this.session.match) }),
      picture: { dispose() { /* nothing to let go */ }, frame: (match, was, blend, dt, events) => { this.director.update(match, was, blend, dt, events); this.watch(match, was, blend, dt, events); } },
    });
    this.anchors = new Float64Array(n * 4).fill(NaN);
    const none = <T>(value: T): Record<Measure, T> => Object.fromEntries(Object.keys(LIMITS).map(k => [k, value])) as Record<Measure, T>;
    this.verdict = { ...none(0), often: none(0), where: none(''), unhandled: [] };
  }

  /** One picture, 1/60 s after the last. One falls on the very moment at which a boot meets the ball. */
  frame(): void {
    const { state } = this.session.match, { kick } = state;
    const left = kick ? kickTimes(kick.kind).contact - kick.time + this.behind : Infinity;
    this.session.frame(left > 1e-4 && left < STEP ? left : STEP);
  }
  /** Seconds by which the last picture was behind the rules. */
  private behind = 0;

  private readonly beyond = new Set<Measure>(); private readonly times = new Map<Measure, number>(); private pictures = 0;
  /** Hears of everything beyond a limit, not only of the worst. */
  misses: ((of: Measure, value: number, where: string) => void) | null = null;
  private worst(of: Measure, value: number, where: () => string): void {
    if (value >= LIMITS[of]) { this.beyond.add(of); this.misses?.(of, value, where()); }
    if (value <= this.verdict[of]) return;
    this.verdict[of] = value; this.verdict.where[of] = `${value.toFixed(3)} at ${this.session.match.state.time.toFixed(2)} s, ${this.session.match.state.phase}: ${where()}`;
  }
  private who(i: number): string { const p = this.session.match.state.players[i] ?? { mode: 'referee', act: null }, last = this.log.findLast(l => l.player === i); return `player ${i} (${p.mode}${p.act ? ` ${p.act}` : ''}, ${this.animator.current(i) ?? 'runs'}, last ${last ? `${last.move} at ${last.at.toFixed(2)}` : 'nothing'})`; }

  private watch(match: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]): void {
    const { state } = match, { animator } = this;
    this.behind = (1 - blend) * STEP; this.cut = events.some(e => e.type === 'setPiece');
    if (this.cut) { this.before = null; this.anchors.fill(NaN); this.seen = 0; this.holder = -1; }
    if (animator.pose.some(Number.isNaN)) throw new Error(`the pose holds something that is not a number at ${state.time.toFixed(2)} s`);
    this.beyond.clear(); this.pictures++; this.watchBodies(match, before, blend); this.watchBall(match, dt); this.ask(match, events);
    for (const of of this.beyond) this.times.set(of, (this.times.get(of) ?? 0) + 1);
    for (const [of, times] of this.times) this.verdict.often[of] = times / this.pictures;
  }

  private watchBodies({ state }: Match, before: Snapshot, blend: number): void {
    const { animator, n, kit: { shapes }, director: { agents }, spare: o } = this, { pose, planted } = animator, { players, hold, ruck, setPiece } = state, was = this.before;
    for (let i = 0; i < n; i++) {
      // Whoever is drawn in more detail than before has bones that nobody has seen yet.
      const { level } = agents[i], seen = Math.max(level, this.levels[i]); this.levels[i] = level;
      if (was) for (const bone of LEVEL_BONES[seen]) if (bone) {
        const k = (i * N + bone) * 12; let trace = 0;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[k + r * 4 + c] * was[k + r * 4 + c];
        const turn = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG;
        this.worst('largestJump', turn, () => `${BONES[bone].name} of ${this.who(i)}`);
      }
      for (const [f, toe] of [BONE.toeL, BONE.toeR].entries()) {
        const k = (i * 2 + f) * 2; animator.bone(i, toe, o);
        // In the picture in which it comes down a foot is still on its way.
        const stood = this.stood[i * 2 + f]; this.stood[i * 2 + f] = planted[i * 2 + f]; if (!planted[i * 2 + f] || !stood || agents[i].level === 2 || this.lies(i)) { this.anchors[k] = NaN; continue; }
        if (Number.isNaN(this.anchors[k])) { this.anchors[k] = o[0]; this.anchors[k + 1] = o[2]; }
        this.worst('footSlip', hypot(o[0] - this.anchors[k], o[2] - this.anchors[k + 1]), () => `${f ? 'right' : 'left'} foot of ${this.who(i)}`);
      }
      animator.bone(i, BONE.pelvis, o); shapeOf(shapes, animator, i, this.shapes[i]);
      const p = players[i]; if (!p) continue; const x = before.x[i] + (p.x - before.x[i]) * blend, z = before.z[i] + (p.z - before.z[i]) * blend;
      // Tacklers throw themselves at the legs with the hips far behind the hands, and that is where the move has them.
      const dives = animator.current(i)?.endsWith('Legs') && hold !== null && i !== hold.carrier && hold.time < DIVES; this.worst('offPlace', hypot(o[0] - x, o[2] - z) - (dives ? HIPS_BEHIND : 0), () => this.who(i));
    }
    // Whoever holds on to somebody else must not be inside them anywhere. Everybody else keeps trunk and head out of others.
    const locked = (i: number): number => (hold && (i === hold.carrier || i === hold.tackler || i === hold.second) && hold.time > timing.align ? 1 : ruck && ruck.who.includes(i) && players[i].mode === 'bound' ? 2 : setPiece?.who.includes(i) ? 3 : 0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const d = (i * n + j) * WHILE; if (this.cut) this.deep.fill(0, d, d + WHILE);
      this.deep.copyWithin(d, d + 1, d + WHILE); this.deep[d + WHILE - 1] = 0;
      const one = players[i] ?? agents[i], two = players[j] ?? agents[j]; if (hypot(one.x - two.x, one.z - two.z) > 2.4) continue;
      let worst = 0, x = 0, y = 0;
      const all = locked(i) > 0 && locked(i) === locked(j), ri = shapes[animator.build(i)].radius, rj = shapes[animator.build(j)].radius;
      for (let a = 0; a < COUNT; a++) for (let b = 0; b < COUNT; b++) if (all || TRUNK.includes(a) && TRUNK.includes(b)) {
        closest(this.shapes[i], a * 6, this.shapes[j], b * 6, this.near);
        const deep = ri[a] + rj[b] - this.near[3]; if (deep > worst) { worst = deep; x = a; y = b; }
      }
      this.deep[d + WHILE - 1] = worst; let least = worst; for (let k = d; k < d + WHILE; k++) least = Math.min(least, this.deep[k]);
      this.worst('overlap', least, () => `${PARTS[x]} of ${this.who(i)} in ${PARTS[y]} of ${this.who(j)}`);
    }
    if (hold && hold.time - this.behind >= timing.align && hold.time - this.behind <= timing.fallAfter && animator.current(hold.tackler)?.startsWith('hit')) for (const h of [0, 1] as const)
      this.worst('tacklerHands', handGap(shapes, animator, hold.tackler, h, hold.carrier), () => `${h ? 'right' : 'left'} hand of ${this.who(hold.tackler)} on ${this.who(hold.carrier)}`);
    this.before = pose.slice();
  }

  private watchBall({ state }: Match, dt: number): void {
    const { balls, animator, director: { ball, holder }, spare: o, kit } = this, { kick } = state;
    // The way it goes from one picture to the next lies between those before and after.
    balls.copyWithin(0, 3); balls.set([ball[0], ball[1], ball[2]], 9); this.seen++;
    if (this.seen >= 4 && dt > STEP * 0.99) {
      const s = (k: number, c: number): number => balls[k * 3 + 3 + c] - balls[k * 3 + c], d = [0, 1, 2].map(c => s(2, c) - s(0, c)), e = [0, 1, 2].map(c => s(1, c) - s(0, c)), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      const t = dd > 1e-12 ? Math.max(0, Math.min(1, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / dd)) : 0;
      this.worst('ballJump', hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t), () => `ball ${state.ball.state}, sim holder ${state.ball.holder}, shown with ${holder}, last ${this.who(state.ball.last < 0 ? 0 : state.ball.last)}`);
    }
    if (dt < STEP * 0.99) this.seen = 0;
    this.heldFor = holder >= 0 && holder === this.holder ? this.heldFor + dt : 0; this.holder = holder;
    if (holder >= 0 && this.heldFor > SETTLES) {
      let gap = Infinity;
      for (const h of [0, 1]) {
        const { palm } = kit.shapes[animator.build(holder)], v = new Float64Array(3); animator.bone(holder, h ? BONE.handR : BONE.handL, o);
        qApply(v, 0, o, 3, palm[h * 6], palm[h * 6 + 1], palm[h * 6 + 2]);
        const q = Float64Array.of(-ball[3], -ball[4], -ball[5], ball[6]); qApply(v, 0, q, 0, v[0] + o[0] - ball[0], v[1] + o[1] - ball[1], v[2] + o[2] - ball[2]);
        gap = Math.min(gap, Math.abs(ballIn(v[0], v[1], v[2])));
      }
      this.worst('ballToHand', gap, () => `in the hands of ${this.who(holder)}`);
    }
    if (kick && Math.abs(kick.time - this.behind - kickTimes(kick.kind).contact) < 1e-4) {
      const skin = kit.boots(animator, kick.by), un = Float64Array.of(-ball[3], -ball[4], -ball[5], ball[6]), v = new Float64Array(3); let deep = -9;
      for (let i = 0; i < skin.length; i += 3) { qApply(v, 0, un, 0, skin[i] - ball[0], skin[i + 1] - ball[1], skin[i + 2] - ball[2]); deep = Math.max(deep, ballIn(v[0], v[1], v[2])); }
      this.worst('bootToBall', Math.abs(deep), () => `${kick.kind} of ${this.who(kick.by)}`);
    }
  }

  /** Nobody stands yet who has only just begun to get up out of a fall. */
  private lies(i: number): boolean { const last = this.log.findLast(l => l.player === i); return !!last?.move.startsWith('getUp') && this.session.match.state.time - last.at < 0.1; }

  private ask({ state }: Match, events: readonly SimEvent[]): void {
    const { asked, log } = this, now = state.time;
    for (const event of events) {
      if (event.type === 'setPiece') { asked.length = 0; continue; }
      // Whether a pass is caught only turns out when it gets there, and nobody catches a ball that is dead.
      if (event.type === 'catch' && (state.pass || events.some(e => e.type === 'whistle'))) continue;
      const a = answers(event); if (a) asked.push({ event, ...a, at: now, slow: this.director.agents[a.player].speed < CUT.from });
    }
    while (asked.length && now - asked[0].at > LATE) {
      const { event, player, moves, at, slow } = asked.shift()!, theirs = log.filter(l => l.player === player && l.at > at - EARLY - SAME_CUT && l.at < at + LATE);
      if (theirs.some(l => moves.test(l.move) && l.at > at - EARLY)) continue;
      // Somebody in the middle of another movement does not begin a cut as well, nor does somebody who hardly runs.
      if (event.type === 'evade' && (theirs.some(l => l.move === 'spin') || event.how === 'cut' && (theirs.length || slow)) || event.type === 'gather' && event.how === 'steal' && log.findLast(l => l.player === player && l.at <= at)?.move === 'stealAttempt') continue;
      this.verdict.unhandled.push(`${at.toFixed(2)} s: ${JSON.stringify(event)}, but ${theirs.map(l => `${l.move} at ${l.at.toFixed(2)}`).join(', ') || 'nothing'}`);
    }
  }
}

export const SETUP: MatchSetup = { seed: 1, minutes: 1, difficulty: 'medium', nation: 'RSA', userKicks: true, autoplay: false };
/** Plays a match from the first whistle to a while after the last. */
export function judgeMatch(kit: Kit, setup: MatchSetup): Verdict {
  const judged = new Judged(kit, setup), { state } = judged.session.match;
  while (state.phase !== 'fullTime' || state.phaseTime < 4) judged.frame();
  return judged.verdict;
}
/** Whatever was beyond a limit too often or by too much. */
export const misses = (v: Verdict, format?: Format): Measure[] => (Object.keys(LIMITS) as Measure[]).filter(k => v[k] >= WORST[k] || v.often[k] > seldom(k, format));
