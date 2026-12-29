/** Films reviews of real matches, and shows them as the TMO does. */
import { Vector3 } from 'three';
import { Animator } from '../../../src/anim/animator';
import { BONE } from '../../../src/anim/skeleton';
import type { Format } from '../../../src/config/laws';
import { bodiesIn } from '../../../src/game/looks';
import { stadium } from '../../../src/config/stadium';
import type { Question, Subject } from '../../../src/config/tmo';
import { hypot } from '../../../src/core/math';
import { bot } from '../../../src/dev/bot';
import { createDirector } from '../../../src/game/director';
import { createReplay, type Replay } from '../../../src/game/replay';
import { createSession } from '../../../src/game/session';
import { createMatchCamera, type CameraMode } from '../../../src/render/matchCamera';
import { createMatch, IDLE, STEP } from '../../../src/sim/match';
import type { MatchSetup, MatchState, Review, SimEvent } from '../../../src/sim/types';
import { planStadium } from '../../../src/world/stadiumPlan';
import { falls } from './fall';
import { clips, moves, players } from './run';

export const plan = planStadium(1, stadium);
const setup = (format: Format, seed: number): MatchSetup => ({ seed, format, minutes: format === 'sevens' ? 2 : 10, difficulty: 'medium', nation: 'RSA', userKicks: seed % 2 === 1, autoplay: false });
export interface Found { format: Format; seed: number; at: number; what: Subject; upheld: boolean }
/** Goes through matches of an average person from that seed on until there are so many reviews of the kind. */
export function reviewsIn(format: Format, from: number, wanted: Partial<Record<Question, number>>, seconds = 9999): Found[] {
  const left = { ...wanted }, out: Found[] = [];
  for (let seed = from; Object.values(left).some(n => n > 0) && seed < from + 400; seed++) {
    const m = createMatch(setup(format, seed)), { state } = m;
    while (state.phase !== 'fullTime' && state.time < seconds) { m.step({ ...IDLE, ...bot(m) }); for (const e of m.events) if (e.type === 'review' && (left[e.what] ?? 0) > 0) { left[e.what]!--; out.push({ format, seed, at: state.time, what: e.what, upheld: state.review!.upheld }); } }
  }
  return out;
}

export interface Shown { t: number; shot: 0 | 1; time: number; frozen: boolean; eye: Vector3; target: Vector3; fov: number }
export interface Told { mode: CameraMode; eye: Vector3; target: Vector3; fov: number; phase: string; told: boolean; time: number; cut: boolean; people: [number, number][]; referee: [number, number, number]; signal: string | null }
/** A review, or a try: what it is about, and when it was. */
type About = Pick<Review, 'player' | 'other' | 'at' | 'upheld' | 'team'> & { what: Subject };
export interface Filmed { found: Found; review: About; replay: Replay; shown: Shown[]; told: Told[]; asked: number; decided: number }
/** Plays one of them again as the phone shows it, from a few seconds before, until play goes on. */
export function filmReview(found: Found): Filmed {
  const count = bodiesIn(found.format), animator = new Animator(clips, moves, players, count, found.seed); animator.setFalls(falls);
  const director = createDirector(animator, count - 1), replay = createReplay(plan, count), camera = createMatchCamera(plan), shown: Shown[] = [], told: Told[] = []; let review: Review | null = null, asked = -1, decided = -1, over = false, cut = false, signal: string | null = null;
  const { play } = animator; animator.play = (agent, id, at) => { if (agent === count - 1) signal = id; return play.call(animator, agent, id, at); };
  const session = createSession({
    setup: setup(found.format, found.seed), input: () => ({ ...IDLE, ...bot(session.match) }),
    picture: { dispose() { /* nothing to let go */ }, frame(match, was, blend, dt, events) {
      const { state } = match; if (state.time < found.at - 5) return; signal = null;
      if (state.review) { review ??= state.review; if (asked < 0) asked = state.time; }
      const on = replay.show(state, blend), { now } = replay; if (on) shown.push({ t: state.time, shot: now.shot, time: now.time, frozen: now.frozen, eye: replay.camera.eye.clone(), target: replay.camera.target.clone(), fov: replay.camera.fov });
      camera.official = director.official; const mode = camera.mode; camera.update(state, events, dt); if (events.some((e: SimEvent) => e.type === 'verdict')) decided = state.time; cut = mode !== camera.mode;
      director.update(match, was, blend, dt, events); if (decided < 0) replay.keep(state, director.time, animator, director.levels, director.ball, events.some((e: SimEvent) => e.type === 'setPiece'));
      if (review) told.push({ mode: camera.mode, eye: camera.eye.clone(), target: camera.target.clone(), fov: camera.fov, phase: state.phase, told: decided >= 0, time: state.time, cut, people: state.players.map((_, i) => [director.agents[i].x, director.agents[i].z]), referee: [director.agents[count - 1].x, director.agents[count - 1].z, director.agents[count - 1].heading], signal });
      over = decided >= 0 && events.some((e: SimEvent) => e.type === 'setPiece');
    } },
  });
  const { state } = session.match as { state: MatchState }; while (!over && state.time < found.at + 40) session.frame(STEP);
  return { found, review: review!, replay, shown, told, asked, decided };
}

