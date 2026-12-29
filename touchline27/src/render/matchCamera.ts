/** The television camera of a match: behind the user's side, on a cable above the pitch, so that they always attack up the screen. Or a drone, which sees more of it from high above. */
import { Vector3 } from 'three';
import { cameras as c, type View } from '../config/camera';
import { replays as r } from '../config/replay';
import { PITCH } from '../config/rules';
import { clamp, hypot, smooth, wrapAngle } from '../core/math';
import { lawsOf } from '../sim/flow';
import type { MatchState, PlayerState, SimEvent } from '../sim/types';
import type { StadiumPlan } from '../world/stadiumPlan';
import { clearOfSeats, crowded, FROM_SEATS, posted } from './sight';

/** Following the play, a high ball, all of it from the drone, over the shoulder of a kicker, an opponent's kick at goal, a scrum of eight, a full lineout, a try, the referee during a review, and the end of a half. */
export type CameraMode = 'play' | 'high' | 'drone' | 'kick' | 'goal' | 'scrum' | 'line' | 'try' | 'referee' | 'end';
export interface MatchCamera {
  readonly eye: Vector3; readonly target: Vector3; readonly fov: number; readonly mode: CameraMode;
  /** Point on the turf that gets sharp shadows. */
  readonly focus: Vector3;
  /** What everything but kicks at goal, reviews and the end of a half is watched from. A change is a cut, as soon as it shows. */
  view: View;
  /** Where the referee is, and which way they face. Without them, nothing is shown of them. */
  official: { readonly x: number; readonly z: number; readonly faces: number } | null;
  /** Moves it on by `dt` seconds of the match. */
  update(state: MatchState, events: readonly SimEvent[], dt: number): void;
  /** The next update goes straight to where it wants to be. */
  cut(): void;
}

const RAD = Math.PI / 180;
/** Half of what a screen of 16 to 9 shows from side to side, as a share of half its height. Phones show more. */
const WIDE = 16 / 9;
/** How far it keeps from anybody it passes low down, metres. */
const FROM_PEOPLE = 1.3, LOW = 2.4;
/** How near to the edge of the picture things may come: 1 is the edge. */
const EDGE = { carrier: 0.5, ball: 0.72, other: 0.86, /** Where the buttons begin, under which nobody sees the carrier. */ thumb: 0.18 };
/** A kick shakes nobody below this speed, m/s, and most from this one on. */
const HEAVY = { from: 4, most: 9 };
/** At the end of a half it shows where most players are, this far from the middle of the pitch at most, wherever the ball was left. */
const REST = { x: 12, z: 25 };
/** The drone never looks straight down, or up the screen would be anywhere. */
const STEEPEST = 78 * RAD, STEP = 1 / 60;
/** From how far to the left or right of straight ahead it may look at the referee, radians. */
const SIDES: readonly number[] = [0.4, -0.4, 0.15, -0.15, 0.75, -0.75, 1.1, -1.1];

class Following implements MatchCamera {
  readonly eye = new Vector3(0, c.up, c.back); readonly target = new Vector3(0, 1, -5); readonly focus = new Vector3(); fov: number = c.fov; mode: CameraMode = 'play';
  /** Where it is and goes without sway and shaking, how fast, and where it wants to be. */
  private readonly at = new Vector3(); private readonly speed = new Vector3(); private readonly want = new Vector3();
  /** Which way it looks: radians to the right and up, how fast that changes, and what it wants. */
  private yaw = 0; private pitch = 0; private yawing = 0; private pitching = 0; private toYaw = 0; private toPitch = 0; private toFov: number = c.fov; /** How far down the drone looks, and how near to it the user's own player is. */ private tilt = 0; private near = 0;
  private jump = true; private waits = false; private time = 0; private hitAt = -9; private hits = 0;
  /** The place of a kick at goal or a restart, and seconds since a try. */
  private markX = 0; private markZ = 0; private tryFor = 0; private side = 1; private restX = 0; private restZ = 0;

