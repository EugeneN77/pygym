/** Where everybody stands in a ruck, a scrum and a lineout, and who holds on to whom. */

/** The moves that slots use. The numbers of `on` and `also` are places in the same list. */
export type SlotMove = 'presentBall' | 'clearOut' | 'bindDrive' | 'stealAttempt' | 'digPass' | 'scrumBind' | 'scrumDrive' | 'packBind' | 'packDrive' | 'lineoutThrow' | 'lineoutJump' | 'lineoutLift' | 'idle';
/**
 * Where a hand holds on: the part, how far along it from 0 to 1, and which way out of it the palm lies, as the trunk of whoever is
 * held has it: right, up, back.
 */
export interface Grip { part: 'chest' | 'pelvis' | 'thighL' | 'thighR'; along: number; out: readonly [x: number, y: number, z: number] }
/** Left hand, right hand. */
export type Grips = readonly [Grip, Grip];
/**
 * One place: metres to the right and backwards from the middle, as the first team sees it, which attacks towards −z, and radians
 * turned to the right.
 */
export interface Slot {
  role: string;
  move: SlotMove;
  x: number; z: number; turn: number;
  /** The slot whose body the hands bind to, or only the left hand when `also` has another for the right one. */
  on?: number;
  also?: number;
  grips?: Grips;
}

const grip = (part: Grip['part'], along: number, ...out: [number, number, number]): Grip => ({ part, along, out });
const slot = (role: string, move: SlotMove, x: number, z: number, turn: number, on?: number, also?: number, grips?: Grips): Slot =>
  ({ role, move, x, z, turn, ...(on === undefined ? {} : { on }), ...(also === undefined ? {} : { also }), ...(grips === undefined ? {} : { grips }) });
const BACK = Math.PI;

// The places and grips of rucks and scrums were searched for together, over many mixes of builds, until every hand lay on a body
// and nobody was inside anybody. They depend on each other and on the moves: change one, and look for all of them again.
/** In a ruck the heads go past each other on the left. This far beside the middle, metres, and turned away from the other this much. */
const ALONE = 0.267, LEANS = -0.160;
/** From the player on the ground to the first hips, from those to the hips of the other team, and where the next two stand: beside, behind, and turned in. */
const OVER = 1.350, MET = 1.117, BESIDE = 0.691, BEHIND = 0.528, IN = 0.318;
/** Across from the ball to the hips of the player who laid it back. */
const LAID = 0.42;
/** Left arm round the team-mate on that side, right arm over the other team's first. */
const CLEARS: Grips = [grip('chest', 0.637, 0, 0.844, -0.536), grip('chest', 1, 0.932, -0.001, 0.362)];
/** Outer hand on the hip, inner arm over the back. */
const BINDS_L: Grips = [grip('thighL', 0.05, -0.988, 0, 0.157), grip('pelvis', 0.03, 0, -0.256, 0.967)];
const BINDS_R: Grips = [grip('chest', 0.63, 0, -0.405, 0.914), grip('thighR', 0.05, 0.989, 0, 0.149)];
/** In a scrum, metres: how far a front row stands to its own left (they stand a little to the right), between its players, from the middle to the hooker's hips, and how far ahead of those the props' are. */
const PAST = -0.054, ROW = 0.565, ENGAGED = 0.781, AHEAD = 0.151;
const TURNS = { propL: 0.074, hooker: 0.151, propR: 0.085 };
/** Outer arm on the prop they face, inner arm round the hooker, whose own arms go round both props. */
const PROP_L: Grips = [grip('chest', 1, 0.932, -0.106, -0.346), grip('pelvis', 0.048, 0, 0.999, 0.048)];
const HOOKER: Grips = [grip('chest', 0.807, 0, 0.93, -0.366), grip('chest', 0.93, 0, -0.843, 0.537)];
const PROP_R: Grips = [grip('chest', 0.001, 0, 0.998, -0.067), grip('chest', 0.492, 0, 0.726, 0.688)];
/** Behind them, metres to the right of the hooker and back from the middle, and radians: locks, flankers, number eight. The front rows stand a little askew, and so do these. */
const LOCK_L = [-0.344, 1.280, -0.138], LOCK_R = [0.433, 1.251, -0.137], FLANK_L = [-0.998, 1.399, 0.325], FLANK_R = [1.078, 1.251, -0.040], EIGHT = [0.158, 2.135, -0.301];
/** Locks: outer hand on the hips of the prop in front, inner arm over the other lock, one at the shoulders and one at the waist. Flankers: the thigh of the prop, and over the lock. The number eight has a lock on each arm. */
const LOCKS_L: Grips = [grip('pelvis', 0.000, 0, -0.970, 0.244), grip('chest', 0.302, 0, 0.594, 0.804)];
const LOCKS_R: Grips = [grip('pelvis', 0.546, 0, 0.798, 0.602), grip('pelvis', 1.000, 0, -1.000, -0.010)];
const FLANKS_L: Grips = [grip('thighL', 0.397, -0.694, 0, 0.720), grip('chest', 0.421, 0, 0.805, 0.594)];
const FLANKS_R: Grips = [grip('chest', 0.637, 0, 0.540, -0.842), grip('thighR', 0.346, 0.870, 0, 0.493)];
const EIGHTS: Grips = [grip('pelvis', 0.435, 0, -0.183, 0.983), grip('pelvis', 0.264, 0, -0.983, 0.182)];

