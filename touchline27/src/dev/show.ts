import type { Falls } from '../anim/falls';
import { Animator, newAgent, type AgentState, type Carry } from '../anim/animator';
import type { ClipSet } from '../anim/clips';
import { MOVE_IDS, type Move, type MoveId, type MoveSet } from '../anim/moves';
import type { PlayerPack } from '../anim/playerPack';
import { timing } from '../config/timing';
import { HITS, paceAfterHit, type HitId } from '../core/hits';
import type { Grips } from '../core/holds';
import { ballInKick, launchPoint, type KickKind } from '../core/kickPath';
import { qBlend, smooth, wrapAngle } from '../core/math';

/** What one player does, told by hand. All times are seconds from the start of the show. */
export interface Actor {
  /** As they are at the start. Whoever moves by then has been doing so for a while. */
  state?: Partial<AgentState>; team?: 0 | 1; number?: number; carry?: Carry;
  /** Pace over time, straight between these. Without it a player keeps the pace that the last whole-body move left them with. */
  paces?: [at: number, speed: number][];
  plays?: [id: MoveId, at: number][];
  /** Moves that bind the player on to others, told by their places in the list: left hand, then right hand, and where on those the hands go. */
  binds?: [id: MoveId, at: number, on: number, also?: number, grips?: Grips][];
  carries?: [how: Carry, at: number][];
  /** Tackles by another of the actors, told by their place in the list. */
  hits?: [id: HitId | 'heldUp', by: number, at: number][];
  /** Takes the ball out of the air or off the turf. */
  gets?: [at: number, from: 'air' | 'turf'][];
  /** Lets the ball go: to another actor, far away to one side, or where it is. */
  gives?: [at: number, to: number | 'left' | 'right' | 'turf'][];
}

const G = 9.81, EPS = 1e-6, FRAME = 1 / 60;
/** Middle of a ball that lies on the turf, metres. */
const LIES = 0.095;
/** How far and how high kicks go, and how fast passes to nobody do, m/s. */
const FLIGHT: Record<KickKind, [ahead: number, up: number]> = { chip: [9, 9], punt: [15, 19], dropKick: [16, 14], placeKick: [21, 15] }, PASS = 11;
/** A ball that nobody threw comes from this far ahead, metres, in this time, seconds. */
const FROM_AHEAD = 8, COMES_IN = 0.8;
/** Passers look for this long before and after they let go, seconds. */
const SEES_FIRST = 0.35, SEES_AFTER = 0.25;
/** Carriers get up this long after they were hit, and tacklers sooner, seconds. */
const UP_AFTER = 1.6, UP_LATER = 0.7;
/** Once back on their feet, this long after they began to get up, tacklers walk away backwards, m/s and m/s². */
const LEAVES_AFTER = 1.7, LEAVES_AT = 1.3, LEAVES_IN = 2.5;
const isKick = (id: string): id is KickKind => (MOVE_IDS.kicking as readonly string[]).includes(id);
/** Pace at the start or end of a whole-body move, m/s. */
function paceOf({ travel, frames }: Move, end: boolean): number {
  const a = end ? frames - 3 : 0, b = a + 2;
  return Math.hypot(travel[b * 3] - travel[a * 3], travel[b * 3 + 1] - travel[a * 3 + 1]) * 30;
}

interface Tackle { on: number; by: number; id: HitId | 'heldUp'; at: number; speed: number; from: [number, number, number]; down: boolean; up: number; upAt: number; gone: number }

/** Players doing chosen moves, with what the rules will do later done by hand: tackles, passes, kicks and the ball. */
export class Show {
  animator!: Animator;
  agents: AgentState[] = [];
  time = 0;
  /** Position and rotation of the ball, if there is one. */
  readonly ball = new Float64Array(7);
  hasBall = false;
  private readonly spare = new Float64Array(7);
  private actors: Actor[] = [];
  /** The whole-body move each player is in, when it began, and where they stood. */
  private doing: ({ move: Move; at: number; x: number; z: number; heading: number } | null)[] = [];
  private tackles: Tackle[] = [];
  /** Where the ball is when each actor takes it. Found by a rehearsal in which nobody throws it: they just have it from then on. */
  private takes: { by: number; at: number; from: 'air' | 'turf'; spot: Float64Array }[] = [];
  /** A ball that nobody has: where it was let go, when, and where it goes. */
  private loose: { from: Float64Array; at: number; to: number | 'left' | 'right' | 'turf'; heading: number } | null = null;

  constructor(private readonly pack: PlayerPack, private readonly clips: ClipSet, private readonly moves: MoveSet, private readonly falls: Falls | null) {}

  /** `settle` seconds pass before the first move starts. */
  begin(actors: Actor[], settle = 1): void {
    this.takes = [];
    for (const [by, { gets = [] }] of actors.entries()) for (const [at, from] of gets) {
      this.reset(actors.map((a, i) => ({ ...a, gets: [], gives: [], carry: i === by ? 'none' : a.carry, carries: i === by ? [['both', at]] : [] })), settle);
      while (this.time < at + FRAME - EPS) this.advance(FRAME);
      const spot = new Float64Array(7); this.animator.ball(by, spot);
      if (from === 'turf') spot[1] = LIES;
      this.takes.push({ by, at, from, spot });
    }
    this.takes.sort((a, b) => a.at - b.at);
    this.reset(actors, settle);
    while (this.time < -EPS) this.advance(FRAME);
  }

