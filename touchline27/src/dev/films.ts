import type { MoveId, MoveSet } from '../anim/moves';
import { HITS, type HitId } from '../core/hits';
import { castFor, tackle, type Cast, type ViewName } from './casts';
import type { Actor } from './show';

/** One piece of a film, from `from` to `to` seconds of its show. */
export interface Scene { label: string; cast: Cast; from: number; to: number; view: ViewName }
export const FILMS = ['sprint', 'passKick', 'tackles', 'getUps'] as const;
export type Film = (typeof FILMS)[number];

const PASSES: [MoveId, string][] = [['passLongL', 'Long pass'], ['passShortR', 'Short pass'], ['offloadL', 'Offload'], ['digPass', 'Pass off the ground'], ['catchOverhead', 'High catch']];
const KICKS: [MoveId, string][] = [['punt', 'Punt'], ['chip', 'Chip kick'], ['dropKick', 'Drop kick'], ['placeKick', 'Place kick']];
/** Pace of the carrier and builds of carrier and tackler, so that no two tackles are alike. */
const TACKLES: Record<HitId, [string, number, number, number]> = {
  hitFrontLegs: ['Front, legs', 6, 3, 1], hitFrontWaist: ['Front, waist', 5, 5, 2], hitFrontChest: ['Front, chest', 4, 3, 0], hitLeftLegs: ['Left, legs', 7, 5, 4], hitLeftWaist: ['Left, waist', 5.5, 3, 1],
  hitRightLegs: ['Right, legs', 7, 3, 3], hitRightWaist: ['Right, waist', 5.5, 5, 1], hitBehindLegs: ['Behind, legs', 7, 5, 3], hitBehindWaist: ['Behind, waist', 6.5, 4, 1], hitBehindChest: ['Behind, chest', 6, 3, 2],
};
const HIT_AT = 0.6;
/** Where on the pitch it all happens: in the sun. */
const SPOT = 30;
/** Passes go across the picture, which is wider than it is high. */
const WIDE = 0.62;
const whole = (moves: MoveSet, [id, label]: [MoveId, string]): Scene => { const cast = castFor(id, moves); if (cast.actors.length > 1) cast.radius = Math.max(1.35, cast.radius! * WIDE); return { label, cast, from: cast.from ?? 0, to: cast.seconds, view: cast.view ?? 'side' }; };
const hit = (id: HitId, from: number, to: number): Scene => {
  const [label, speed, carrier, tackler] = TACKLES[id];
  return { label, from, to, view: HITS[id].side === 'left' || HITS[id].side === 'right' ? 'front' : 'side', cast: { actors: tackle(id, HIT_AT, speed, carrier, tackler), seconds: to, radius: 1.5, centre: [0, 0.75, 0] } };
};

/** The carrier is brought down and still gets the ball away to somebody who runs along. */
function inTackle(moves: MoveSet): Scene {
  const speed = 5, away = -2, late = 0.28, leaves = HIT_AT + late + moves.get('offloadL').marks.release, arrives = leaves + 0.26, [carrier, tackler] = tackle('hitRightWaist', HIT_AT, speed, 3, 1);
  const actors: Actor[] = [{ ...carrier, plays: [['offloadL', HIT_AT + late]], gives: [[leaves, 2]] }, tackler,
    { state: { x: away, z: 0.7 - speed * HIT_AT, speed, build: 5 }, paces: [[0, speed], [HIT_AT, speed], [arrives, 3], [arrives + 0.6, 6]], team: 0, number: 11, plays: [['catchChest', arrives - moves.get('catchChest').marks.catch]], gets: [[arrives, 'air']] }];
  return { label: 'Offload in the tackle', from: 0, to: 2.6, view: 'front', cast: { actors, seconds: 2.6, centre: [-0.9, 0.85, -0.6], radius: 1.95 } };
}

/** What the owner is asked to look at. */
export function filmOf(name: Film, moves: MoveSet): Scene[] {
  const scenes = scenesOf(name, moves);
  for (const { cast } of scenes) for (const a of cast.actors) a.state = { ...a.state, z: (a.state?.z ?? 0) + SPOT };
  return scenes;
}
function scenesOf(name: Film, moves: MoveSet): Scene[] {
  if (name === 'passKick') return [...PASSES, ...KICKS].map(m => whole(moves, m)).toSpliced(3, 0, inTackle(moves));
  if (name === 'tackles') return (Object.keys(TACKLES) as HitId[]).map(id => hit(id, 0, 2.7));
  if (name === 'getUps') return (['hitFrontWaist', 'hitLeftLegs', 'hitBehindChest'] as const).map(id => hit(id, 0.8, 4.8));
  const go = 0.8, runs = go + moves.get('start').seconds, brakes = 5.2, cuts = 6.1, away = cuts + moves.get('cutL').seconds;
  return [{ label: 'Standing start, sprint, cut', from: 0, to: 9, view: 'side', cast: {
    seconds: 9, radius: 1.7, centre: [0, 0.95, 0],
    actors: [{ state: { build: 5 }, team: 0, number: 11, carry: 'left', plays: [['start', go], ['cutL', cuts]], paces: [[0, 0], [go, 0], [runs, 3.6], [runs + 2.2, 8.6], [brakes - 0.5, 9.6], [brakes, 9.6], [cuts, 5], [away, 5.3], [away + 1.6, 8.6], [10, 9]] }],
  } }];
}