/** The three of a team in a ruck, `n` the first of them and `o` the first of the other team. `s` is 1 for the first team, −1 for the other. */
const ruck = (first: string, s: 1 | -1, z: number, n: number, o: number): Slot[] => {
  const back = s > 0 ? 0 : BACK;
  return [
    slot(first, 'clearOut', -ALONE * s, z, back + LEANS, n + 1, o, CLEARS),
    slot('bindL', 'bindDrive', -(ALONE + BESIDE) * s, z + BEHIND * s, back + IN, n, undefined, BINDS_L),
    slot('bindR', 'bindDrive', (BESIDE - ALONE) * s, z + BEHIND * s, back - IN, n, undefined, BINDS_R),
  ];
};
/** A front row, told the same way. */
const row = (s: 1 | -1, n: number, o: number): Slot[] => {
  const back = s > 0 ? 0 : BACK;
  return [
    slot('propL', 'scrumBind', -(ROW + PAST) * s, (ENGAGED - AHEAD) * s, back + TURNS.propL, o + 2, n + 1, PROP_L),
    slot('hooker', 'scrumBind', -PAST * s, ENGAGED * s, back + TURNS.hooker, n, n + 2, HOOKER),
    slot('propR', 'scrumBind', (ROW - PAST) * s, (ENGAGED - AHEAD) * s, back + TURNS.propR, n + 1, o, PROP_R),
  ];
};

/** Eight of a side, `n` the first of them and `o` the first of the other one. */
const eight = (s: 1 | -1, n: number, o: number): Slot[] => {
  const behind = (role: string, [x, z, turn]: readonly number[], on: number, also: number, grips: Grips): Slot => slot(role, 'packBind', (x - PAST) * s, z * s, (s > 0 ? 0 : BACK) + turn, n + on, n + also, grips);
  return [...row(s, n, o), behind('lockL', LOCK_L, 0, 4, LOCKS_L), behind('lockR', LOCK_R, 3, 2, LOCKS_R), behind('flankerL', FLANK_L, 0, 3, FLANKS_L), behind('flankerR', FLANK_R, 4, 2, FLANKS_R), behind('eight', EIGHT, 3, 4, EIGHTS)];
};
/** From a jumper to the lifter in front and to the one behind: along the line, across it, and turned to the right, metres and radians. */
const FRONT = [0.746, -0.183, 0.171], REAR = [0.658, 0.274, 0.232];
/** Hands on the thighs. The lifter in front has the left hand on the right leg. */
const FRONTS: Grips = [grip('thighR', 0.162, 0.236, 0, -0.972), grip('thighL', 0.421, -0.317, 0, -0.948)], REARS: Grips = [grip('thighL', 0.446, -0.430, 0, 0.903), grip('thighR', 0.348, 0.023, 0, 1.000)];
/** Thrower or marker, front lifter, jumper, back lifter, and the four others of a line with the jumpers so far from the touchline. */
const line = (jumps: number, others: readonly number[]): Slot[] => [1, -1].flatMap((s, t) => [
  t === 0 ? slot('thrower', 'lineoutThrow', 0, 0, BACK / 2) : slot('marker', 'idle', 1.6, -1.6, -BACK / 2),
  slot('front', 'lineoutLift', jumps - FRONT[0], 0.5 * s + FRONT[1], BACK / 2 + FRONT[2], t * 8 + 2, undefined, FRONTS), slot('jumper', 'lineoutJump', jumps, 0.5 * s, -BACK / 2), slot('lifter', 'lineoutLift', jumps + REAR[0], 0.5 * s + REAR[1], -BACK / 2 + REAR[2], t * 8 + 2, undefined, REARS),
  ...others.map(x => slot('line', 'idle', x, 0.5 * s, -BACK / 2)),
]);

/** First team first, then the other one. The ball of a player who is down lies 0.54 m behind the middle. */
export const HOLDS = {
  /** A ruck that both teams have joined, driven just past the player on the ground, so that the scrum-half can get at the ball. */
  ruck: [slot('tackled', 'presentBall', -ALONE - LAID, 0, 0), ...ruck('clear', 1, -OVER, 1, 4), ...ruck('counter', -1, -OVER - MET, 4, 1), slot('half', 'digPass', -ALONE, 1.12, 0)],
  /** The first defender over a player who is down, before anybody comes to clear them away: beside the head, reaching across. */
  steal: [slot('tackled', 'presentBall', -ALONE - LAID, 0, 0), slot('steal', 'stealAttempt', 0.666 - ALONE, 0.50, -1.64)],
  /** Three against three: left prop, hooker, right prop. These are always forwards, builds 0 to 2. */
  scrum: [...row(1, 0, 3), ...row(-1, 3, 0)],
  /** Eight against eight in a 3–2–3: front row, locks, flankers, number eight. */
  pack: [...eight(1, 0, 8), ...eight(-1, 8, 0)],
  /** Seven in the line, and the jumper of each side lifted from the front and from behind: near the thrower, or further back. */
  lineFront: line(6, [7.9, 9.1, 10.3, 11.5]), lineMiddle: line(8.6, [5.3, 6.5, 10.6, 11.8]),
  /** The touchline is on the left and the ball goes to the right. The lifter stands behind the jumper, who faces the throw. */
  lineout: [
    slot('thrower', 'lineoutThrow', 0, 0, BACK / 2), slot('jumper', 'lineoutJump', 6, 0.5, -BACK / 2), slot('lifter', 'lineoutJump', 6.52, 0.5, -BACK / 2, 1),
    slot('marker', 'idle', 1.6, -1.4, -BACK / 2), slot('jumper', 'lineoutJump', 6, -0.5, -BACK / 2), slot('lifter', 'lineoutJump', 6.52, -0.5, -BACK / 2, 4),
  ],
} satisfies Record<string, readonly Slot[]>;