  private from: View = 'tv'; official: MatchCamera['official'] = null;
  /** From which side it looks at the referee, radians, and whether the last try was given by the TMO. */
  private around = 0; private given = false; private readonly spot = { x: 0, z: 0 };

  constructor(private readonly plan: StadiumPlan) {}
  get view(): View { return this.from; }
  set view(to: View) { this.from = to; }
  cut(): void { this.jump = true; }

  update(state: MatchState, events: readonly SimEvent[], dt: number): void {
    for (const e of events) {
      if (e.type === 'setPiece') this.jump = true;
      else if (e.type === 'verdict') this.jump = true; else if (e.type === 'try') this.given = e.how === 'given';
      else if (e.type === 'hit' && this.time - this.hitAt >= c.shakes) { const heavy = clamp((e.speed - HEAVY.from) / (HEAVY.most - HEAVY.from), 0, 1); if (heavy > 0) { this.hitAt = this.time; this.hits = c.shake * heavy; } }
    }
    this.tryFor = state.phase === 'try' ? this.tryFor + dt : 0;
    const was = this.mode;
    // After a kick at goal it waits for the cut to the kick-off.
    if (state.next && (was === 'kick' || was === 'goal')) this.waits = true; else { this.waits = false; this.mode = this.choose(state); }
    // Play may stop in any corner. From there it would pan over empty grass.
    if (this.mode === 'end' && was !== 'end' || (this.mode === 'drone') !== (was === 'drone') || (this.mode === 'referee') !== (was === 'referee')) this.jump = true;
    if (this.mode === 'try' && was !== 'try') this.side = this.at.x > state.players[state.scored!.player].x ? 1 : -1;
    // Evenly, however fast the phone draws.
    for (let left = this.jump ? STEP : dt; left > 1e-9; left -= STEP) this.move(state, Math.min(left, STEP));
    this.time += dt; this.show(state);
  }

  private choose({ phase, scored, shot, kick, ball, restart, setPiece, review, next }: MatchState): CameraMode {
    if (this.official && (review ? review.time >= r.refAfter : phase === 'try' ? this.given && this.tryFor <= r.refTry : this.mode === 'referee' && next !== null)) return 'referee';
    if (this.from === 'drone' && !((phase === 'conversion' || phase === 'shot') && shot) && phase !== 'halfTime' && phase !== 'fullTime') return 'drone';
    if (setPiece?.contest) return setPiece.kind === 'scrum' ? 'scrum' : 'line';
    if (phase === 'try' && scored && this.tryFor <= c.tryTime + (this.given ? r.refTry : 0)) return 'try';
    if ((phase === 'conversion' || phase === 'shot') && shot) return shot.team === 0 ? 'kick' : 'goal';
    if (phase === 'halfTime' || phase === 'fullTime') return 'end';
    if (phase === 'restart' && restart && restart.team === 0 && !kick?.launched) return 'kick';
    return ball.state === 'kick' ? 'high' : 'play';
  }

  /** Decides where to be, goes there, and turns towards what there is to see from where it is. */
  private move(state: MatchState, dt: number): void {
    const { at, speed, want, jump } = this;
    if (!this.waits) { this.place(state); this.keepOut(state); }
    if (jump) { at.copy(want); speed.set(0, 0, 0); }
    else {
      // A spring that never swings back, with a limit to how hard it pulls and how fast it lets go.
      const w = 2 / c.trails, ax = w * w * (want.x - at.x) - 2 * w * speed.x, ay = w * w * (want.y - at.y) - 2 * w * speed.y, az = w * w * (want.z - at.z) - 2 * w * speed.z, pull = Math.min(1, c.sharpest / (Math.sqrt(ax * ax + ay * ay + az * az) + 1e-9));
      speed.x += ax * pull * dt; speed.y += ay * pull * dt; speed.z += az * pull * dt;
      const less = Math.min(1, (this.mode === 'drone' ? c.droneFastest : c.fastest) / (speed.length() + 1e-9)); speed.multiplyScalar(less); at.addScaledVector(speed, dt);
    }
    if (!this.waits) this.look(state);
    if (jump) { this.yaw = this.toYaw; this.pitch = this.toPitch; this.yawing = this.pitching = 0; this.fov = this.toFov; this.jump = false; return; }
    const w = 2 / c.turns;
    this.yawing += (w * w * (this.toYaw - this.yaw) - 2 * w * this.yawing) * dt; this.yaw += this.yawing * dt;
    this.pitching += (w * w * (this.toPitch - this.pitch) - 2 * w * this.pitching) * dt; this.pitch += this.pitching * dt;
    this.fov += (this.toFov - this.fov) * (1 - Math.exp(-dt / c.trails));
  }