/** The first tries of such matches that are shown again. */
export function triesIn(format: Format, from: number, wanted: number): Found[] {
  const out: Found[] = [];
  for (let seed = from; out.length < wanted; seed++) { const m = createMatch(setup(format, seed)), { state } = m; while (state.phase !== 'fullTime' && out.length < wanted) { m.step({ ...IDLE, ...bot(m) }); for (const e of m.events) if (e.type === 'try' && e.how !== 'given') out.push({ format, seed, at: state.time, what: 'try', upheld: true }); } }
  return out;
}
/** Which way the scorer runs at a moment of the footage, radians, and the middle of them. */
export interface Tried extends Filmed { /** Seconds from the one at which the ball is down back to when everybody had been put in place. */ placed: number }
/** Plays a try again as the phone shows it, from a few seconds before, until the conversion. */
export function filmTry(found: Found, seconds = 5): Tried {
  const count = bodiesIn(found.format), animator = new Animator(clips, moves, players, count, found.seed); animator.setFalls(falls);
  const director = createDirector(animator, count - 1), replay = createReplay(plan, count), shown: Shown[] = []; let about: About | null = null, over = false, placed = 0;
  const session = createSession({
    setup: setup(found.format, found.seed), input: () => ({ ...IDLE, ...bot(session.match) }),
    picture: { dispose() { /* nothing to let go */ }, frame(match, was, blend, dt, events) {
      const { state } = match; if (state.time < found.at - seconds) return;
      if (state.scored && state.time >= found.at - 0.1) { const { player, by, at, team } = state.scored; about = { what: 'try', player, other: by, at, team, upheld: true }; placed = state.placed - at; }
      const on = replay.show(state, blend), { now } = replay; if (on) shown.push({ t: state.time, shot: now.shot, time: now.time, frozen: now.frozen, eye: replay.camera.eye.clone(), target: replay.camera.target.clone(), fov: replay.camera.fov });
      director.update(match, was, blend, dt, events); replay.keep(state, director.time, animator, director.levels, director.ball, events.some((e: SimEvent) => e.type === 'setPiece')); over = about !== null && state.phase !== 'try';
    } },
  });
  const { state } = session.match as { state: MatchState }; while (!over && state.time < found.at + 20) session.frame(STEP);
  return { found, review: about!, replay, shown, told: [], asked: -1, decided: -1, placed };
}
/** Hips and head of the scorer at a moment. */
export function scorerAt({ review, replay: { footage } }: Filmed, time: number): { hips: [number, number, number]; head: [number, number, number]; feet: number } {
  footage.show(review.at + time, review.at); footage.still.jointWorld(review.player, BONE.pelvis, j); footage.still.jointWorld(review.player, BONE.head, k); const hips: [number, number, number] = [j[0], j[1], j[2]], head: [number, number, number] = [k[0], k[1], k[2]];
  footage.still.jointWorld(review.player, BONE.toeL, j); footage.still.jointWorld(review.player, BONE.toeR, k); return { hips, head, feet: Math.min(j[1], k[1]) };
}