  private reset(actors: Actor[], settle: number): void {
    const { moves } = this;
    this.actors = actors; this.doing = actors.map(() => null); this.tackles = []; this.loose = null; this.time = -settle; this.hasBall = false;
    this.animator = new Animator(this.clips, moves, this.pack, actors.length, 27); this.animator.setFalls(this.falls);
    this.agents = actors.map(({ state, paces, plays }) => {
      const first = plays?.[0] && moves.has(plays[0][0]) ? moves.get(plays[0][0]) : null;
      const a = newAgent({ speed: paces?.[0][1] ?? (first?.part === 'full' ? paceOf(first, false) : 0), ...state }), run = a.speed * settle;
      a.x -= Math.sin(a.heading + a.drift) * run; a.z += Math.cos(a.heading + a.drift) * run;
      return a;
    });
    actors.forEach((a, i) => this.animator.carry(i, a.carry ?? 'none'));
  }

  advance(dt: number): void {
    const { animator, agents, moves } = this, due = (at: number) => at > this.time - EPS && at < this.time + dt - EPS;
    this.actors.forEach(({ plays = [], binds = [], carries = [], hits = [], gives = [] }, i) => {
      for (const [id, at] of plays) if (due(at)) {
        animator.play(i, id);
        const move = moves.get(id), { x, z, heading } = agents[i];
        if (move.part === 'full') this.doing[i] = { move, at: this.time, x, z, heading };
      }
      for (const [id, at, on, also, grips] of binds) if (due(at)) animator.bind(i, id, on, 0, also, grips);
      for (const [how, at] of carries) if (due(at)) animator.carry(i, how);
      for (const [id, by, at] of hits) if (due(at)) {
        const a = agents[i], b = agents[by], dx = b.x - a.x, dz = b.z - a.z, c = Math.cos(a.heading), s = Math.sin(a.heading);
        animator.hit(i, by, id); this.tackles.push({ on: i, by, id, at: this.time, speed: a.speed, from: [dx * c + dz * s, dz * c - dx * s, wrapAngle(b.heading - a.heading)], down: false, up: 0, upAt: Infinity, gone: 0 });
      }
      for (const [at, to] of gives) if (due(at)) {
        const from = new Float64Array(7);
        if (animator.ball(i, from)) { this.loose = { from, at: this.time, to, heading: agents[i].heading }; animator.carry(i, 'none'); }
      }
    });
    for (const take of this.takes) if (due(take.at)) { animator.carry(take.by, 'both', this.hasBall ? this.ball : take.spot); this.loose = null; }
    this.time += dt;
    this.tackled(dt);
    agents.forEach((a, i) => {
      if (this.carried(i) || this.tackles.some(t => t.on === i || t.by === i)) return;
      const { paces } = this.actors[i];
      if (paces) {
        const n = paces.findIndex(p => p[0] > this.time), b = paces[n < 0 ? paces.length - 1 : n], p = paces[n < 0 ? paces.length - 1 : Math.max(0, n - 1)];
        const speed = b[0] > p[0] ? p[1] + (b[1] - p[1]) * Math.max(0, (this.time - p[0]) / (b[0] - p[0])) : b[1];
        a.accel = (speed - a.speed) / dt; a.speed = speed;
      }
      a.x += Math.sin(a.heading + a.drift) * a.speed * dt; a.z -= Math.cos(a.heading + a.drift) * a.speed * dt;
    });
    this.watch();
    animator.update(dt, agents);
    this.hasBall = agents.some((_, i) => animator.ball(i, this.ball) || this.kicked(i)) || this.free();
  }

  /** Everybody watches the ball except whoever has it and players locked together. Passers look at who is to get it. */
  private watch(): void {
    const { ball, agents, animator, time } = this, holder = agents.findIndex((_, i) => animator.ball(i, this.spare));
    agents.forEach((_, i) => {
      const { gives = [], binds = [] } = this.actors[i], to = gives.find(([at, whom]) => typeof whom === 'number' && time > at - SEES_FIRST && time < at + SEES_AFTER)?.[1];
      const locked = binds.length > 0 || this.tackles.some(t => t.on === i || t.by === i);
      if (typeof to === 'number') animator.look(i, agents[to].x, 1.4, agents[to].z, 1);
      else animator.look(i, ball[0], ball[1], ball[2], this.hasBall && holder !== i && !locked ? 1 : 0);
    });
  }

