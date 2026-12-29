/** What a referee says with the arms, over whatever the legs do. */
import type { Vec3 } from '../bvh';
import type { RigBody } from './body';
import type { BuiltMove } from './pack';
import { buildMove, type Key, type Reach } from './poseKit';
import type { Take } from './take';

const chest = (at: Vec3, elbow?: Vec3, palm?: Vec3, fingers?: Vec3): Reach => ({ at, space: 'chest', elbow, palm, fingers });
/** Both hands the same, on their own sides. */
const both = (hand: (side: 1 | -1) => Reach): Pick<Key, 'handL' | 'handR'> => ({ handL: hand(-1), handR: hand(1) });
/** Arms on their way back to running. */
const loose = (s: 1 | -1): Reach => chest([s * 0.27, -0.30, -0.27], [s * 0.35, -0.8, 0.6]);
const STILL: Pick<Key, 'spine' | 'chest' | 'head' | 'curl'> = { spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], curl: [0.4, 0.4] };
const START: Key = { t: 0, ...both(loose), ...STILL };
const end = (t: number): Key => ({ t, ...both(loose), ...STILL });

/** A short blast: right hand to the lips, head up a little. */
function whistle(body: RigBody): Take {
  const lips = chest([0.045, 0.250, -0.300], [0.75, -0.6, 0.1], [-0.55, 0.1, 0.85], [-0.55, 0.8, -0.1]);
  return buildMove(body, null, [
    START, { t: 0.28, handR: lips, handL: loose(-1), chest: [-3, 0, 0], head: [-3, 0, 0], curl: [0.4, 0.75] },
    { t: 0.50, handR: lips, chest: [2, 0, 0], head: [-2, 0, 0] }, { t: 0.85, handR: lips, chest: [0, 0, 0], curl: [0.4, 0.75] }, end(1.25),
  ], { seconds: 1.25 });
}
/** An arm up and out to the side that gets the ball. The trunk leans away from it, and the face follows the hand. */
function award(body: RigBody, s: 1 | -1): Take {
  const name = s > 0 ? 'handR' : 'handL', other = s > 0 ? 'handL' : 'handR', open: [number, number] = s > 0 ? [0.4, 0.05] : [0.05, 0.4];
  const out = (up: number) => chest([s * 0.70, up, -0.12], [s * 0.2, -0.9, 0.3], [0, -0.35, -0.95], [s * 0.78, 0.6, -0.1]);
  return buildMove(body, null, [
    { ...START }, { t: 0.16, [name]: chest([s * 0.42, 0.02, -0.34], [s * 0.7, -0.6, 0.3]) }, { t: 0.40, [name]: out(0.48), [other]: loose(s > 0 ? -1 : 1), chest: [-2, s * 5, -s * 4], head: [-3, s * 14, 0], curl: open },
    { t: 1.2, [name]: out(0.495), chest: [-2, s * 4, -s * 4], head: [-3, 0, 0] }, { t: 1.95, [name]: out(0.48), chest: [-2, s * 5, -s * 3], head: [-2, s * 4, 0], curl: open }, end(2.45),
  ], { seconds: 2.45 });
}
/** The arm that every scorer wants to see. */
function tryGiven(body: RigBody): Take {
  const up = (y: number) => chest([0.26, y, -0.03], [0.8, 0, -0.5], [0, 0.1, -1], [0, 1, 0]);
  return buildMove(body, null, [
    START, { t: 0.18, handR: chest([0.36, 0.10, -0.36], [0.8, -0.6, 0.1]) }, { t: 0.44, handR: up(0.80), handL: loose(-1), chest: [-3, 0, -5], head: [-4, 0, 0], curl: [0.4, 0.05] },
    { t: 1.3, handR: up(0.81), chest: [-2, 3, -5], head: [-3, 5, 0] }, { t: 2.1, handR: up(0.80), chest: [-3, 0, -5], head: [-4, 0, 0], curl: [0.4, 0.05] }, { t: 2.35, handR: chest([0.38, 0.12, -0.34], [0.8, -0.6, 0.1]) }, end(2.65),
  ], { seconds: 2.65 });
}
/** A screen drawn in the air: along the top, down the sides, and together again below. */
function screen(body: RigBody): Take {
  const at = (x: number, y: number) => both(s => chest([s * x, y, -0.46], [s * 0.8, -0.6, 0.2], [-s * 0.25, -0.2, -0.95], [-s * 0.1, 0.85, -0.5]));
  const wide = 0.25, high = 0.34, low = 0.02;
  return buildMove(body, null, [
    START, { t: 0.32, ...at(0.055, high), chest: [-2, 0, 0], head: [2, 0, 0], curl: [0.35, 0.35] },
    { t: 0.62, ...at(wide, high) }, { t: 0.72, ...at(wide, high - 0.03) }, { t: 1.02, ...at(wide, low) }, { t: 1.12, ...at(wide - 0.03, low) }, { t: 1.38, ...at(0.055, low), chest: [0, 0, 0], head: [6, 0, 0], curl: [0.35, 0.35] }, end(1.85),
  ], { seconds: 1.85 });
}
/** Forearms crossed low in front, then swept apart with the palms down. Twice, the second time wide. */
function nothing(body: RigBody): Take {
  const cross = both(s => chest([-s * 0.15, s > 0 ? -0.10 : -0.23, s > 0 ? -0.40 : -0.36], [s * 0.7, -0.7, 0.1], [0, -1, -0.1], [-s * 0.85, 0, -0.5]));
  const apart = (x: number, y: number) => both(s => chest([s * x, y, -0.24], [s * 0.5, -0.5, 0.7], [0, -1, -0.15], [s * 0.85, -0.05, -0.5]));
  return buildMove(body, null, [
    START, { t: 0.30, ...cross, chest: [4, 0, 0], head: [2, 0, 0], curl: [0.1, 0.1] }, { t: 0.62, ...apart(0.42, -0.16), chest: [-1, 0, 0], head: [-2, 8, 0] },
    { t: 0.92, ...cross, chest: [4, 0, 0], head: [2, 0, 0] }, { t: 1.26, ...apart(0.52, -0.12), chest: [-2, 0, 0], head: [-2, -8, 0] }, { t: 1.75, ...apart(0.51, -0.13), head: [0, 6, 0], curl: [0.1, 0.1] }, end(2.2),
  ], { seconds: 2.2 });
}

export function signalMoves(body: RigBody): BuiltMove[] {
  const signal = { part: 'upper', blend: 'run' } as const;
  return [
    { id: 'whistle', ...signal, arms: 2, marks: { up: 0.32, down: 0.85 }, take: whistle(body) },
    { id: 'awardL', ...signal, arms: 1, marks: { up: 0.45, down: 1.95 }, take: award(body, -1) },
    { id: 'awardR', ...signal, arms: 2, marks: { up: 0.45, down: 1.95 }, take: award(body, 1) },
    { id: 'signalTry', ...signal, arms: 2, marks: { up: 0.5, down: 2.1 }, take: tryGiven(body) },
    { id: 'signalTmo', ...signal, marks: { up: 0.36, down: 1.42 }, take: screen(body) },
    { id: 'noOffence', ...signal, marks: { up: 0.34, down: 1.75 }, take: nothing(body) },
  ];
}
