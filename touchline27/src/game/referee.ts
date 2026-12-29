/**
 * The referee. Only the picture knows them: the rules decide everything on their own, and nobody on the pitch can run into them.
 * So they have to see to it themselves that they keep up with play and are in nobody's way.
 */
import { newAgent, type AgentState } from '../anim/animator';
import type { MoveId } from '../anim/moves';
import { referee as cfg } from '../config/referee';
import { PITCH } from '../config/rules';
import { clamp, hypot, wrapAngle } from '../core/math';
import { dir } from '../sim/flow';
import { stageOf } from '../sim/review';
import type { MatchState, SimEvent, Team } from '../sim/types';

export interface Referee {
  /** Where they are and how they move, for the animator. Always the same object. */
  readonly agent: AgentState;
  /** The signal that begins in this picture. */
  readonly signal: MoveId | null;
  /** The way they turn to, radians. */
  readonly faces: number;
  /** On by `dt` seconds. `agents` are the players as they are drawn. After `moved`, everybody is somewhere else, and so is the referee. */
  update(state: MatchState, events: readonly SimEvent[], dt: number, agents: readonly AgentState[], moved: boolean): void;
}

const WIDE = PITCH.halfWidth + cfg.outside, LONG = PITCH.halfLength + PITCH.inGoal + cfg.outside;
/** Seconds that a change of speed, and turning, are smoothed over for the picture. */
const STEADY = 0.08;
/** Hardest that they are shown to brake or turn, m/s². */
const LEANS = 4.5;
/** What one side gets after play has stopped. */
const GIVEN: ReadonlySet<string> = new Set(['scrum', 'lineout', 'freeKick', 'penalty', 'dropOut', 'goalDropOut']);
/** Those who are on their feet, and in the way. */
const stands = (mode: string): boolean => mode !== 'down' && mode !== 'held';

/** Where the referee should be, x and z. `side` of the ball is −1 for left or 1 for right. */
export function spotFor({ phase, ball, attacking, restart, penalty, next, setPiece, ruck, hold, pass, shot, scored, players }: MatchState, side: number, out: Float64Array): void {
  const on = dir(attacking), at = (x: number, z: number): void => { out[0] = clamp(x, -WIDE, WIDE); out[1] = clamp(z, -LONG, LONG); };
  if (next && phase !== 'try') { const x = clamp(next.x, 1 - PITCH.halfWidth, PITCH.halfWidth - 1); at(ball.x + (x - ball.x) * 0.5 + side * cfg.tap, ball.z + (next.z - ball.z) * 0.5); return; }
  switch (phase) {
    case 'scrum': if (setPiece) { const { x, z, side: narrow } = setPiece, there = x - narrow * cfg.scrum; at(Math.abs(there) > PITCH.halfWidth ? x + narrow * cfg.scrum : there, z); return; } break;
    case 'lineout': if (setPiece) { let far = 0; for (const i of setPiece.who) far = Math.max(far, Math.abs(players[i].x - setPiece.x)); at(setPiece.x + setPiece.side * (far + cfg.lineout), setPiece.z); return; } break;
    case 'restart': if (restart) { at(restart.x + side * cfg.kickOff, restart.z - on * cfg.behind); return; } break;
    case 'tap': case 'penalty': { const mark = penalty ?? restart; if (mark) { at(mark.x + side * cfg.tap, mark.z - on * 0.5); return; } break; }
    case 'conversion': case 'shot': if (shot) { at(shot.x + side * cfg.shotBeside, shot.z - dir(shot.team) * cfg.shotBehind); return; } break;
    case 'try': if (scored) { at(scored.x + side * cfg.tryBeside, scored.z - cfg.tryBeyond); return; } break;
    case 'ruck': if (ruck) { at(ruck.x + side * cfg.ruckBeside, ruck.z + dir(ruck.team) * cfg.ruckAhead); return; } break;
    case 'tackle': if (hold) { const p = players[hold.carrier]; at(p.x + side * cfg.tackleBeside, p.z + on * cfg.ruckAhead); return; } break;
  }
  // Where the ball is about to be, so that a pass does not bring it on top of them.
  const p = ball.holder >= 0 ? players[ball.holder] : null, x = pass ? pass.toX : ball.x + clamp(p ? p.vx : 0, -7, 7) * cfg.foresees, z = pass ? pass.toZ : ball.z + (p ? p.vz : 0) * cfg.foresees * 0.5;
  at(x + side * cfg.openBeside, z + on * cfg.openAhead);
}

class Refereeing implements Referee {
  readonly agent = newAgent({ build: 4 }); signal: MoveId | null = null;
  private x = 0; private z = 0; private vx = 0; private vz = 0; private heading = 0; private going = false; private side = 1; private placed = false;
  /** Signals to come: what, for which side, and in how many seconds. */
  private readonly due: { id: 'whistle' | 'award' | 'signalTry' | 'signalTmo' | 'noOffence'; team: Team; in: number }[] = [];
  /** They stand across the pitch while they show who gets the ball, for so many seconds more. */
  private across = 0; faces = 0; private readonly want = new Float64Array(2);
  /** Seconds that they go on standing where they are after a decision, and whether that has shown already who gets the ball. */
  private stands = 0; private shown = false;

