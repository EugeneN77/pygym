/** Somebody of middling skill at the controls. They see the match 0.3 s late, are 0.1 s off when it comes to timing, and have only the stick and the buttons. */
import { drops, fullPieces } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { hypot } from '../core/math';
import { roll, stream, type Stream } from '../core/rng';
import { ends } from '../sim/flow';
import { STEP } from '../sim/match';
import { meterAt, meterOf } from '../sim/scoring';
import type { Input, Match, Phase, Press } from '../sim/types';

const LATE = Math.round(0.3 / STEP), SLOPPY = 0.1;
interface Seen { phase: Phase; ours: boolean; holder: number; x: Float64Array; z: Float64Array; vx: Float64Array; vz: Float64Array }
interface Mind { dice: Stream; seen: Seen[]; step: number; phase: Phase; since: number; tap: Press | null; at: number; holds: number; x: number; y: number; decided: boolean; got: number; had: number; looks: number; way: number }
/** A bell curve round nought, wide by one. */
const gaussian = (s: Stream): number => Math.sqrt(-2 * Math.log(1 - roll(s))) * Math.cos(2 * Math.PI * roll(s));
const minds = new WeakMap<Match['state'], Mind>();

function look({ state }: Match, to: Seen): void {
  to.phase = state.phase; to.ours = state.attacking === 0; to.holder = state.ball.holder;
  state.players.forEach((p, i) => { to.x[i] = p.x; to.z[i] = p.z; to.vx[i] = p.vx; to.vz[i] = p.vz; });
}
const WAYS = [0, -25, 25, -50, 50, -75, 75].map(a => a * Math.PI / 180);
const blank = (n: number): Seen => ({ phase: 'restart', ours: false, holder: -1, x: new Float64Array(n), z: new Float64Array(n), vx: new Float64Array(n), vz: new Float64Array(n) });

/** Room in front of somebody, as it looked a moment ago: metres to the nearest opponent who is not behind them. */
function room(seen: Seen, x: number, z: number): number {
  let least = 30;
  for (let n = seen.x.length, i = n / 2; i < n; i++) if (seen.z[i] < z + 1.5) least = Math.min(least, hypot(seen.x[i] - x, seen.z[i] - z));
  return least;
}

/** Whether a drop goal now would win or save the match. */
const wins = (state: Match['state']): boolean => ends(state) && state.clock < drops.late && state.score[0] <= state.score[1] && state.score[1] - state.score[0] < rules.penaltyPoints;

