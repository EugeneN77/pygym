/** What the user's thumbs do: which button means what right now, and what happens when it is pressed. */
import { control, drops, kicks, passes, penalties, running } from '../config/play';
import { hypot } from '../core/math';
import { chase, markBall, timeTo } from './chase';
import { STEP } from './flow';
import { canTap, tapContest } from './contest';
import { canDrop, canShootDrop, shootDrop, startAim } from './dropGoal';
import { callCatch, canKick, charge, putOut, ready, startKick } from './kicking';
import { canRun } from './movement';
import { pass, receiverOn, tryIntercept } from './passing';
import { canChoose, choose } from './penalty';
import { canStart } from './restarts';
import { canSkip, skipReview } from './review';
import { canCommit, commit } from './ruck';
import { canShoot, shoot } from './scoring';
import { nextChaser, takeOver } from './selection';
import { lunge } from './tackling';
import type { ButtonId, Buttons, Input, MatchState, PlayerState, Press, Slot } from './types';

const PRESSES: readonly Press[] = ['main', 'left', 'right', 'read', 'skipL', 'skipR'];
const slot = (id: ButtonId, enabled = true): Slot => ({ id, enabled });

/** The buttons as they are now. Null where there is none. */
export function buttonsOf(state: MatchState): Buttons {
  const none: Buttons = { main: null, left: null, right: null, read: null, skipL: null, skipR: null }, ours = state.attacking === 0, { ball } = state, rested = state.turnedFor >= control.rests, calm = state.switchedFor >= control.rests;
  if (state.scored) return state.scored.shown < 0 ? none : { ...none, main: slot('skipReview', canSkip(state)) };
  if (state.review) return { ...none, main: state.review.told ? null : slot('skipReview', canSkip(state)) };
  if (state.phase === 'tackle' && ours && state.hold) {
    const can = !state.hold.offloaded && !state.pass;
    return { ...none, left: slot('offloadL', can && receiverOn(state, 'L') >= 0), right: slot('offloadR', can && calm && receiverOn(state, 'R') >= 0) };
  }
  if (state.phase === 'tackle') return { ...none, main: slot('tackle', false), read: slot('intercept', state.pass !== null) };
  if (state.phase === 'ruck' && state.ruck) return { ...none, main: slot(state.ruck.team === 0 ? 'secure' : 'steal', canCommit(state.ruck, 0)) };
  if (state.setPiece?.contest && !state.next) return { ...none, main: slot(state.setPiece.kind === 'scrum' ? 'drive' : 'jump', canTap(state)) };
  if (canStart(state, 0)) return { ...none, main: slot('kickOff') };
  if (canShoot(state, 0)) return { ...none, main: slot(state.phase === 'conversion' ? 'convert' : 'shoot', state.phaseTime >= control.rests) };
  if (canChoose(state, 0, 'tap')) { const can = state.phaseTime >= penalties.settles; return { ...none, main: slot('penaltyPosts', can && canChoose(state, 0, 'posts')), left: slot('penaltyTap', can), right: slot('penaltyTouch', can) }; }
  if (state.phase !== 'open') return none;
  // A ball on its way to touch or to the posts is out of reach.
  if (state.kick?.launched && (state.kick.out && ball.bounces === 0 || state.kick.goal !== null)) return none;
  if (ball.holder < 0 && ball.state === 'kick') return { ...none, read: slot('catch') };
  if (state.pass && ours) return { ...none, main: slot('kick', false), left: slot('passL', receiverOn(state, 'L') >= 0), right: slot('passR', calm && receiverOn(state, 'R') >= 0), skipL: slot('skipL', receiverOn(state, 'L', undefined, true) >= 0), skipR: slot('skipR', receiverOn(state, 'R', undefined, true) >= 0) };
  const ends = state.lastPlay && state.stickY < -kicks.pullBack;
  if (ball.holder >= 0 && ours) return { ...none, main: slot(ends ? 'kickOut' : 'kick', rested && canKick(state, 0) && (!ends || ready(state))), read: state.aiming ? slot('shootDrop', canShootDrop(state) && drops.aims - state.aiming.left >= control.rests) : canDrop(state, 0) ? slot('dropGoal', rested && ready(state)) : null, left: slot('passL', !state.kick && receiverOn(state, 'L') >= 0), right: slot('passR', calm && !state.kick && receiverOn(state, 'R') >= 0), skipL: slot('skipL', !state.kick && receiverOn(state, 'L', undefined, true) >= 0), skipR: slot('skipR', !state.kick && receiverOn(state, 'R', undefined, true) >= 0) };
  if (!ours) return { ...none, main: slot('tackle', rested), read: slot('intercept'), right: slot('switch', nextChaser(state) >= 0) };
  return none;
}