  private place(state: MatchState): void {
    if (this.mode === 'drone') { this.hover(state); return; }
    if (this.mode === 'referee') { this.meet(state); return; }
    const { want, mode, plan } = this, { ball, kick, landing, players, scored } = state, end = mode === 'end'; let x = clamp(ball.x, -PITCH.halfWidth - 2, PITCH.halfWidth + 2), z = clamp(ball.z, -PITCH.halfLength - PITCH.inGoal, PITCH.halfLength + PITCH.inGoal);
    if (end) {
      if (this.jump) { x = z = 0; for (const p of players) { x += p.x / players.length; z += p.z / players.length; } this.restX = clamp(x, -REST.x, REST.x); this.restZ = clamp(z, -REST.z, REST.z); }
      x = this.restX; z = this.restZ;
    }
    this.toFov = mode === 'scrum' ? c.scrumFov : mode === 'line' ? c.lineFov : mode === 'kick' ? c.kickFov : mode === 'goal' ? c.goalFov : mode === 'try' ? c.tryFov : c.fov;
    if (mode === 'try') { const p = players[scored!.player]; want.set(p.x + this.side * c.trySide, c.tryUp, p.z + c.tryBack); return; }
    if (mode === 'scrum' || mode === 'line') {
      // From where the backs are, so that one sees the ball go in, or the whole line.
      const { x: px, z: pz, side } = state.setPiece!; if (mode === 'scrum') want.set(px + side * c.scrumSide, c.scrumUp, pz + c.scrumBack); else want.set(px + side * c.lineIn, c.lineUp, pz + c.lineBack);
      return;
    }
    if (mode === 'kick' || mode === 'goal') {
      if (!kick?.launched) { this.markX = ball.x; this.markZ = ball.z; }
      const goal = state.shot !== null, far = goal ? PITCH.halfLength - state.shot!.z * (state.shot!.team === 0 ? -1 : 1) : PITCH.halfLength, away = hypot(goal ? this.markX : 0, far), dx = goal ? -this.markX / away : 0, dz = -far / away;
      if (mode === 'kick') { const back = goal && lawsOf(state).tee ? c.teeBack : c.kickBack; want.set(this.markX - dx * back - dz * c.kickRight, c.kickUp, this.markZ - dz * back + dx * c.kickRight); return; }
      // Behind the posts, so that the ball comes towards the camera.
      const behind = plan.inner.z - FROM_SEATS; want.set(dx * (behind - this.markZ) / -dz + this.markX, c.goalUp, behind); return;
    }
    // Behind the play, or behind where a kick comes down. A kick by an opponent is on its way there from the run-up on.
    let nearest = z; const you = players[state.selected].z; if (ball.state === 'kick') nearest = Math.max(z, landing?.z ?? z, you); else if (kick && !kick.launched) nearest = Math.max(z, z - kick.range * Math.cos(kick.way));
    // While they get ready to kick off, it is with those who will catch.
    if (state.phase === 'restart' && state.restart?.team === 1) nearest = Math.max(nearest, you);
    let eyeZ = nearest + c.back; const eyeX = x * c.across + c.right, most = nearest + c.backMost;
    if (end) eyeZ = most;
    else {
      if (ball.holder >= 0) eyeZ += Math.max(0, players[ball.holder].vz) * c.trails;
      const see = (px: number, pz: number): void => { eyeZ = Math.max(eyeZ, pz + Math.max(c.back * 0.6, Math.abs(px - eyeX) / (Math.tan(c.fov / 2 * RAD) * WIDE * EDGE.other))); };
      // The user's own player down to the feet, which takes more room than the others get.
      const { selected, pass } = state; see(players[selected].x, players[selected].z); eyeZ = Math.max(eyeZ, you + c.back);
      if (pass) see(pass.toX, pass.toZ); if (landing) see(landing.x, landing.z);
      // Whoever could get the next pass or make the next tackle.
      for (const p of players) if (p.mode !== 'down' && hypot(p.x - x, p.z - z) < c.near) see(p.x, p.z);
      if (ball.state === 'kick') eyeZ = Math.max(eyeZ, nearest + c.back + ball.y * 0.7);
    }
    eyeZ = Math.min(eyeZ, most);
    const more = (eyeZ - nearest - c.back) / (c.backMost - c.back), room = plan.inner.z - FROM_SEATS;
    // With the stand behind it, it goes up instead of back.
    want.set(eyeX, c.up + clamp(more, 0, 1) * (c.upMost - c.up) + Math.max(0, Math.min(eyeZ, nearest + c.back) - room) * 0.35, Math.min(eyeZ, room));
  }

