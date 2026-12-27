/** Where hands and ball are to each other during a move. */
import { palmOf } from '../../../pipeline/moves/poseKit';
import { RigBody } from '../../../pipeline/moves/body';
import type { AgentState } from '../../../src/anim/animator';
import type { Move, MoveId } from '../../../src/anim/moves';
import { BONE } from '../../../src/anim/skeleton';
import { BALL, ballIn } from '../../../src/core/ball';
import { qmul, qrotate, type Quat } from '../../../pipeline/bvh';
import { follow, fromChest, gap3, placed } from './act';
import { body, get, moves, players, shape, type Shape, type V } from './human';
import { Run } from './run';

const turn = (s: Shape, i: number) => [...s.q.subarray(i * 4, i * 4 + 4)] as Quat;
const at = (s: Shape, i: number) => [...s.p.subarray(i * 3, i * 3 + 3)] as V;
/** Which hands hold the ball in a move. One-handed offloads use the hand on the side they go to. */
const holding = (id: string): (0 | 1)[] => (id === 'offloadL' ? [0] : id === 'offloadR' ? [1] : [1, 0]);
/** The ball as the main hand has it: position and rotation. */
export function ballOf(m: Move, s: Shape): { at: V; turn: Quat } {
  const h = holding(m.id)[0], b = h ? BONE.handR : BONE.handL, g = [...moves.grips.subarray((2 + h) * 7, (2 + h) * 7 + 7)];
  const o = qrotate(turn(s, b), g.slice(0, 3) as V), p = at(s, b);
  return { at: [p[0] + o[0], p[1] + o[1], p[2] + o[2]], turn: qmul(turn(s, b), g.slice(3) as Quat) };
}
const seen = (ball: { at: V; turn: Quat }, p: V): V => qrotate([-ball.turn[0], -ball.turn[1], -ball.turn[2], ball.turn[3]], [p[0] - ball.at[0], p[1] - ball.at[1], p[2] - ball.at[2]]);

/** Furthest the nearest fingertip of a holding hand is from the ball's skin, metres. */
export function fingertipsToBall(m: Move, t: number): number {
  const s = shape(m, t), ball = ballOf(m, s);
  return Math.max(...holding(m.id).map(h => Math.min(...['index', 'middle', 'ring'].map(f => {
    const i = BONE[`${f}3${h ? 'R' : 'L'}`], j = BONE[`${f}2${h ? 'R' : 'L'}`], bind = body.rig.bind;
    const tip = qrotate(turn(s, i), [0, 1, 2].map(c => (bind[i * 3 + c] - bind[j * 3 + c]) * 0.9) as V), p = at(s, i);
    return Math.abs(ballIn(...seen(ball, [p[0] + tip[0], p[1] + tip[1], p[2] + tip[2]])));
  }))));
}
/** Way the ball travels at that moment, one metre long. */
export function handDirection(m: Move, t: number): V {
  const a = ballOf(m, shape(m, t - 1 / 60)).at, b = ballOf(m, shape(m, t + 1 / 120)).at, d = gap3(a, b);
  return [0, 1, 2].map(c => (b[c] - a[c]) / d) as V;
}
/** When each part turns fastest, in seconds, up to just after the ball has gone. */
export function peakTimes(m: Move, arm: 'L' | 'R'): Record<string, number> {
  const parts = ['pelvis', 'spine4', `upperArm${arm}`, `hand${arm}`], best = Object.fromEntries(parts.map(p => [p, [0, 0]]));
  for (let f = 1; f / 60 <= m.marks.release + 0.1; f += 0.5) {
    const a = shape(m, (f - 0.5) / 60), b = shape(m, (f + 0.5) / 60);
    for (const p of parts) {
      const [x, y] = [turn(a, BONE[p]), turn(b, BONE[p])], speed = Math.acos(Math.min(1, Math.abs(x.reduce((s, v, i) => s + v * y[i], 0))));
      // The trunk winds up first. Only the swing towards the target counts.
      const swing = p === 'pelvis' || p === 'spine4' ? (arm === 'R' ? 1 : -1) * (qrotate(y, [0, 0, -1])[0] < qrotate(x, [0, 0, -1])[0] ? 1 : -1) > 0 : f / 60 > 0.09;
      if (swing && speed > best[p][0]) best[p] = [speed, f / 60];
    }
  }
  return Object.fromEntries(parts.map(p => [p, best[p][1]]));
}
export const ordered = (times: Record<string, number>) => Object.values(times).every((t, i, all) => i === 0 || t > all[i - 1]);
/** Height of the middle of the ball, and how far the palms of the hands that hold it are from its skin, metres. */
export const ballHeight = (m: Move, t: number): number => ballOf(m, shape(m, t)).at[1];
export function handsToBallIn(m: Move, t: number): number {
  const s = shape(m, t), ball = ballOf(m, s);
  return Math.max(...holding(m.id).map(h => Math.abs(ballIn(...seen(ball, palmOf(body, s, h).at)))));
}
/** Whether the ball is in the hands at a height between two limits. */
export function hasBall(m: Move, t: number, [low, high]: [number, number]): boolean {
  const s = shape(m, t), ball = ballOf(m, s);
  const both = [0, 1].every(h => Math.abs(ballIn(...seen(ball, palmOf(body, s, h as 0 | 1).at))) < 0.03);
  return both && ball.at[1] > low - 0.02 && ball.at[1] < high;
}

