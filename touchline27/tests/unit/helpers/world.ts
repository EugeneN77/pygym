/** Any number of players on the pitch, moved the way the rules will do it, and what each of them does from frame to frame. */
import { Animator, newAgent, type AgentState, type Carry } from '../../../src/anim/animator';
import type { Falls } from '../../../src/anim/falls';
import type { MoveId } from '../../../src/anim/moves';
import { BONE, BONES, LEVEL_BONES } from '../../../src/anim/skeleton';
import { timing } from '../../../src/config/timing';
import { HITS, paceAfterHit, type HitId } from '../../../src/core/hits';
import { smooth } from '../../../src/core/math';
import { ALL_IDS, castFor } from '../../../src/dev/casts';
import { FILMS, filmOf } from '../../../src/dev/films';
import { Show } from '../../../src/dev/show';
import { falls } from './fall';
import { clips, DEG, moves, players } from './run';

const N = BONES.length, DT = 1 / 60;
/** Largest turn of any bone in one frame, degrees, and furthest that the hips go in one, metres, for each player. */
export class Watch {
  private last: Float32Array | null = null;
  private hips: number[][] = [];
  turn: number[] = []; turnAt: string[] = []; hop: number[] = [];
  constructor(private readonly animator: () => Animator, private readonly count: number) { this.reset(); }
  reset(): void { this.last = null; this.turn = Array(this.count).fill(0); this.turnAt = Array(this.count).fill(''); this.hop = Array(this.count).fill(0); }
  look(time: number): void {
    const a = this.animator(), { pose } = a, p = new Float32Array(3);
    if (pose.some(Number.isNaN)) throw new Error('the pose holds something that is not a number');
    for (let i = 0; i < this.count; i++) {
      if (this.last) for (const bone of LEVEL_BONES[0]) if (bone) {
        let trace = 0; const k = (i * N + bone) * 12;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[k + r * 4 + c] * this.last[k + r * 4 + c];
        const turn = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG;
        if (turn > this.turn[i]) { this.turn[i] = turn; this.turnAt[i] = `${BONES[bone].name} at ${time.toFixed(2)}`; }
      }
      a.jointWorld(i, BONE.pelvis, p);
      if (this.last) this.hop[i] = Math.max(this.hop[i], Math.hypot(p[0] - this.hips[i][0], p[1] - this.hips[i][1], p[2] - this.hips[i][2]));
      this.hips[i] = [p[0], p[1], p[2]];
    }
    this.last = pose.slice();
  }
}

/** A carrier who runs and is tackled. The tackler is number 1, and anybody else comes after. */
export class Tackled {
  readonly animator: Animator; readonly agents: AgentState[]; readonly watch: Watch;
  /** Seconds since the hit. */
  time = -1;
  private readonly joins: { i: number; id: HitId; at: number; off: [number, number] }[] = [];
  constructor(readonly id: HitId, { speed = 5, carry = 'both', physics = true, others = 0, before = 0.7 }: { speed?: number; carry?: Carry; physics?: boolean; others?: number; before?: number } = {}) {
    this.speed = speed;
    this.agents = [newAgent({ speed }), newAgent({ heading: HITS[id].turn }), ...Array.from({ length: others }, () => newAgent({ build: 1, x: 6 }))];
    this.animator = new Animator(clips, moves, players, this.agents.length, 1); this.animator.setFalls(physics ? falls as Falls : null); this.animator.carry(0, carry);
    this.watch = new Watch(() => this.animator, this.agents.length);
    this.joins.push({ i: 1, id, at: -9, off: [0, 0] });
    for (let t = 0; t < before; t += DT) this.step();
  }
  private readonly speed: number;
  step(): void {
    const hit = this.time >= 0, a = this.agents[0], v = hit ? paceAfterHit(this.speed, this.time + DT / 2) : this.speed;
    if (hit) this.time += DT;
    a.speed = v; a.x += Math.sin(a.heading) * v * DT; a.z -= Math.cos(a.heading) * v * DT;
    // Whoever tackles is brought to their place.
    for (const { i, id, at, off } of this.joins) {
      const h = HITS[id], b = this.agents[i], u = 1 - smooth((this.time - at) / timing.align);
      b.speed = v; b.heading = h.turn; b.x = a.x + h.x + off[0] * Math.sign(h.x || 1) * u; b.z = a.z + h.z + off[1] * Math.sign(h.z || 1) * u;
    }
    this.animator.update(DT, this.agents); this.watch.look(this.time);
  }
  hit(): this { this.time = 0; this.watch.reset(); this.animator.hit(0, 1, this.id); return this; }
  /** Another tackler comes in from this far off their place, metres. They have been running beside the carrier. */
  join(i: number, id: HitId, off: [number, number]): boolean {
    this.joins.push({ i, id, at: this.time, off }); return this.animator.hit(0, i, id);
  }
  /** Brings another player to where they will tackle from. */
  near(i: number, id: HitId, off: [number, number]): void { this.joins.push({ i, id, at: Infinity, off }); }
  /** Goes on until then. Both fall when the rules say so. */
  until(time: number, each?: () => void): this {
    while (this.time < time - 1e-6) {
      if (this.time < timing.fallAfter - 1e-6 && this.time + DT >= timing.fallAfter - 1e-6) { this.step(); this.fall(); } else this.step();
      each?.();
    }
    return this;
  }
  private fall(): void {
    let far = 0; for (let t = this.time; t < 3; t += DT) far += paceAfterHit(this.speed, t + DT / 2) * DT;
    const v = paceAfterHit(this.speed, this.time);
    for (const i of new Set([0, ...this.joins.filter(j => j.at < 9).map(j => j.i)])) this.animator.fall(i, 0, -v, this.agents[i].x, this.agents[i].z - far);
  }
  joint(i: number, name: string): [number, number, number] { const p = new Float32Array(3); this.animator.jointWorld(i, BONE[name], p); return [p[0], p[1], p[2]]; }
  hips(i: number): number { return this.joint(i, 'pelvis')[1]; }
  end(): void { this.animator.setFalls(null); falls.reset(); }
}

/** Plays everything that the viewer and the films show, from where they start, and returns the largest turn of any player's bones in a frame for each. */
export function everyShow(part: number, parts: number): { name: string; turn: number; at: string }[] {
  const all = [...ALL_IDS.map(id => { const cast = castFor(id as MoveId, moves); return { name: id as string, cast, from: cast.from ?? 0, to: cast.seconds + 0.7 }; }), ...FILMS.flatMap(f => filmOf(f, moves).map(s => ({ name: `${f}: ${s.label}`, cast: s.cast, from: s.from, to: s.to })))];
  return all.filter((_, k) => k % parts === part).map(({ name, cast, from, to }) => {
    const show = new Show(players, clips, moves, falls); show.begin(cast.actors);
    while (show.time < from) show.advance(DT);
    const watch = new Watch(() => show.animator, cast.actors.length); watch.look(show.time);
    while (show.time < to) { show.advance(DT); watch.look(show.time); }
    show.animator.setFalls(null); falls.reset();
    const i = watch.turn.indexOf(Math.max(...watch.turn));
    return { name, turn: watch.turn[i], at: `player ${i} ${watch.turnAt[i]}` };
  });
}
