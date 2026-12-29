import type { AgentState } from '../anim/animator';
import { MOVE_IDS, type MoveId, type MoveSet } from '../anim/moves';
import { HITS, type HitId } from '../core/hits';
import { HOLDS } from '../core/holds';
import type { Actor } from './show';

export type ViewName = 'side' | 'front' | 'match';
/** Who takes part in a move, for how long, and what part of the pitch it needs around the first of them. */
export interface Cast {
  actors: Actor[]; seconds: number;
  /** When there is something to see, seconds. */
  from?: number;
  /** Middle of the picture from the first actor, metres right, up and back, and how far round it things happen. */
  centre?: [number, number, number]; radius?: number;
  view?: ViewName;
}

export const ALL_IDS: readonly MoveId[] = Object.values(MOVE_IDS).flat();
const isIn = (group: keyof typeof MOVE_IDS, id: MoveId) => (MOVE_IDS[group] as readonly MoveId[]).includes(id);
const DEG = Math.PI / 180;

const LOOPS: Partial<Record<MoveId, Partial<AgentState>>> = {
  idle: {}, idleReady: { crouch: 1 }, idleHands: { tired: 1 }, walk: { speed: 1.5 }, jog: { speed: 3.5 }, run: { speed: 5.5 }, fast: { speed: 7.5 }, sprint: { speed: 9.5 },
  shuffleL: { speed: 1.6, drift: -90 * DEG, crouch: 0.6 }, shuffleR: { speed: 1.6, drift: 90 * DEG, crouch: 0.6 }, backpedal: { speed: 1.5, drift: 180 * DEG, crouch: 0.6 },
};
/** Builds that usually do something. */
const FORWARD = [0, 1, 2], HALF = 4, BACK = 3, WING = 5;

/** A tackle after `at` seconds, with the tackler coming from where such a tackle comes from. */
export function tackle(id: HitId | 'heldUp', at = 0.6, speed = 5, carrier = BACK, tackler = 1): Actor[] {
  const place = HITS[id as HitId] ?? HITS.hitFrontChest, side = 'side' in place ? place.side : 'front', pace = side === 'behind' ? speed + 1.6 : side === 'front' ? 3 : 4.2;
  // Straight at the carrier, but from behind and the sides led by how far they get.
  const dx = Math.sin(place.turn), dz = -Math.cos(place.turn), gap = 0.25, x = place.x - dx * gap, z = -speed * at + place.z - dz * gap;
  return [
    { state: { speed, build: carrier }, carry: 'right', team: 0, number: 13, hits: [[id, 1, at]] },
    { state: { x: x - dx * pace * at, z: z - dz * pace * at, heading: place.turn, speed: pace, build: tackler, crouch: 0.5 }, team: 1, number: 7 },
  ];
}
/** A whole group, everybody in their place. `drives` is how fast the first team pushes, m/s. */
function group(kind: keyof typeof HOLDS, drives = 0): Actor[] {
  const { builds, team } = {
    ruck: { builds: [BACK, 1, 2, 0, 1, 2, BACK, HALF], team: [0, 0, 0, 0, 1, 1, 1, 0] }, steal: { builds: [BACK, 1], team: [0, 1] },
    scrum: { builds: [0, 1, 0, 0, 1, 0], team: [0, 0, 0, 1, 1, 1] }, lineout: { builds: [1, 2, 0, 1, 2, 0], team: [0, 0, 0, 1, 1, 1] },
    pack: { builds: [0, 1, 0, 2, 2, 1, 1, 3, 0, 1, 0, 2, 2, 1, 1, 3], team: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1] },
    lineFront: { builds: [1, 0, 2, 0, 1, 2, 1, 3, 1, 0, 2, 0, 1, 2, 1, 3], team: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1] }, lineMiddle: { builds: [1, 0, 2, 1, 0, 2, 1, 3, 1, 0, 2, 1, 0, 2, 1, 3], team: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1] },
  }[kind];
  return HOLDS[kind].map((s, i): Actor => {
    const a: Actor = { state: { x: s.x, z: s.z, heading: s.turn, build: builds[i], crouch: s.on === undefined ? 0 : 0.4, speed: 0 }, team: team[i] as 0 | 1, number: i + 1 };
    if (s.on !== undefined) a.binds = [[s.move as MoveId, 0, s.on, s.also ?? s.on, s.grips]];
    else if (s.move !== 'idle') a.plays = [[s.move as MoveId, 0]];
    if (drives && a.binds) { a.state!.drift = team[i] ? Math.PI : 0; a.paces = [[0, 0], [0.9, 0], [1.2, drives]]; }
    return a;
  });
}
/** The ball lies on the ground behind a player who has been tackled. */
const laidBack = (moves: MoveSet, at = 0): Partial<Actor> => ({ carry: 'both', plays: [['presentBall', at]], gives: [[at + moves.get('presentBall').marks.place, 'turf']] });