  /** A whole-body move carries its player over the pitch. True while one does. */
  private carried(i: number): boolean {
    const d = this.doing[i], a = this.agents[i];
    if (!d) return false;
    const over = this.time - d.at > d.move.seconds + EPS, u = Math.min(d.move.frames - 1, (this.time - d.at) * 60), f = Math.min(d.move.frames - 2, Math.floor(u)), { travel } = d.move;
    const at = (c: number) => travel[f * 3 + c] + (travel[f * 3 + 3 + c] - travel[f * 3 + c]) * (u - f), c = Math.cos(d.heading), s = Math.sin(d.heading);
    a.x = d.x + at(0) * c - at(1) * s; a.z = d.z + at(0) * s + at(1) * c; a.heading = d.heading + at(2);
    if (over) { this.doing[i] = null; a.speed = d.move.lies ? 0 : paceOf(d.move, true); a.accel = 0; }
    return !over;
  }

  /** What the rules will do later: the carrier slows down and the tackler is brought to their place. */
  private tackled(dt: number): void {
    const { agents, animator } = this;
    for (const tackle of this.tackles) {
      const { on, by, id, at, speed, from } = tackle, a = agents[on], b = agents[by], t = this.time - at, place = HITS[id as HitId] ?? HITS.hitFrontChest, w = smooth(t / timing.align), c = Math.cos(a.heading), s = Math.sin(a.heading);
      a.speed = b.speed = paceAfterHit(speed, t); a.x += s * a.speed * dt; a.z -= c * a.speed * dt; b.crouch = 0;
      const x = from[0] + (place.x - from[0]) * w, z = from[1] + (place.z - from[1]) * w, leaving = this.time - tackle.upAt - LEAVES_AFTER;
      b.x = a.x + x * c - z * s; b.z = a.z + x * s + z * c; b.heading = a.heading + from[2] + wrapAngle(place.turn - from[2]) * w;
      if (leaving > 0) {
        b.speed = Math.min(LEAVES_AT, leaving * LEAVES_IN); b.drift = Math.PI; tackle.gone += b.speed * dt;
        b.x -= Math.sin(b.heading) * tackle.gone; b.z += Math.cos(b.heading) * tackle.gone;
      }
      if (id === 'heldUp') continue;
      if (!tackle.down && t >= timing.fallAfter - EPS) {
        let far = 0; for (let u = t; u < 3; u += dt) far += paceAfterHit(speed, u + dt / 2) * dt;
        tackle.down = true;
        for (const [i, p] of [[on, a], [by, b]] as const) animator.fall(i, s * a.speed, -c * a.speed, p.x + s * far, p.z - c * far);
      }
      // The tackler has to be first on their feet, and the carrier gives them room.
      [by, on].forEach((i, n) => { if (tackle.down && tackle.up === n && animator.resting(i) && t > UP_AFTER + n * UP_LATER) { animator.getUp(i); if (n === 0) tackle.upAt = this.time; tackle.up++; } });
    }
  }

  /** The ball between hand and boot, and on its way. */
  private kicked(i: number): boolean {
    const plays = this.actors[i].plays?.filter(([id, at]) => isKick(id) && at <= this.time), last = plays?.[plays.length - 1], held = this.ball;
    if (!last) return false;
    const id = last[0] as KickKind, t = this.time - last[1], a = this.agents[i], c = Math.cos(a.heading), s = Math.sin(a.heading), { contact } = this.moves.get(id).marks;
    if (t <= contact) { if (!ballInKick(id, t, held)) return false; }
    else {
      const [x, y, z] = launchPoint(id), u = t - contact, [ahead, up] = FLIGHT[id], turn = u * 9;
      held.set([x, Math.max(0.1, y + up * u - G / 2 * u * u), z - ahead * u, Math.sin(turn / 2), 0, 0, Math.cos(turn / 2)]);
    }
    const [x, , z] = held; held[0] = a.x + x * c - z * s; held[2] = a.z + x * s + z * c;
    return true;
  }

  /** A ball that nobody has: on its way to whoever takes it next, lying about, or gone. */
  private free(): boolean {
    const { ball, loose, time } = this, next = this.takes.find(t => t.at > time - EPS);
    if (loose && (loose.to === 'turf' || typeof loose.to === 'string')) {
      const t = time - loose.at, away = loose.to === 'turf' ? 0 : (loose.to === 'left' ? -1 : 1) * PASS * t;
      ball.set(loose.from);
      if (away) { ball[0] += away * Math.cos(loose.heading); ball[2] += away * Math.sin(loose.heading); ball[1] = Math.max(0.1, ball[1] + 1.2 * t - G / 2 * t * t); }
      return true;
    }
    if (!next) return false;
    if (next.from === 'turf') { ball.set(next.spot); return true; }
    const at = loose?.at ?? next.at + FRAME - COMES_IN, whole = next.at + FRAME - at, t = time - at, u = t / whole, a = this.agents[next.by];
    if (u < 0) return false;
    const start = loose?.from ?? [next.spot[0] + Math.sin(a.heading) * FROM_AHEAD, next.spot[1] + 0.6, next.spot[2] - Math.cos(a.heading) * FROM_AHEAD];
    for (let c = 0; c < 3; c++) ball[c] = start[c] + (next.spot[c] - start[c]) * u;
    ball[1] += G / 2 * t * (whole - t);
    if (loose) qBlend(ball, 3, loose.from, 3, next.spot, 3, u); else for (let c = 3; c < 7; c++) ball[c] = next.spot[c];
    return true;
  }
}
