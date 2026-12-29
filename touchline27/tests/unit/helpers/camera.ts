/** Watches whole matches through the match camera. */
import { PerspectiveCamera, Vector3 } from 'three';
import { stadium } from '../../../src/config/stadium';
import { PITCH, POSTS } from '../../../src/config/rules';
import { bot } from '../../../src/dev/bot';
import type { View } from '../../../src/config/camera';
import { createMatchCamera, type CameraMode } from '../../../src/render/matchCamera';
import { createMatch, IDLE, STEP } from '../../../src/sim/match';
import type { Match, MatchSetup, SimEvent } from '../../../src/sim/types';
import { planStadium, type StadiumPlan } from '../../../src/world/stadiumPlan';
import { breakaway, opponentsAtGoal, untilConversion } from '../sim/drive';
import { suspect } from '../sim/driveTmo';

type P = readonly [number, number, number];
export interface Frame { mode: CameraMode; at: number; open: boolean; eye: Vector3; target: Vector3; fov: number; carrier: P | null; ball: P; flying: boolean; landing: P | null; players: P[]; cut: boolean;
  /** Feet of the player whom the user controls, and what the picture is of: the wait for an opponent's kick-off or drop-out, a kick in play, the wait after a conversion, the end of a half, or play once the user has had the same player for a second. */
  you: P; what: 'theirRestart' | 'kick' | 'converted' | 'end' | 'play' | null }
export type Film = Frame[] & { fastest: number; sharpest: number; lowest: number; insideStand: number };
const plan = planStadium(1, stadium), DIFFICULTY = ['easy', 'medium', 'hard', 'expert'] as const;

/** Whether a place is among the seats or beyond them: they begin at a rounded rectangle. */
function inStand({ inner: { x, z, radius } }: StadiumPlan, eye: Vector3): boolean {
  const dx = Math.abs(eye.x) - (x - radius), dz = Math.abs(eye.z) - (z - radius);
  return Math.abs(eye.x) > x || Math.abs(eye.z) > z || dx > 0 && dz > 0 && Math.hypot(dx, dz) > radius;
}
/** A match with an average person at the controls, step by step, until its end. */
export function* fullMatch(seed: number, more: Partial<MatchSetup> = {}): Generator<Match> {
  const m = createMatch({ seed, minutes: 3, difficulty: DIFFICULTY[seed % 4], nation: 'RSA', userKicks: true, autoplay: false, ...more });
  for (yield m; m.state.phase !== 'fullTime'; yield m) m.step({ ...IDLE, ...bot(m) });
}
/** The kicks of six matches, from the boot until somebody has the ball or it bounces. */
export function* highBalls(): Generator<Match> { for (let seed = 1; seed <= 6; seed++) yield* fullMatch(seed); }