/** Somebody who only holds the stick up while their side has the ball, lets go of it in defence, taps in rucks and kicks at goal. They never pass, and never press Tackle. */
export const simple = (match: Match): Partial<Input> => bot(match, true);
/** What the thumbs do in this step. The stick is pushed all the time. */
export function bot(match: Match, plain = false): Partial<Input> {
  const { state } = match, theirs = state.players.length / 2;
  let mind = minds.get(state);
  if (!mind) minds.set(state, mind = { dice: stream(match.setup.seed, 'bot'), seen: Array.from({ length: LATE }, () => blank(theirs * 2)), step: 0, phase: 'restart', since: 0, tap: null, at: 0, holds: 0, x: 0, y: 0, decided: false, got: 0, had: -1, looks: 0, way: 0 });
  const { dice, seen } = mind, now = mind.step++ * STEP, then = seen[mind.step % LATE], out: Partial<Input> = {}, off = () => gaussian(dice) * SLOPPY;
  // The oldest of what they have seen is what they react to; its place is then taken by what there is now.
  const plan = (tap: Press, inSeconds: number, holds = STEP * 3): void => { mind.tap = tap; mind.at = now + Math.max(0, inSeconds); mind.holds = holds; };
  if (mind.phase !== state.phase) { mind.phase = state.phase; mind.since = now; mind.decided = false; if (mind.tap && mind.at > now) mind.tap = null; }
  if (state.ball.holder !== mind.had) { mind.had = state.ball.holder; mind.got = now; }
  const buttons = match.buttons(), waited = now - mind.since, me = state.players[state.selected];
  if (!mind.tap) {
    if (buttons.main?.id === 'kickOff' && !mind.decided) { mind.decided = true; mind.x = roll(dice) * 1.2 - 0.6; mind.y = roll(dice) < 0.2 ? -1 : 0; plan('main', 0.8); }
    else if ((buttons.main?.id === 'convert' || buttons.main?.id === 'shoot') && !mind.decided) {
      // The pointer is in the middle once in half a swing.
      const { speed } = meterAt(state, 0); let at = Math.PI / 2 / speed; while (at < 1.4) at += Math.PI / speed;
      mind.decided = true; plan('main', at - state.phaseTime + off());
    } else if ((buttons.main?.id === 'drive' || buttons.main?.id === 'jump') && buttons.main.enabled && !mind.decided) { mind.decided = true; plan('main', fullPieces.centre - state.setPiece!.time + off()); }
    else if (buttons.read?.id === 'shootDrop') { const { speed } = meterOf(me.x, me.goal, 0), t = drops.aims - state.aiming!.left; let at = Math.PI / 2 / speed; while (at < t) at += Math.PI / speed; plan('read', at - t + off()); }
    else if (buttons.read?.id === 'dropGoal' && buttons.read.enabled && wins(state)) plan('read', Math.abs(off()));
    else if (buttons.left?.id === 'penaltyTap' && !mind.decided && waited > 0.5) { mind.decided = true; plan(buttons.main?.enabled && roll(dice) < 0.6 ? 'main' : roll(dice) < 0.2 ? 'left' : 'right', 0.6 + Math.abs(off())); }
    else if ((buttons.main?.id === 'secure' || buttons.main?.id === 'steal') && buttons.main.enabled && !mind.decided && waited > 0.3) { mind.decided = true; if (roll(dice) < 0.7) plan('main', Math.abs(off())); }
    else if (!plain && buttons.left?.id === 'offloadL' && !mind.decided && waited > 0.25) { mind.decided = true; const side = buttons.left.enabled ? 'left' : 'right'; if (roll(dice) < 0.25 && buttons[side]?.enabled) plan(side, Math.abs(off())); }
    else if (buttons.read?.id === 'catch' && state.landing && !mind.decided && state.landing.in < 0.8) { mind.decided = true; plan('read', state.landing.in - 0.3 + off()); }
    else if (!plain && then.phase === 'open' && then.holder === me.id && state.ball.holder === me.id) {
      const mine = room(then, then.x[me.id], then.z[me.id]);
      if (mine < 5 && now - mind.got > 0.45) {
        // Under pressure: to whoever has clearly more room, less the ground it costs.
        let best = mine + 2.5, to: 'left' | 'right' | null = null;
        for (let i = 0; i < theirs; i++) {
          const dx = then.x[i] - then.x[me.id], side = dx < 0 ? 'left' : 'right';
          if (i === me.id || Math.abs(dx) > 14 || Math.abs(dx) < 1 || !buttons[side]?.enabled) continue;
          const worth = Math.min(14, room(then, then.x[i], then.z[i])) - Math.max(0, then.z[i] - then.z[me.id]); if (worth > best) { best = worth; to = side; }
        }
        if (to) plan(to, Math.abs(off()));
        else if (me.z > PITCH.halfLength - 20 && mine < 4 && buttons.main?.enabled && roll(dice) < 0.02) { mind.x = me.x < 0 ? 0.6 : -0.6; plan('main', 0, 0.75); }
      }
    } else if (!plain && buttons.main?.id === 'tackle' && buttons.main.enabled && then.holder >= theirs) {
      // Where the two of them should be by now.
      const c = then.holder, late = 0.3 + off(), gap = hypot(then.x[c] + then.vx[c] * late - me.x, then.z[c] + then.vz[c] * late - me.z);
      if (gap < 2) plan('main', 0);
    }
  }
  if (mind.tap) {
    if (now >= mind.at) out[mind.tap] = true;
    if (now >= mind.at + mind.holds) { out[mind.tap] = false; mind.tap = null; }
  }
  if (state.phase === 'restart' || mind.tap === 'main' && mind.holds > 0.5) { out.x = mind.x; out.y = state.phase === 'restart' ? mind.y : 0.6; }
  else if (plain) { if (state.attacking === 0) out.y = 1; }
  else if (state.lastPlay && state.score[0] > state.score[1] && state.ball.holder === me.id && Math.abs(me.x) > 10 && buttons.main?.enabled) { mind.x = Math.sign(me.x); plan('main', 0, 0.75); }
  else if (state.lastPlay && state.score[0] > state.score[1] && state.ball.holder === me.id) { out.x = Math.sign(me.x || 1); out.y = 0.3; }
  else if (then.holder === me.id && state.ball.holder === me.id) {
    // Where there is most room a few strides ahead, and rather forwards. They look again as fast as they react.
    if (now >= mind.looks) {
      const x = then.x[me.id], z = then.z[me.id]; let best = -Infinity; mind.looks = now + 0.3;
      for (const way of WAYS) {
        const toX = x + Math.sin(way) * 7, toZ = z - Math.cos(way) * 7; if (Math.abs(toX) > PITCH.halfWidth - 1) continue;
        let near = 9; for (let i = theirs; i < then.x.length; i++) near = Math.min(near, hypot(then.x[i] + then.vx[i] * 0.6 - toX, then.z[i] + then.vz[i] * 0.6 - toZ));
        const worth = near + 5 * Math.cos(way); if (worth > best) { best = worth; mind.way = way; }
      }
    }
    out.x = Math.sin(mind.way); out.y = Math.cos(mind.way);
  } else if (state.attacking === 0) { out.x = 0; out.y = 1; }
  else if (then.holder >= theirs) {
    // Towards where the carrier will be, as far as they can tell.
    const c = then.holder, soon = 0.3 + hypot(then.x[c] - me.x, then.z[c] - me.z) / 9, x = then.x[c] + then.vx[c] * soon - me.x, z = then.z[c] + then.vz[c] * soon - me.z, far = hypot(x, z) || 1;
    out.x = x / far; out.y = -z / far;
  }
  look(match, then);
  return out;
}

/** Somebody who hits everything all the time. */
export function masher(match: Match): Partial<Input> {
  const { state } = match; let mind = minds.get(state);
  if (!mind) minds.set(state, mind = { dice: stream(match.setup.seed, 'masher'), seen: [], step: 0, phase: 'restart', since: 0, tap: null, at: 0, holds: 0, x: 0, y: 0, decided: false, got: 0, had: -1, looks: 0, way: 0 });
  if (mind.step++ % 20 === 0) { mind.x = roll(mind.dice) * 2 - 1; mind.y = roll(mind.dice) * 2 - 1; }
  const { dice } = mind; return { x: mind.x, y: mind.y, main: roll(dice) < 0.5, left: roll(dice) < 0.3, right: roll(dice) < 0.3, read: roll(dice) < 0.3 };
}