const bodies = players.builds.map((_, b) => new RigBody(players, b));
/** Plays a catch with a ball that arrives `off` metres to the side of where the move expects it, as the game does. */
export function catching(id: MoveId, height: number, { build = 3, off = 0 }: { build?: number; off?: number }) {
  const m = get(id), arrive = m.marks.catch, nominal = ballOf(m, shape(m, arrive)).at;
  const state: Partial<AgentState> = { build, speed: 0 }, r = new Run(state, 1).go(0.5);
  r.a.x = 0; r.a.z = 0; r.animator.play(0, id);
  const ball: V = [nominal[0] + off, height, nominal[2]], held = new Float64Array(7), hands: V[] = [], chest: V[] = [];
  let miss = 0;
  for (let f = 1; f <= Math.round(m.seconds * 60); f++) {
    const t = f / 60, go = Math.min(1, Math.max(0, (t - 0.08) / 0.14)), back = Math.min(1, Math.max(0, (t - arrive) / 0.15));
    r.animator.reachBall(0, ...ball, (go * go * (3 - 2 * go)) * (1 - back * back * (3 - 2 * back)));
    if (f === Math.round(arrive * 60) + 1) r.animator.carry(0, 'both', Float64Array.of(...ball, 0, 0, 0, 1));
    if (m.part === 'full') follow(m, t - 1 / 60, t, r.a);
    r.animator.update(1 / 60, [r.a]);
    const s = placed(r), palms = [0, 1].map(h => palmOf(bodies[build], s, h as 0 | 1).at);
    hands.push([0, 1, 2].map(c => (palms[0][c] + palms[1][c]) / 2) as V); chest.push(fromChest(r, hands[f - 1]));
    if (f === Math.round(arrive * 60)) miss = Math.max(...palms.map(p => Math.abs(gap3(p, ball) - BALL.width / 2)));
  }
  r.animator.ball(0, held);
  const at = Math.round(arrive * 60) - 1, close = hands.map(h => gap3(h, hands[at]) < 0.05), first = close.lastIndexOf(false, at) + 1;
  const give = Math.max(...chest.slice(at, at + 15).map(c => gap3(c, chest[at])));
  return { readyBefore: (at - first) / 60, miss, give, held };
}
/** Gathers the ball as the game does. Returns how low ball and hands come afterwards, and how far they get from the chest. */
export function gathering(id: MoveId, build: number) {
  const m = get(id), r = new Run({ build, speed: 3 }, 1).go(0.5), held = new Float64Array(7), at = Math.round(m.marks.gather * 60);
  r.animator.play(0, id);
  let ball = 9, hand = 9, away = 0;
  for (let f = 1; f <= Math.round(m.seconds * 60); f++) {
    if (f === at) r.animator.carry(0, 'both');
    follow(m, (f - 1) / 60, f / 60, r.a);
    r.animator.update(1 / 60, [r.a]);
    if (f < at + 12) continue; // the ball comes to the hands
    r.animator.ball(0, held);
    ball = Math.min(ball, held[1]);
    for (const h of [0, 1] as const) { const p = palmOf(bodies[build], placed(r), h).at; hand = Math.min(hand, p[1]); away = Math.max(away, Math.abs(ballIn(...seen({ at: [held[0], held[1], held[2]], turn: [held[3], held[4], held[5], held[6]] }, p)))); }
  }
  return { ball, hand, away };
}
