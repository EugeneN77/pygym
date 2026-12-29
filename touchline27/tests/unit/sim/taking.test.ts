import { expect, test } from 'vitest';
import { PITCH } from '../../../src/config/rules';
import { stepTake } from '../../../src/sim/taking';
import { moveBall } from '../../../src/sim/ball';
import { STEP } from '../../../src/sim/flow';
import { openIn } from './driveXV';

/** Somebody of the user's side takes a loose ball so far behind their own line, after a kick by either side. `ends` says that play is over. */
function takesAt(behind: number, by: number, vz = 0): { how: string | null; ends: boolean } {
  const { state } = openIn('sevens'), z = PITCH.halfLength + behind; let how: string | null = null;
  for (const p of state.players) Object.assign(p, { x: 30, z: 0, vx: 0, vz: 0, mode: 'free', onside: true }); Object.assign(state.players[0], { x: 0, z: z + 0.3 });
  state.kick = { by, kind: 'grubber' } as never; Object.assign(state.ball, { holder: -1, state: 'loose', x: 0, y: 0.095, z, vx: 0, vy: 0, vz, last: by, bounces: 3 });
  for (let i = 0; i < 60 && state.phase === 'open' && state.ball.holder < 0; i++) { stepTake(state); if (state.ball.holder < 0) moveBall(state, STEP); for (const e of state.events) if (e.type === 'gather') how = e.how; }
  return { how, ends: state.phase !== 'open' };
}
test('whoever dives on the ball in their own in-goal ends play', () => expect(takesAt(3, 9)).toEqual({ how: 'dive', ends: true }));
test('nobody dives on a ball that is still in play', () => { expect(takesAt(3, 1)).toEqual({ how: 'pickUp', ends: false }); expect(takesAt(-3, 9)).toEqual({ how: 'pickUp', ends: false }); });
test('right on the line the dive and the whistle go together', () => {
  for (let z = -1; z <= 1; z += 0.1) for (const vz of [-1.5, 0, 1.5]) for (const by of [1, 9]) { const { how, ends } = takesAt(z, by, vz); expect(how === 'dive', `${z.toFixed(1)} m behind the line at ${vz} m/s, kicked by ${by}`).toBe(ends); }
});