  update(state: MatchState, events: readonly SimEvent[], dt: number, agents: readonly AgentState[], moved: boolean): void {
    if (dt <= 0) return;
    this.hear(events);
    // On whichever side of the ball they are already, and so behind it once it has gone past them, as long as there is room on that side.
    const { ball } = state, x = state.pass ? state.pass.toX : ball.x, there = this.x - x;
    if (moved || !this.placed) { if (Math.abs(x) > 1) this.side = x > 0 ? -1 : 1; } else if (x * Math.sign(there) > PITCH.halfWidth - cfg.squeezed) this.side = x > 0 ? -1 : 1; else if (Math.abs(there) > 1) this.side = there > 0 ? 1 : -1;
    this.stands = Math.max(0, this.stands - dt); const { review } = state;
    if (review || this.stands > 0) { this.want[0] = this.x; this.want[1] = this.z; } else spotFor(state, this.side, this.want);
    // While the pictures run they turn to where they are going to point.
    if (review && review.upheld && review.what !== 'grounding' && stageOf(review) === 'replay') this.across = Math.max(this.across, 0.1);
    if (moved || !this.placed) this.put(state, agents); else this.run(state, agents, dt);
    this.signals(dt); this.face(state, dt, moved); this.show(dt, moved);
  }

  private hear(events: readonly SimEvent[]): void {
    const { due } = this; let began = false;
    for (let k = 0; k < events.length; k++) {
      const e = events[k];
      switch (e.type) {
        case 'whistle':
          // Arms that go up or out at this very moment say more.
          if (e.why === 'try' || due.some(d => d.in <= 0)) break;
          due.push({ id: 'whistle', team: 0, in: 0 }); began = e.why === 'start';
          break;
        case 'try': if (e.how !== 'given') due.push({ id: 'signalTry', team: 0, in: cfg.tryAfter }); break;
        case 'review': due.push({ id: 'signalTmo', team: 0, in: cfg.calls }); break;
        case 'verdict':
          due.length = 0; this.stands = cfg.stands; this.shown = e.upheld && e.what !== 'grounding';
          due.push({ id: !e.upheld ? 'noOffence' : e.what === 'grounding' ? 'signalTry' : 'award', team: e.team, in: cfg.tells }); if (this.shown) this.across = cfg.tells + 0.1;
          break;
        case 'conversion': case 'shot': case 'dropGoal': due.push({ id: e.good ? 'signalTry' : 'noOffence', team: 0, in: 0 }); break;
        case 'setPiece':
          // What was going on is over. Only the whistle that starts it all goes with this, or the arm that shows whose ball it is.
          due.length = 0; this.across = this.stands = 0;
          if (began) due.push({ id: 'whistle', team: 0, in: 0 }); else if (this.shown && e.kind === 'penalty') this.shown = false; else if (GIVEN.has(e.kind)) { due.push({ id: 'award', team: e.team, in: cfg.award }); this.across = cfg.award + 0.1; }
          break;
      }
    }
  }
  private signals(dt: number): void {
    const { due } = this; this.signal = null; this.across = Math.max(0, this.across - dt);
    for (const d of due) d.in -= dt;
    if (!due.length || due[0].in > 0) return;
    const { id, team } = due.shift()!;
    // Their half is on the +z side for team 0. What is to the right of somebody who faces (sin, −cos) is at (cos, sin).
    if (id === 'award') { this.signal = -dir(team) * Math.sin(this.heading) > 0 ? 'awardR' : 'awardL'; this.across = 2; } else this.signal = id;
  }

  /** Everybody has been put somewhere else: to the free place nearest to where they should be. */
  private put({ players }: MatchState, agents: readonly AgentState[]): void {
    const [wx, wz] = this.want; let best = -1;
    for (let r = 0; r < 7 && best < cfg.room * 0.8; r++) for (let a = 0; a < (r ? 8 : 1); a++) {
      const x = clamp(wx + Math.cos(a * Math.PI / 4) * r * 0.9, -WIDE, WIDE), z = clamp(wz + Math.sin(a * Math.PI / 4) * r * 0.9, -LONG, LONG); let free = 9;
      for (let i = 0; i < players.length; i++) free = Math.min(free, hypot(agents[i].x - x, agents[i].z - z));
      if (free > best + 0.05) { best = free; this.x = x; this.z = z; if (best >= cfg.room * 0.8) break; }
    }
    this.vx = this.vz = 0; this.going = false; this.placed = true;
  }