  /** In front of the referee, a little to one side, from where nobody stands in between. The side is chosen when it cuts to them. */
  private meet({ players }: MatchState): void {
    const { want, official, plan, spot } = this, { x, z, faces } = official!; this.toFov = r.refFov;
    if (this.jump) {
      let least = Infinity;
      for (let k = 0; k < SIDES.length; k++) {
        const a = faces + SIDES[k]; clearOfSeats(plan, x + Math.sin(a) * r.refAway, z - Math.cos(a) * r.refAway, spot);
        const cost = Math.abs(SIDES[k]) * 2 + crowded(spot.x, spot.z, x, z, players, 0.5) * 2 + posted(spot.x, spot.z, x, z) * 2 + Math.max(0, r.refAway - 1 - hypot(spot.x - x, spot.z - z));
        if (cost < least) { least = cost; this.around = a; }
      }
    }
    want.set(x + Math.sin(this.around) * r.refAway, r.refUp, z - Math.cos(this.around) * r.refAway);
  }

  /** The drone always looks the same way, and slides over the pitch until everything that it has to show is in the picture. Only with the stand behind it does it look down more steeply. */
  private hover(state: MatchState): void {
    const { want } = this, { ball, landing, kick, players, selected, pass, restart } = state, down = Math.atan2(c.droneUp, c.droneBack + c.droneAhead), flat = Math.cos(down), steep = Math.sin(down), high = Math.tan(c.droneFov / 2 * RAD), last = PITCH.halfLength + PITCH.inGoal;
    // Where a kick comes down, from the run-up on. While the others get ready to kick off, the furthest of those who may catch it.
    let toX = ball.x, toZ = ball.z, far = players[selected].z;
    if (landing) { toX = landing.x; toZ = landing.z; } else if (kick && !kick.launched) { toX += kick.range * Math.sin(kick.way); toZ -= kick.range * Math.cos(kick.way); }
    if (state.phase === 'restart' && restart?.team === 1) for (const p of players) if (p.team === 0) far = Math.max(far, p.z);
    toZ = clamp(toZ, -last, last); const z = clamp((ball.z + toZ) / 2, -last, last);
    // The ball, that player and that place may be far apart: it goes up until all of them fit.
    const you = players[selected].x, long = Math.max(ball.z, far, toZ) - Math.min(ball.z, far, toZ) + ball.y * flat / steep, broad = Math.max(ball.x, you, toX) - Math.min(ball.x, you, toX);
    want.set(clamp(ball.x, -PITCH.halfWidth - 2, PITCH.halfWidth + 2) * c.droneAcross, c.droneUp + clamp((Math.max(long / c.droneShows, broad / c.droneSpans) - 1) * c.droneUp, 0, c.droneMore), z + c.droneBack); this.toFov = c.droneFov;
    const see = (px: number, py: number, pz: number, edge: number, right = edge): void => {
      const away = (want.z - pz) * flat + (want.y - py) * steep, across = away * high * WIDE * edge, up = away * high * edge, over = (want.z - pz) * steep - (want.y - py) * flat;
      want.x = clamp(want.x, px - Math.min(across, away * high * WIDE * right), px + across); if (Math.abs(over) > up) want.z -= Math.sign(over) * (Math.abs(over) - up) / steep;
    };
    // What matters most comes last. By the time it is there, a ball that flies is further on.
    see(toX, 0, toZ, EDGE.other); if (pass) see(pass.toX, 1, pass.toZ, EDGE.other); see(players[selected].x, 0, far, EDGE.other);
    if (ball.holder >= 0) { const p = players[ball.holder]; see(p.x + p.vx * c.trails, 1, p.z + p.vz * c.trails, kick || restart ? EDGE.ball : EDGE.carrier, EDGE.thumb); } else see(ball.x + ball.vx * c.trails, ball.y, ball.z + ball.vz * c.trails, EDGE.ball);
    const aim = want.z - want.y * flat / steep; want.z = Math.min(want.z, this.plan.inner.z - FROM_SEATS);
    this.tilt = Math.atan2(want.y, want.z - aim); this.near = far;
  }