export function cameraOver(match: Iterable<Match>, view: View = 'tv'): Film {
  let camera = createMatchCamera(plan), last: Match | null = null; const film = Object.assign([] as Frame[], { fastest: 0, sharpest: 0, lowest: 99, insideStand: 0 }), was = [new Vector3(), new Vector3()]; let since = 0, converted = false, yours = -1, had = 0;
  for (const m of match) {
    const { state, events } = m, { ball } = state; if (m !== last) { camera = createMatchCamera(plan); camera.view = view; last = m; since = 0; }
    camera.update(state, events, STEP);
    had = state.selected === yours ? had + STEP : 0; yours = state.selected;
    // It cuts when everybody has been moved, and to the wide picture at the end of a half.
    const cut = since === 0 || events.some((e: SimEvent) => e.type === 'setPiece') || camera.mode === 'end' && film[film.length - 1]?.mode !== 'end' || film.length > 0 && (camera.mode === 'drone') !== (film[film.length - 1].mode === 'drone'), eye = camera.eye.clone(); if (cut) since = 0;
    if (since > 0) film.fastest = Math.max(film.fastest, eye.distanceTo(was[0]) / STEP);
    if (since > 1) film.sharpest = Math.max(film.sharpest, eye.clone().sub(was[0]).sub(was[0].clone().sub(was[1])).length() / STEP ** 2);
    since++; was[1].copy(was[0]); was[0].copy(eye); film.lowest = Math.min(film.lowest, eye.y); film.insideStand += Number(inStand(plan, eye));
    const at = (i: number): P => [state.players[i].x, 1, state.players[i].z];
    if (state.phase === 'conversion') converted = true; else if (cut || state.phase === 'open') converted = false;
    const { restart, kick, phase } = state, ends = phase === 'halfTime' || phase === 'fullTime', theirs = phase === 'restart' && restart?.team === 1 && !kick?.launched && !state.next;
    film.push({
      you: [state.players[state.selected].x, 0, state.players[state.selected].z], what: ends ? 'end' : converted && phase !== 'conversion' ? 'converted' : theirs ? 'theirRestart' : ball.state === 'kick' && phase === 'open' ? 'kick' : camera.mode === 'play' && !state.next && had > 1 && (phase === 'open' || phase === 'tackle' || phase === 'ruck') ? 'play' : null,
      mode: camera.mode, at: state.time, open: state.phase === 'open' || state.phase === 'tackle', eye, target: camera.target.clone(), fov: camera.fov, carrier: ball.state === 'held' && ball.holder >= 0 ? at(ball.holder) : null,
      ball: [ball.x, ball.y, ball.z], // A kick at goal is over once it is past the posts.
      flying: ball.state === 'kick' && ball.bounces === 0 && Math.abs(ball.z) < PITCH.halfLength + (state.landing ? PITCH.inGoal : 0), landing: state.landing ? [state.landing.x, 0, state.landing.z] : null, players: state.players.map((_, i) => at(i)), cut,
    });
  }
  return film;
}
const lens = new PerspectiveCamera(40, 16 / 9, 0.1, 500), v = new Vector3();
/** Where a point is in the picture, −1 to 1 across and up, on a screen of 16 to 9. A phone shows more at the sides. */
export function seen(f: { eye: Vector3; target: Vector3; fov: number }, p: P): [number, number] {
  lens.fov = f.fov; lens.updateProjectionMatrix(); lens.position.copy(f.eye); lens.lookAt(f.target); lens.updateMatrixWorld();
  v.set(...p).applyMatrix4(lens.matrixWorldInverse); if (v.z > -0.1) return [9, 9];
  v.applyMatrix4(lens.projectionMatrix); return [v.x, v.y];
}
const inside = (f: Frame, p: P, share: number): boolean => { const [x, y] = seen(f, p); return Math.abs(x) <= share && Math.abs(y) <= share; };
/** In how many of the pictures that have one the carrier, or a ball in the air from a kick, is in the middle part of the screen. */
export function shareInside(film: Film, what: 'carrier' | 'ball', share: number): number {
  const all = film.filter(f => what === 'carrier' ? f.carrier : f.flying); expect0(all.length); return all.filter(f => inside(f, what === 'carrier' ? f.carrier! : f.ball, share)).length / all.length;
}
const expect0 = (n: number): void => { if (!n) throw new Error('there is nothing to look at'); };
/** On the phone that the game is made for, which is 19.5 to 9. */
export function averageVisible(film: Film): number {
  const all = film.filter(f => f.open), wide = 19.5 / 16; expect0(all.length);
  return all.reduce((s, f) => s + f.players.filter(p => { const [x, y] = seen(f, p); return Math.abs(x) <= wide && Math.abs(y) <= 1; }).length, 0) / all.length;
}
/** What the camera shows a second after everybody has lined up for a conversion of a try at x. */
export function conversionCamera(x: number, team: 0 | 1 = 0): Film {
  const m = team ? opponentsAtGoal(x) : untilConversion(breakaway({ x }));
  return cameraOver(function* () { for (let t = 0; t < 1; t += STEP) { yield m; m.step(IDLE); } }());
}
export function inPicture(film: Film, what: readonly ('ball' | 'postL' | 'postR')[]): boolean {
  const f = film[film.length - 1], z = Math.sign(f.ball[2]) * PITCH.halfLength;
  return what.every(w => w === 'ball' ? inside(f, f.ball, 0.97) : [0, POSTS.crossbar + 3].every(y => inside(f, [(w === 'postL' ? -1 : 1) * POSTS.gap / 2, y, z], 0.97)));
}
/** The camera that has just cut to somebody with the ball at this place, or to the end of the match with the ball there: degrees it is turned from straight up the pitch, and whether the ball is in the picture. */
export function cameraAt(x: number, z: number, phase: Match['state']['phase'] = 'open'): { yaw: number; eye: Vector3; inPicture: boolean } {
  const m = createMatch({ seed: 1, minutes: 1, difficulty: 'medium', nation: 'RSA', userKicks: true }), { state } = m, camera = createMatchCamera(plan);
  Object.assign(state, { phase, restart: null, selected: 3 }); state.players.forEach((p, i) => { p.x = x * 0.6 + (i % 7) * 2 * -Math.sign(x || 1); p.z = z - 9 + (i % 3) * 3; });
  Object.assign(state.players[3], { x, z }); Object.assign(state.ball, phase === 'open' ? { x, z, y: 1, holder: 3, state: 'held' } : { x, z, y: 0.1, holder: -1, state: 'dead' });
  for (let i = 0; i < 300; i++) camera.update(state, [], STEP);
  const f = { eye: camera.eye, target: camera.target, fov: camera.fov } as Frame;
  return { yaw: Math.atan2(camera.target.x - camera.eye.x, camera.eye.z - camera.target.z) * 180 / Math.PI, eye: camera.eye, inPicture: inside(f, [x, 1, z], 0.97) };
}