  private run({ players, ball }: MatchState, agents: readonly AgentState[], dt: number): void {
    const dx = this.want[0] - this.x, dz = this.want[1] - this.z, far = hypot(dx, dz);
    this.going = far > (this.going ? cfg.stops : cfg.goes);
    let wx = 0, wz = 0;
    if (this.going) {
      // On the way they also go along with the ball, and come to a stop in time.
      const pace = Math.min(cfg.fastest, far / cfg.hurry, Math.sqrt(2 * cfg.brake * 0.6 * far)); wx = dx / far * pace; wz = dz / far * pace;
      if (far > cfg.goes && ball.state === 'held') { const p = players[ball.holder]; wx += p.vx * 0.5; wz += p.vz * 0.5; }
    }
    // Whoever would come too close is given way to, the sooner the more.
    let gx = 0, gz = 0;
    for (let i = 0; i < players.length; i++) {
      const p = players[i], rx = agents[i].x - this.x, rz = agents[i].z - this.z; if (rx * rx + rz * rz > 260) continue;
      const vx = p.vx - wx, vz = p.vz - wz, vv = vx * vx + vz * vz, t = vv > 0.01 ? clamp(-(rx * vx + rz * vz) / vv, 0, cfg.sees) : 0, room = i === ball.holder ? cfg.roomBall : stands(p.mode) ? cfg.room : cfg.room * 0.85;
      let mx = rx + vx * t, mz = rz + vz * t, miss = hypot(mx, mz); if (miss >= room) continue;
      // Straight at them: to the side on which they are already.
      if (miss < 0.15) { const s = rx * vz - rz * vx > 0 ? 1 : -1, v = Math.sqrt(vv) || 1; mx = -vz / v * s; mz = vx / v * s; miss = 1; }
      const push = (room - Math.min(miss, room)) / Math.max(t, 0.18); gx -= mx / miss * push; gz -= mz / miss * push;
    }
    // Round them rather than back: what holds up somebody on their way becomes a step to the side.
    const wish = hypot(wx, wz);
    if (wish > 1) { const ux = wx / wish, uz = wz / wish, back = gx * ux + gz * uz; if (back < 0) { const aside = gx * -uz + gz * ux, s = aside < 0 ? -1 : 1, keeps = back * cfg.yields, over = (keeps - back) * 0.6 * s; gx = ux * keeps - uz * (aside + over); gz = uz * keeps + ux * (aside + over); } }
    wx += gx; wz += gz; const give = hypot(gx, gz) > 0.3, pace = hypot(wx, wz); if (pace > cfg.fastest) { wx *= cfg.fastest / pace; wz *= cfg.fastest / pace; }
    const ax = wx - this.vx, az = wz - this.vz, change = hypot(ax, az), most = (give ? cfg.gives : hypot(wx, wz) < hypot(this.vx, this.vz) ? cfg.brake : cfg.speedUp) * dt, share = change > most ? most / change : 1;
    this.vx += ax * share; this.vz += az * share;
    const fromX = this.x, fromZ = this.z; let x = fromX + this.vx * dt, z = fromZ + this.vz * dt;
    // Whatever they had in mind, nobody runs through them.
    for (let i = 0; i < players.length; i++) { const ox = x - agents[i].x, oz = z - agents[i].z, d = hypot(ox, oz); if (d < cfg.least && d > 1e-6) { x += ox / d * (cfg.least - d); z += oz / d * (cfg.least - d); } }
    x = clamp(x, -WIDE, WIDE); z = clamp(z, -LONG, LONG);
    const step = hypot(x - fromX, z - fromZ), limit = 8 * dt, cut = step > limit ? limit / step : 1; this.x = fromX + (x - fromX) * cut; this.z = fromZ + (z - fromZ) * cut;
    this.vx = (this.x - fromX) / dt; this.vz = (this.z - fromZ) / dt;
  }

  private faster = false;
  private face({ ball, review }: MatchState, dt: number, moved: boolean): void {
    const speed = hypot(this.vx, this.vz); this.faster = !review && speed > (this.faster ? cfg.sidles : cfg.runs);
    let to = this.faster ? Math.atan2(this.vx, -this.vz) : Math.atan2(ball.x - this.x, this.z - ball.z);
    if (this.across > 0) to = Math.sin(to) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    this.faces = to; const turn = wrapAngle(to - this.heading); this.heading = wrapAngle(this.heading + (moved ? turn : clamp(turn * Math.min(1, dt * 9), -cfg.turning * dt, cfg.turning * dt)));
  }
  private show(dt: number, moved: boolean): void {
    const a = this.agent, speed = hypot(this.vx, this.vz), k = 1 - Math.exp(-dt / STEADY), rate = moved ? 0 : wrapAngle(this.heading - a.heading) / dt;
    if (moved) a.accel = a.turnRate = a.drift = 0; else { a.accel += ((speed - a.speed) / dt - a.accel) * k; a.turnRate += (rate - a.turnRate) * k; }
    const pull = hypot(a.accel, speed * a.turnRate), most = pull > LEANS ? LEANS / pull : 1; a.accel *= most; a.turnRate *= most;
    a.x = this.x; a.z = this.z; a.heading = this.heading; a.speed = speed; a.drift = speed > 0.3 ? wrapAngle(Math.atan2(this.vx, -this.vz) - this.heading) : 0;
  }
}

export const createReferee = (): Referee => new Refereeing();