  /** Stays out of the seats, and out of people when it is low. */
  private keepOut({ players }: MatchState): void {
    const { want, spot } = this;
    if (want.y < LOW) for (const p of players) {
      const dx = want.x - p.x, dz = want.z - p.z, far = hypot(dx, dz); if (far >= FROM_PEOPLE) continue;
      const push = (FROM_PEOPLE - far) / (far + 1e-6); want.x += dx * push; want.z += dz * push;
    }
    clearOfSeats(this.plan, want.x, want.z, spot); want.x = spot.x; want.z = spot.z;
  }

  private look(state: MatchState): void {
    if (this.mode === 'drone') {
      // Far enough down for the user's own player, but never so far that a high ball leaves the picture at the top.
      const { at, near } = this, { ball } = state, half = c.droneFov / 2 * RAD, own = Math.atan2(at.y, Math.max(0.5, at.z - near)) - EDGE.other * half, top = Math.atan2(at.y - ball.y, Math.max(0.5, at.z - ball.z)) + EDGE.ball * half;
      this.toYaw = 0; this.toPitch = -Math.min(STEEPEST, Math.max(this.tilt, own), top); return;
    }
    if (this.mode === 'referee') { const { at, official } = this, dx = official!.x - at.x, dz = official!.z - at.z; this.toYaw = this.jump ? Math.atan2(dx, -dz) : this.yaw + wrapAngle(Math.atan2(dx, -dz) - this.yaw); this.toPitch = Math.atan2(r.refLooks - at.y, hypot(dx, dz)); return; }
    const { at, mode } = this, { ball, players, scored, selected, landing, pass } = state;
    const yawTo = (x: number, z: number): number => Math.atan2(x - at.x, Math.max(0.5, at.z - z)), pitchTo = (x: number, y: number, z: number): number => Math.atan2(y - at.y, Math.max(0.5, hypot(x - at.x, at.z - z)));
    if (mode === 'high') {
      // A ball high above a player near the camera: it zooms out until both fit.
      const p = players[selected], apart = pitchTo(ball.x, Math.max(ball.y, ball.y + ball.vy * c.turns), ball.z) - pitchTo(p.x, 0, p.z);
      this.toFov = clamp(2 * apart / RAD / (EDGE.ball + EDGE.other), c.fov, c.highFov);
    }
    const high = this.toFov / 2 * RAD, wide = Math.atan(Math.tan(high) * WIDE);
    if (mode === 'try') { const p: PlayerState = players[scored!.player]; this.toYaw = yawTo(p.x, p.z); this.toPitch = pitchTo(p.x, 0.8, p.z); return; }
    if (mode === 'end') { this.toYaw = yawTo(this.restX, this.restZ - c.ahead); this.toPitch = pitchTo(this.restX, 0.9, this.restZ - c.ahead); return; }
    if (mode === 'scrum' || mode === 'line') { const { x, z, side } = state.setPiece!, line = mode === 'line', px = line ? x + side * c.lineLooks : x; this.toYaw = yawTo(px, z); this.toPitch = pitchTo(px, line ? 1.5 : 0.7, z); return; }
    if (mode === 'kick') { this.toYaw = yawTo(state.shot ? 0 : this.markX, -PITCH.halfLength); this.toPitch = -2.5 * RAD; } else if (mode === 'goal') { this.toYaw = yawTo(this.markX * 0.5, this.markZ); this.toPitch = -5.5 * RAD; }
    else { this.toYaw = yawTo(ball.x, ball.z - c.ahead); this.toPitch = pitchTo(ball.x, 0.9, ball.z - c.ahead); }
    // Whatever there is to see pulls the picture over until it is inside, and what matters most comes last.
    const see = (x: number, y: number, z: number, edge: number): void => {
      const a = yawTo(x, z), b = pitchTo(x, y, z); this.toYaw = clamp(this.toYaw, a - wide * edge, a + wide * edge); this.toPitch = clamp(this.toPitch, b - high * edge, b + high * edge);
    };
    if (mode === 'play' || mode === 'high') {
      if (landing) see(landing.x, 0, landing.z, EDGE.other);
      see(players[selected].x, 0, players[selected].z, EDGE.other); if (pass) see(pass.toX, 1, pass.toZ, EDGE.other);
    }
    if (ball.holder >= 0) see(players[ball.holder].x, 1, players[ball.holder].z, EDGE.carrier); else {
      // It turns this much later than it wants to. So it looks to where a kick will be by then, or a ball that shoots up would leave the picture.
      if (mode === 'high') see(ball.x + ball.vx * c.turns, Math.max(0, ball.y + ball.vy * c.turns), ball.z + ball.vz * c.turns, EDGE.ball);
      see(ball.x, ball.y, ball.z, EDGE.ball);
    }
  }

