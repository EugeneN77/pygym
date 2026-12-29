/** Which move answers what the rules tell, and where in that move the hands meet the ball. */
import type { MoveId } from '../anim/moves';
import type { SimEvent } from '../sim/types';

/** Where the middle of the ball is when hands and ball meet: metres to the right, up and backwards from the player's place. */
export type Meets = readonly [right: number, up: number, back: number];
export interface Command {
  move: MoveId;
  /** The moment in the move that has to come as many seconds from now as the event says. */
  mark?: string;
  meets?: Meets;
}
const command = (move: MoveId, mark?: string, meets?: Meets): Command => ({ move, mark, meets });

export const CATCHES = {
  chest: command('catchChest', 'catch', [-0.04, 1.10, -0.54]), overhead: command('catchOverhead', 'catch', [0.02, 2.02, -0.24]),
  low: command('catchLow', 'catch', [0, 0.44, -0.37]), jump: command('catchJump', 'catch', [0, 2.66, 0]),
} as const;
const GATHERS = {
  /** On the run, and standing over the ball. */
  pickUp: command('pickUp', 'gather', [0.02, 0.10, -0.26]), stands: command('stealAttempt', 'grab', [0, 0.09, -0.61]), dive: command('diveOnBall', 'gather', [0, 0.095, -0.61]),
} as const;
const TRIES = { dive: command('diveScore', 'ground'), touchDown: command('touchDown', 'ground') } as const;
const EVADES = {
  L: { cut: command('cutL'), sidestep: command('sidestepL'), spin: command('spin'), fend: command('fendL'), stumble: command('stumble') },
  R: { cut: command('cutR'), sidestep: command('sidestepR'), spin: command('spin'), fend: command('fendR'), stumble: command('stumble') },
} as const;
const PASSES = {
  L: { offload: command('offloadL', 'release'), long: command('passLongL', 'release'), short: command('passShortL', 'release') },
  R: { offload: command('offloadR', 'release'), long: command('passLongR', 'release'), short: command('passShortR', 'release') },
} as const;
const KICKS = { chip: command('chip', 'contact'), punt: command('punt', 'contact'), dropKick: command('dropKick', 'contact'), placeKick: command('placeKick', 'contact') } as const;
const MISS = command('tackleMiss'), DIG = command('digPass', 'release');

/** What the player of an event does. `right` says on which side of them whoever gets the ball is, and `slow` that they hardly move. Null for events that change nothing in how anybody moves, or that `HOLDS` answers. */
export function commandFor(e: SimEvent, right: boolean, slow: boolean): Command | null {
  switch (e.type) {
    case 'windUp': return KICKS[e.kick];
    case 'pass': return PASSES[right ? 'R' : 'L'][e.offload ? 'offload' : e.long ? 'long' : 'short'];
    case 'catch': return CATCHES[e.how];
    case 'gather': return e.how === 'dive' ? GATHERS.dive : e.how === 'steal' || slow ? GATHERS.stands : GATHERS.pickUp;
    case 'intercept': return CATCHES.chest;
    case 'miss': return MISS;
    case 'evade': return EVADES[e.side][e.how];
    case 'dig': return DIG;
    case 'try': return e.how === 'tackled' || e.how === 'given' ? null : TRIES[e.how];
    default: return null;
  }
}