/** Whether a place is among the seats or beyond them: they begin at a rounded rectangle. */
export function inSeats(eye: Vector3): boolean { const { x, z, radius } = plan.inner, dx = Math.abs(eye.x) - (x - radius), dz = Math.abs(eye.z) - (z - radius); return Math.abs(eye.x) > x || Math.abs(eye.z) > z || dx > 0 && dz > 0 && hypot(dx, dz) > radius; }
const j = new Float32Array(3), k = new Float32Array(3);
/** What the second look is about: the neck, or the ball. */
export function point({ review, replay: { footage } }: Filmed, time: number): [number, number, number] {
  footage.show(review.at + time, review.at); if (review.what !== 'highTackle') return [footage.ball[0], footage.ball[1], footage.ball[2]];
  footage.still.jointWorld(review.other, BONE.spine4, j); footage.still.jointWorld(review.other, BONE.head, k); return [(j[0] + k[0]) / 2, (j[1] + k[1]) / 2, (j[2] + k[2]) / 2];
}
/** Shoulders, chest, hips and head of everybody who is in the way of seeing that point: how near they come to the line from the camera, metres, and who. */
export function inTheWay(f: Filmed, time: number, eye: Vector3, p: readonly [number, number, number]): { gap: number; who: string } {
  const { footage } = f.replay; footage.show(f.review.at + time, f.review.at); let gap = 9, who = ''; const d = new Vector3(...p).sub(eye), long = d.length(), v = new Vector3(); d.normalize();
  for (let i = 0; i < footage.still.count; i++) for (const [bone, wide, name] of [[BONE.pelvis, 0.17, 'hips'], [BONE.spine4, 0.19, 'chest'], [BONE.head, 0.11, 'head']] as const) {
    footage.still.jointWorld(i, bone, j); v.set(j[0], j[1], j[2]).sub(eye); const along = v.dot(d); if (along < 0 || along > long - 0.17) continue; const near = v.addScaledVector(d, -along).length() - wide; if (near < gap) { gap = near; who = `${name} of ${i}${i === f.review.player ? ', the first of them' : i === f.review.other ? ', the other one' : ''}`; }
  }
  return { gap, who };
}
/** How many of the chests and hips of the two whom it is about are hidden by somebody else, 0 to 4. */
export function hiddenBy(f: Filmed, time: number, eye: Vector3): number {
  const { footage } = f.replay, { player, other } = f.review; footage.show(f.review.at + time, f.review.at); let hidden = 0; const v = new Vector3(), d = new Vector3();
  for (const who of f.review.what === 'try' ? [player] : [player, other]) for (const aim of [BONE.spine4, BONE.pelvis]) {
    footage.still.jointWorld(who, aim, k); d.set(k[0], k[1], k[2]).sub(eye); const long = d.length(); d.normalize(); let gap = 9;
    for (let i = 0; i < footage.still.count; i++) if (i !== who && (f.review.what === 'try' || i !== player && i !== other)) for (const [bone, wide] of [[BONE.pelvis, 0.17], [BONE.spine4, 0.19], [BONE.head, 0.11], [BONE.calfL, 0.07], [BONE.calfR, 0.07]] as const) { footage.still.jointWorld(i, bone, j); v.set(j[0], j[1], j[2]).sub(eye); const along = v.dot(d); if (along > 0 && along < long) gap = Math.min(gap, v.addScaledVector(d, -along).length() - wide); }
    if (gap < 0) hidden++;
  }
  return hidden;
}
/** How near anybody is to a camera, seen from above. */
export function nearest(f: Filmed, time: number, eye: Vector3): number { const { footage } = f.replay; footage.show(f.review.at + time, f.review.at); let near = 99; for (let i = 0; i < footage.still.count; i++) { footage.still.jointWorld(i, BONE.pelvis, j); near = Math.min(near, hypot(j[0] - eye.x, j[2] - eye.z)); } return near; }