  /** What is on screen: the camera on its cable, which never hangs quite still. */
  private show({ ball }: MatchState): void {
    const { at, eye, target, focus, time, yaw, pitch } = this, t = time * 2 * Math.PI, since = (time - this.hitAt) / c.shakes, hit = since < 1 && this.mode !== 'drone' ? this.hits * Math.sin(Math.PI * since) ** 2 : 0;
    const swayX = c.sway * (0.6 * Math.sin(t * 0.11) + 0.4 * Math.sin(t * 0.23 + 1)) * 0.7, swayY = c.sway * (0.6 * Math.sin(t * 0.13 + 2) + 0.4 * Math.sin(t * 0.27)) * 0.5;
    eye.set(at.x + swayX, at.y + swayY - hit * 0.8, at.z - hit * 0.6);
    const away = 12, flat = Math.cos(pitch) * away; target.set(eye.x + Math.sin(yaw) * flat - swayX * 0.5, eye.y + Math.sin(pitch) * away - swayY * 0.5, eye.z - Math.cos(yaw) * flat);
    // Sharp shadows where the play is, and a little up the pitch from there.
    const near = smooth(clamp((hypot(ball.x - eye.x, ball.z - eye.z) - 4) / 16, 0, 1)); focus.set(ball.x, 0, clamp(ball.z - 7 + near * 3, -60, 60));
  }
}

export const createMatchCamera = (plan: StadiumPlan): MatchCamera => new Following(plan);