function press(state: MatchState, id: ButtonId): void {
  switch (id) {
    case 'passL': case 'passR': case 'skipL': case 'skipR': {
      const side = id === 'passL' || id === 'skipL' ? 'L' : 'R', skip = id === 'skipL' || id === 'skipR';
      if (!state.pass) pass(state, side, false, skip); else if (!state.queued) { state.queued = side; state.queuedSkip = skip; }
      return;
    }
    case 'offloadL': case 'offloadR': if (pass(state, id === 'offloadL' ? 'L' : 'R', true)) state.hold!.offloaded = true; return;
    case 'kickOff': startKick(state, 'dropKick', state.stickX, state.stickY < -kicks.pullBack ? 0 : 1); return;
    case 'kick': state.power = kicks.charge * STEP; return;
    case 'kickOut': putOut(state, state.players[state.ball.holder]); return;
    case 'dropGoal': startAim(state); return;
    case 'shootDrop': shootDrop(state); return;
    case 'convert': case 'shoot': shoot(state); return;
    case 'penaltyTap': choose(state, 'tap'); return;
    case 'penaltyTouch': choose(state, 'touch'); return;
    case 'penaltyPosts': choose(state, 'posts'); return;
    case 'skipReview': skipReview(state); return;
    case 'drive': case 'jump': tapContest(state); return;
    case 'catch': callCatch(state); return;
    case 'secure': case 'steal': commit(state, 0); return;
    case 'tackle': lunge(state, state.players[state.selected]); return;
    case 'switch': takeOver(state); return;
    case 'intercept': tryIntercept(state, state.players[state.selected]); return;
  }
}

/** A ball on its way to the user leaves them free to run only as far as their hands still get to it: a pass, a kick by the other side, or one that lies near. */
function keepNear(p: PlayerState, toX: number, toZ: number, seconds: number): void {
  const left = Math.max(STEP, seconds), x = (toX - p.x) / left, z = (toZ - p.z) / left, most = passes.strays + passes.catchReach / 2 / left;
  const offX = p.wishX - x, offZ = p.wishZ - z, off = hypot(offX, offZ); if (off <= most) return;
  p.wishX = x + offX * most / off; p.wishZ = z + offZ * most / off;
}

/** A button acts when it goes down, and only for what it means at that moment. */
export function useButtons(state: MatchState, input: Input): void {
  charge(state, input.main);
  for (const name of PRESSES) {
    const down = input[name], fresh = down && !state.pressed[name];
    state.pressed[name] = down;
    if (!fresh) continue;
    const now = buttonsOf(state)[name];
    if (now?.enabled) press(state, now.id);
  }
}

/** The stick tells the player the user controls where to run. Its speed follows how far it is pushed. Without it, whoever has no ball goes after it. */
export function useStick(state: MatchState, input: Input): void {
  state.stickX = input.x; state.stickY = input.y;
  const p = state.players[state.selected], pushed = hypot(input.x, input.y), share = pushed < running.deadZone ? 0 : Math.min(1, pushed) / pushed, pace = canRun(p) * share;
  p.wishX = input.x * pace; p.wishZ = -input.y * pace; p.look = null;
  const { pass: thrown, kick, landing, ball } = state;
  // A thumb that is between two things does not make a receiver stop: they run onto the ball, and on for a moment.
  if (share === 0 && state.phase === 'open' && (thrown?.to === p.id || ball.holder === p.id && state.caught && state.heldFor < passes.runsOn)) { p.wishX = p.vx; p.wishZ = p.vz; }
  if (thrown?.to === p.id && thrown.wait === 0) keepNear(p, thrown.toX, thrown.toZ, thrown.flight - thrown.time);
  else if (share > 0 && landing && kick && state.players[kick.by].team !== p.team) { const { x, z } = markBall(state); keepNear(p, x, z, landing.in); }
  else if (share > 0 && !landing && state.phase === 'open' && ball.holder < 0 && !thrown && p.onside) {
    const { x, z, vx, vz } = markBall(state), soon = timeTo(p, x, z, vx, vz); if (soon < passes.helps) keepNear(p, x + vx * soon, z + vz * soon, soon);
  }
  if (share === 0 && state.phase === 'open' && state.ball.holder !== p.id && !(state.pass && state.attacking === 0)) chase(p, markBall(state));
}