/** Everybody and everything that a move needs around it. */
export function castFor(id: MoveId, moves: MoveSet): Cast {
  const state = LOOPS[id];
  if (state) return { actors: [{ state: { ...state, build: BACK } }], seconds: state.speed ? Math.min(2.87, 6 / state.speed) : 5, view: id === 'idleHands' || id.startsWith('shuffle') ? 'front' : 'side' };
  const move = moves.get(id), { marks, seconds } = move, START = 0.3, solo = (more: Actor = {}, rest: Partial<Cast> = {}): Cast => ({ actors: [{ plays: [[id, START]], ...more }], seconds: START + seconds + 0.4, ...rest });

  if (id.startsWith('pass') || id.startsWith('offload') || id === 'digPass') {
    const dig = id === 'digPass', short = id.startsWith('passShort'), left = !id.endsWith('R'), s = left ? -1 : 1, far = id.startsWith('offload') ? 2.2 : short ? 5 : 8, takes = moves.get('catchChest').marks.catch;
    const speed = dig ? 0 : 5, leaves = START + marks.release, arrives = leaves + Math.max(0.24, far / 12);
    return { seconds: Math.max(START + seconds, arrives + 0.5), view: 'front', centre: [s * far / 2, 0.95, 0.5], radius: far / 2 + 0.7, actors: [
      { state: { speed, build: HALF }, team: 0, number: 9, plays: [[id, START]], gives: [[leaves, 1]], ...(dig ? { gets: [[START + marks.gather, 'turf']] } : { carry: 'both' }) },
      { state: { x: s * far, z: 0.9, speed: dig ? 0 : speed, build: BACK, heading: 0 }, team: 0, number: 10, plays: [['catchChest', arrives - takes]], gets: [[arrives, 'air']] },
    ] };
  }
  if (id.startsWith('catch')) return solo({ plays: [[id, 0.7]], gets: [[0.7 + marks.catch, 'air']], ...(move.part === 'upper' ? { state: { speed: 4, build: BACK } } : {}) }, { seconds: 0.7 + seconds + 0.3, centre: [0, 1.2, 0], radius: 1.6 });
  if (id === 'pickUp' || id === 'diveOnBall') return solo({ gets: [[START + marks.gather, 'turf']] }, { radius: 1.4 });
  if (isIn('kicking', id)) return solo({ state: { build: HALF }, carry: id === 'placeKick' ? 'none' : 'both', carries: id === 'placeKick' ? [] : [['none', START + marks.drop]] }, { seconds: START + seconds + 0.2, radius: 1.8, centre: [0, 1.2, -0.8] });
  if (isIn('evasion', id)) return solo({ carry: id === 'fendL' ? 'right' : id === 'fendR' ? 'left' : 'right', state: { build: WING, ...(move.part === 'upper' ? { speed: 5.5 } : {}) }, ...(id === 'stumble' ? { carry: 'both' as const } : {}) }, { radius: 1.4, view: /fend|sidestep|cut/.test(id) ? 'front' : 'side' });
  if (id.startsWith('hit') || id === 'heldUp') return { actors: tackle(id as HitId | 'heldUp'), seconds: id === 'heldUp' ? 2.2 : 3.4, from: 0.4, radius: 1.7, centre: [0, 0.8, 0] };
  if (id === 'tackleMiss') return { actors: [{ state: { build: 1 }, team: 1, number: 7, plays: [[id, START]] }, { state: { x: 1.25, z: -7.5, heading: Math.PI, speed: 6.5, build: WING }, team: 0, number: 11, carry: 'left' }], seconds: 1.8, radius: 2, centre: [0.5, 0.8, 0] };
  if (id === 'presentBall') return solo(laidBack(moves, START), { from: START + 0.2, radius: 1.3, centre: [0, 0.4, 0.2] });
  if (id === 'stealAttempt') {
    const [down, comes] = group('steal'), wait = START + marks.grab;
    return { actors: [{ ...down, ...laidBack(moves, -0.4) }, { ...comes, plays: [[id, START]], gets: [[wait, 'turf']] }], seconds: START + seconds + 0.3, radius: 1.5, centre: [0.4, 0.6, 0.4], view: 'front' };
  }
  if (id === 'clearOut' || id === 'bindDrive') {
    const all = group('ruck'); all[0] = { ...all[0], ...laidBack(moves, -0.6) }; all[7] = { ...all[7], plays: [], state: { ...all[7].state, crouch: 1 } };
    return { actors: all, seconds: seconds + 0.2, radius: 2.2, centre: [0.4, 0.7, -1.2] };
  }
  if (id === 'scrumBind' || id === 'scrumDrive') {
    const all = group('scrum', id === 'scrumDrive' ? 0.5 : 0);
    if (id === 'scrumDrive') HOLDS.scrum.forEach((s, i) => { all[i].binds!.push(['scrumDrive', 0.98, s.on!, s.also ?? s.on!, s.grips]); });
    return { actors: all, seconds: id === 'scrumDrive' ? 2.5 : 1.0, from: id === 'scrumDrive' ? 0.9 : 0, radius: 1.8, centre: [0.6, 0.7, -0.7] };
  }
  if (id === 'packBind' || id === 'packDrive') {
    const drives = id === 'packDrive', all = group('pack', drives ? 0.5 : 0);
    if (drives) HOLDS.pack.forEach((s, i) => { all[i].binds!.push([s.move === 'packBind' ? 'packDrive' : 'scrumDrive', 0.98, s.on!, s.also ?? s.on!, s.grips]); });
    return { actors: all, seconds: drives ? 2.5 : 1.0, from: drives ? 0.9 : 0, radius: 2.9, centre: [0.4, 0.7, -0.4] };
  }
  if (id === 'lineoutLift') {
    const throws = moves.get('lineoutThrow').marks.release, arrives = throws + 0.62, jumps = arrives - moves.get('lineoutJump').marks.catch, all = group('lineFront');
    all[0] = { ...all[0], carry: 'both', gives: [[throws, 2]] }; all[2] = { ...all[2], gets: [[arrives, 'air']] };
    for (const i of [1, 2, 3, 9, 10, 11]) { all[i].plays = all[i].plays?.map(([m]) => [m, jumps]); all[i].binds = all[i].binds?.map(([m, , ...on]) => [m, jumps, ...on]); }
    return { actors: all, seconds: jumps + moves.get('lineoutJump').seconds, centre: [3.9, 1.5, 0], radius: 3.9, view: 'match' };
  }
  if (id === 'lineoutThrow' || id === 'lineoutJump') {
    const throws = moves.get('lineoutThrow').marks.release, arrives = throws + 0.62, jumps = arrives - moves.get('lineoutJump').marks.catch, all = group('lineout');
    all[0] = { ...all[0], carry: 'both', gives: [[throws, 1]] }; all[1] = { ...all[1], gets: [[arrives, 'air']] };
    for (const i of [1, 2, 4, 5]) { all[i].plays = all[i].plays?.map(([m]) => [m, jumps]); all[i].binds = all[i].binds?.map(([m, , ...on]) => [m, jumps, ...on]); }
    return { actors: all, seconds: jumps + moves.get('lineoutJump').seconds, centre: [3.2, 1.5, 0], radius: 3.4, view: 'match' };
  }
  if (id.startsWith('getUp')) return solo({ plays: [[id, 0]] }, { seconds: seconds + 0.5, from: 0.3, centre: [0, 0.8, 0] });
  if (id === 'diveScore') return solo({ carry: 'both', state: { build: WING } }, { radius: 1.6, centre: [0, 0.7, 0] });
  if (id === 'touchDown') return solo({ carry: 'both', state: { build: WING }, gives: [[START + marks.ground + 0.04, 'turf']] }, { radius: 1.5 });
  if (id === 'kickerRoutine') return solo({ carry: 'both', state: { build: HALF } });
  if (id === 'tapAndGo') return solo({ carry: 'both', state: { build: HALF } }, { radius: 1.4 });
  const celebrates = id.startsWith('celebrate'), pace = id === 'celebrate1' || id === 'celebrate2' ? 5 : id === 'dejected1' ? 1.3 : 0;
  return solo({ state: { build: celebrates ? WING : FORWARD[1], ...(move.part === 'upper' ? { speed: pace } : {}) } }, { view: 'front', radius: id === 'celebrate3' ? 1.6 : 1.4, centre: [0, celebrates ? 1.2 : 0.95, 0] });
}