/** In how many of the pictures of one kind the user sees their own player down to the feet, on the phone. */
export function shareWithYou(film: Film, what: Frame['what']): number {
  const all = film.filter(f => f.what === what), wide = 19.5 / 16; expect0(all.length);
  return all.filter(f => { const [x, y] = seen(f, f.you); return Math.abs(x) <= wide && Math.abs(y) <= 0.98; }).length / all.length;
}
/** The furthest that the camera goes during one stretch of pictures of one kind, metres, and how many such stretches there are. */
export function strays(film: Film, what: Frame['what']): { most: number; times: number } {
  let from: Vector3 | null = null, most = 0, times = 0;
  for (const f of film) { if (f.what !== what) { from = null; continue; } if (!from) { from = f.eye; times++; } most = Math.max(most, f.eye.distanceTo(from)); }
  return { most, times };
}
/** How close the camera is to the nearer of the posts at which that side kicks, seen from above, metres. */
export function fromPosts(film: Film): number {
  const { eye, ball } = film[film.length - 1], z = Math.sign(ball[2]) * PITCH.halfLength; return Math.min(...[-1, 1].map(s => Math.hypot(eye.x - s * POSTS.gap / 2, eye.z - z)));
}

/** Metres of turf that a phone of 915 × 412 shows at the ball's place from side to side, and from the lower to the upper edge in the middle. */
export function turfShown(f: Frame): { across: number; long: number } {
  const wide = new PerspectiveCamera(f.fov, 915 / 412, 0.1, 500); wide.position.copy(f.eye); wide.lookAt(f.target); wide.updateMatrixWorld();
  const onTurf = (x: number, y: number): Vector3 => { const ray = new Vector3(x, y, 0.5).unproject(wide).sub(f.eye); return f.eye.clone().addScaledVector(ray, ray.y < 0 ? -f.eye.y / ray.y : Infinity); };
  const at = new Vector3(...f.ball).project(wide).y; return { across: onTurf(1, at).x - onTurf(-1, at).x, long: onTurf(0, -1).z - onTurf(0, 1).z };
}
/** How tall somebody who stands at the ball is in the picture, as a share of its height. */
export function tall(f: Frame): number { return tallOnScreen(f, f.ball); }
export const tallOnScreen = (f: Parameters<typeof seen>[0], [x, , z]: P): number => (seen(f, [x, 1.85, z])[1] - seen(f, [x, 0, z])[1]) / 2;
/** The camera changes its view in the middle of play: how far it is from where it was a step later, and from where it wants to be. */
export function changedView(): { moved: number; after: number; mode: CameraMode } {
  const camera = createMatchCamera(plan); let n = 0;
  for (const m of fullMatch(1)) {
    camera.update(m.state, m.events, STEP); if (++n < 600 || m.state.phase !== 'open' || camera.mode !== 'play') continue;
    const was = camera.eye.clone(); camera.view = 'drone'; camera.update(m.state, [], STEP); const then = camera.eye.clone(); for (let i = 0; i < 5; i++) camera.update(m.state, [], STEP);
    return { moved: then.distanceTo(was), after: camera.eye.distanceTo(then), mode: camera.mode };
  }
  throw new Error('no open play');
}
/** Somebody keeps changing the view while the camera is on the referee, on a kick at goal, or on the end of a half. The furthest that the picture moves within one step of each, metres. */
export function restless(): Partial<Record<CameraMode, number>> {
  const far: Partial<Record<CameraMode, number>> = {}, was = new Vector3(), official = { x: 0, z: 0, faces: 0 };
  for (const [m, seconds] of [[suspect(), 20], [suspect({ high: false, x: -12, z: 20 }), 20], [untilConversion(breakaway({ x: 20 })), 12], [untilConversion(breakaway({ x: -9 })), 12], ...[3, 5].map(seed => [createMatch({ seed, minutes: 1, difficulty: 'medium', nation: 'RSA', userKicks: true, autoplay: true }), 160] as const)] as const) {
    const camera = createMatchCamera(plan), { state } = m; camera.official = official; let mode: CameraMode | null = null, n = 0;
    for (let t = 0; t < seconds; t += STEP) {
      m.step(IDLE); const steady = !!state.review && camera.mode === 'referee'; if (!steady) { official.x = state.ball.x + 6; official.z = state.ball.z - 3; } else official.faces += 0.006;
      if (++n % 23 === 0 && (steady || ['kick', 'goal', 'end'].includes(camera.mode))) camera.view = camera.view === 'tv' ? 'drone' : 'tv';
      camera.update(state, m.events, STEP); const cut = mode !== camera.mode || m.events.some((e: SimEvent) => e.type === 'setPiece' || e.type === 'verdict');
      if (!cut) far[camera.mode] = Math.max(far[camera.mode] ?? 0, camera.eye.distanceTo(was)); mode = camera.mode; was.copy(camera.eye);
    }
  }
  return far;
}
