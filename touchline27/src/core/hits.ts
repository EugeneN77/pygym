/** How two players meet in a tackle: which of ten ways, where the tackler stands, and what it does to their speed. */
import { timing } from '../config/timing';
import { wrapAngle } from './math';

export type HitId = 'hitFrontLegs' | 'hitFrontWaist' | 'hitFrontChest' | 'hitLeftLegs' | 'hitLeftWaist' | 'hitRightLegs' | 'hitRightWaist' | 'hitBehindLegs' | 'hitBehindWaist' | 'hitBehindChest';
export type HitSide = 'front' | 'left' | 'right' | 'behind';
export type HitHeight = 'legs' | 'waist' | 'chest';

/** Where the tackler stands as the carrier sees it: metres to the right and backwards, and radians turned to the right. */
export interface Hit { id: HitId; side: HitSide; height: HitHeight; x: number; z: number; turn: number }

const hit = (id: HitId, side: HitSide, height: HitHeight, x: number, z: number, turn: number): Hit => ({ id, side, height, x, z, turn });
/** For two players of the reference build. The head always goes to one side: a tackler from ahead passes on the carrier's right. */
export const HITS: Readonly<Record<HitId, Hit>> = {
  hitFrontLegs: hit('hitFrontLegs', 'front', 'legs', 0.319, -0.896, Math.PI),
  hitFrontWaist: hit('hitFrontWaist', 'front', 'waist', 0.281, -0.811, Math.PI),
  hitFrontChest: hit('hitFrontChest', 'front', 'chest', 0.086, -0.542, Math.PI),
  hitLeftLegs: hit('hitLeftLegs', 'left', 'legs', -0.966, 0.194, Math.PI / 2),
  hitLeftWaist: hit('hitLeftWaist', 'left', 'waist', -0.96, 0.21, Math.PI / 2),
  hitRightLegs: hit('hitRightLegs', 'right', 'legs', 0.966, 0.194, -Math.PI / 2),
  hitRightWaist: hit('hitRightWaist', 'right', 'waist', 0.96, 0.21, -Math.PI / 2),
  hitBehindLegs: hit('hitBehindLegs', 'behind', 'legs', 0.259, 1.036, 0),
  hitBehindWaist: hit('hitBehindWaist', 'behind', 'waist', 0.185, 0.834, 0),
  hitBehindChest: hit('hitBehindChest', 'behind', 'chest', 0.16, 0.463, 0),
};

/** Where each side is as the carrier sees it, radians to the right. */
const MIDDLE: Readonly<Record<HitSide, number>> = { front: 0, right: Math.PI / 2, behind: Math.PI, left: -Math.PI / 2 };
/** Heights that part legs from waist and waist from chest, and how much each m/s over 4 takes a tackler lower. */
const LOW = 0.35, HIGH = 0.78, DIVE = 0.04;
/** A choice stands until it is wrong by this much: radians, and height. */
const HOLD = { bearing: 0.15, height: 0.06 };

/**
 * Picks the hit. `bearing` is where the tackler is as the carrier sees it, 0 ahead, positive right. `closing` is m/s.
 * `reachHeight` is 0 (low) to 1 (high). With `previous`, the choice only changes once it is clearly wrong.
 */
export function chooseHit(bearing: number, closing: number, reachHeight: number, previous?: HitId): HitId {
  const b = wrapAngle(bearing), old = previous && HITS[previous], h = reachHeight - (closing - 4) * DIVE;
  const off = (s: HitSide) => Math.abs(wrapAngle(b - MIDDLE[s])), sides = Object.keys(MIDDLE) as HitSide[];
  const side = old && off(old.side) < Math.PI / 4 + HOLD.bearing ? old.side : sides.reduce((a, s) => (off(s) < off(a) ? s : a));
  const low = LOW + (old?.height === 'legs' ? HOLD.height : old ? -HOLD.height : 0), high = HIGH + (old?.height === 'chest' ? -HOLD.height : old ? HOLD.height : 0);
  // Nobody goes for the chest from the side: arms are in the way.
  const height: HitHeight = h < low ? 'legs' : h > high && (side === 'front' || side === 'behind') ? 'chest' : 'waist';
  return `hit${side[0].toUpperCase()}${side.slice(1)}${height[0].toUpperCase()}${height.slice(1)}` as HitId;
}

/** Which hits leave room for which other tackler on the same carrier. Everything else has the two of them inside each other. */
const front: readonly HitId[] = ['hitFrontLegs', 'hitFrontWaist', 'hitFrontChest'], side: readonly HitId[] = ['hitLeftLegs', 'hitLeftWaist', 'hitRightLegs'];
export const ROOM_FOR: Readonly<Record<HitId, readonly HitId[]>> = {
  hitFrontLegs: side, hitFrontWaist: side, hitFrontChest: [...side, 'hitRightWaist', 'hitBehindLegs', 'hitBehindWaist', 'hitBehindChest'],
  hitLeftLegs: [...front, 'hitBehindLegs'], hitLeftWaist: [...front, 'hitRightLegs', 'hitBehindLegs', 'hitBehindWaist', 'hitBehindChest'],
  hitRightLegs: [...front, 'hitLeftWaist'], hitRightWaist: ['hitFrontChest'],
  hitBehindLegs: ['hitFrontChest', 'hitLeftLegs', 'hitLeftWaist'], hitBehindWaist: ['hitFrontChest', 'hitLeftWaist'], hitBehindChest: ['hitFrontChest', 'hitLeftWaist'],
};
/** Furthest round the carrier that a second tackler goes to find room, radians, and what another height than they had in mind counts for. */
const ROUND = 1.3, OTHER_HEIGHT = 0.2;
/** Picks the hit of somebody who joins a tackle: the nearest that has room next to `first`. Null if they would have to go too far round for it. */
export function chooseSecond(first: HitId, bearing: number, closing: number, reachHeight: number): HitId | null {
  const wish = HITS[chooseHit(bearing, closing, reachHeight)]; let best: HitId | null = null, least = Infinity;
  for (const id of ROOM_FOR[first]) {
    const off = Math.abs(wrapAngle(bearing - MIDDLE[HITS[id].side])), cost = off + (HITS[id].height === wish.height ? 0 : OTHER_HEIGHT);
    if (off <= ROUND && cost < least) { least = cost; best = id; }
  }
  return best;
}

/** Share of their speed that the pair keeps when they go to ground, and seconds until they lie still after that. */
const KEEP = 0.42;
export const SLIDE = 0.6;
/** Speed of the pair `t` seconds after the hit, for a carrier who came in at `speed` m/s. */
export function paceAfterHit(speed: number, t: number): number {
  if (t <= 0) return speed;
  const u = Math.min(1, t / timing.fallAfter), held = speed * (1 - (1 - KEEP) * u * (2 - u));
  return t <= timing.fallAfter ? held : speed * KEEP * Math.max(0, 1 - (t - timing.fallAfter) / SLIDE);
}
