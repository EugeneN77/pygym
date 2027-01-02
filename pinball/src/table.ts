// The table as plain data. Physics and visuals both read this file.
// Units are roughly inches. x runs right, y runs up the table, (0,0) is the middle of the drain.
export type P = [number, number];
export type Layer = 0 | 1; // 0 = playfield, 1 = raised ramp and deck
export interface Wall { pts: P[]; layer: Layer; style: 'rail' | 'rubber' | 'ramp' | 'none' }

const D = Math.PI / 180;
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 24): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * D;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
export const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [-x, y]);

export const BALL_R = 0.45;
export const WALL_R = 0.1;
export const PLUNGER: P = [8.56, 1.7];
export const DRAIN_Y = -1.3;
export const TOP: P = [0.45, 22.6]; // centre of the big top arcs
export const RAMP = { c: [-5.7, 15.6] as P, r0: 2.3, r1: 4.1, a0: 14, a1: 180, top: 110, h: 1.7 };

const outerArc = arc(...TOP, 8.8, 0, 118, 48);
const laneArc = arc(...TOP, 7.42, 0, 112, 44);
export const GATE: [P, P] = [laneArc[laneArc.length - 1], outerArc[outerArc.length - 1]];

/** Solid plastic islands: collide along their outline, drawn as raised plates. */
export const SOLIDS: { pts: P[]; name: string }[] = [
  { name: 'right', pts: [...arc(...TOP, 7.42, 0, -20, 8), [6.5, 18.4], [5.6, 16.2], [5.35, 15.2], [5.35, 12.8], [6.9, 12.5], [6.95, 10.9], [6.0, 10.35], [6.3, 9.8], [7.87, 8.8]] },
  { name: 'orbit', pts: [...arc(...TOP, 6, 58, -30, 24), [4.6, 19.0], [3.8, 19.2], [4.4, 20.8], [4.75, 23], [4.3, 25], [3.4, 26.2], [2.4, 26.1], [2.4, 27.15]] },
  { name: 'topTargets', pts: [[-4.2, 25.0], [-2.3, 26.2], [-2.25, 27.8], [-3.5, 28.4], [-4.4, 27.5]] },
  { name: 'mission', pts: [[-1.3, 19.5], [1.1, 18.9], [1.25, 19.5], [0, 20.6], [-1.3, 20.0]] },
  { name: 'left', pts: [[-7.55, 19.7], [-7.55, 24.2], [-7.2, 24.6], [-6.75, 24], [-6.5, 20.8], [-4.4, 19.4], [-5.7, 19.6]] },
  { name: 'slingL', pts: [[-5, 7.5], [-5, 4.9], [-3.3, 3.7]] },
  { name: 'slingR', pts: [[5, 7.5], [3.3, 3.7], [5, 4.9]] },
];

export const DECK_L: P[] = [[-9.8, 15.6], [-9.65, 11.2], [-9.1, 10], [-7.65, 9.2], [-7.65, 7.3]];
export const DECK_R: P[] = [[-8.0, 15.6], [-7.6, 15.2], [-6.4, 14], [-5.95, 12.8], [-5.95, 10.9], [-6.35, 9.4], [-6.35, 7.3]];
const rampOuter = arc(...RAMP.c, RAMP.r1, RAMP.a0, RAMP.a1, 32);
const rampInner = arc(...RAMP.c, RAMP.r0, RAMP.a0, RAMP.a1, 28);
const railR: P[] = [[6.4, 7.6], [6.4, 4.1], [3.95, 2.1]];

export const WALLS: Wall[] = [
  { layer: 0, style: 'rail', pts: [[9.25, 0.6], [9.25, 22.6], ...outerArc, ...arc(-6.1, 28.6, 2.95, 37, 180, 20), [-9.05, 19.8], [-7.55, 19.7]] },
  { layer: 0, style: 'rail', pts: [[7.87, -0.5], [7.87, 22.6], ...laneArc] },
  { layer: 0, style: 'rail', pts: arc(...RAMP.c, RAMP.r1, RAMP.a0, 100, 20) },
  { layer: 0, style: 'rail', pts: [[-3.47, 16.16], [-4.35, 14.7], [-6.0, 17.4], [-6.3, 17.75], [-7.0, 17.6], [-7.35, 16.7], [-5.45, 13.6], [-5.35, 9.9], [-6.0, 9.1], [-8.2, 8.7], [-9.05, 7.9], [-9.05, 2.2], [-4.3, -1.3]] },
  { layer: 0, style: 'rail', pts: [[7.87, 2.2], [4.3, -1.3]] },
  { layer: 0, style: 'rail', pts: [[-7.6, 7.6], [-7.6, 5.0], [-3.95, 2.1]] },
  { layer: 0, style: 'rail', pts: [[-6.3, 7.5], [-6.3, 5.9]] },
  { layer: 0, style: 'rail', pts: railR },
  { layer: 0, style: 'rubber', pts: [[-0.77, 26.2], [-0.77, 27.8]] },
  { layer: 0, style: 'rubber', pts: [[0.8, 26.2], [0.8, 27.8]] },
  { layer: 1, style: 'ramp', pts: [...rampOuter, ...DECK_L] },
  { layer: 1, style: 'ramp', pts: [...rampInner, ...DECK_R] },
];

export interface Bumper { p: P; r: number; layer: Layer }
export const BUMPERS: Bumper[] = [
  { p: [-1.7, 23.4], r: 0.95, layer: 0 }, { p: [1.6, 24.1], r: 0.95, layer: 0 },
  { p: [0, 20.8], r: 0.95, layer: 0 }, { p: [-6.6, 28.8], r: 0.95, layer: 0 },
  { p: [-9.1, 12.4], r: 0.55, layer: 1 }, { p: [-6.65, 12.9], r: 0.55, layer: 1 }, { p: [-7.75, 10.9], r: 0.55, layer: 1 },
];
export const SLINGS: { a: P; b: P; n: P }[] = [
  { a: [-4.75, 7.0], b: [-3.5, 4.2], n: [0.913, 0.408] },
  { a: [4.75, 7.0], b: [3.5, 4.2], n: [-0.913, 0.408] },
];

export type Bank = 'mission' | 'relay' | 'cargo' | 'shield';
export interface Target { a: P; b: P; n: P; bank: Bank }
const bank = (name: Bank, a: P, b: P, n: P): Target[] => [0, 1, 2].map((i) => {
  const at = (t: number): P => [a[0] + (b[0] - a[0]) * t + n[0] * 0.18, a[1] + (b[1] - a[1]) * t + n[1] * 0.18];
  return { bank: name, n, a: at(i / 3 + 0.04), b: at((i + 1) / 3 - 0.04) };
});
export const TARGETS: Target[] = [
  ...bank('mission', [-1.3, 19.5], [1.1, 18.9], [-0.243, -0.97]),
  ...bank('relay', [-4.2, 25.0], [-2.3, 26.2], [0.534, -0.845]),
  ...bank('cargo', [5.35, 15.1], [5.35, 12.9], [-1, 0]),
  ...bank('shield', [-5.4, 13.1], [-5.37, 10.5], [1, 0]),
];

export type RollId = 'lane0' | 'lane1' | 'lane2' | 'outL' | 'retL' | 'inL' | 'inR' | 'outR' | 'orbit' | 'deck0' | 'deck1' | 'deck2' | 'ramp';
export interface Roll { id: RollId; p: P; r: number; layer: Layer }
export const ROLLS: Roll[] = [
  { id: 'lane0', p: [-1.5, 27], r: 0.6, layer: 0 }, { id: 'lane1', p: [0, 27], r: 0.6, layer: 0 }, { id: 'lane2', p: [1.6, 27], r: 0.6, layer: 0 },
  { id: 'outL', p: [-8.3, 6.4], r: 0.7, layer: 0 }, { id: 'retL', p: [-6.95, 6.3], r: 0.6, layer: 0 }, { id: 'inL', p: [-5.65, 6.4], r: 0.65, layer: 0 },
  { id: 'inR', p: [5.7, 6.4], r: 0.65, layer: 0 }, { id: 'outR', p: [7.15, 6.4], r: 0.7, layer: 0 },
  { id: 'orbit', p: [7.15, 22.6], r: 0.8, layer: 0 },
  { id: 'deck0', p: [-8.9, 14.8], r: 0.5, layer: 1 }, { id: 'deck1', p: [-7.7, 14.4], r: 0.5, layer: 1 }, { id: 'deck2', p: [-6.7, 11.5], r: 0.5, layer: 1 },
];

export type HoleId = 'wormA' | 'wormB' | 'hyper';
export const HOLES: { id: HoleId; p: P; out: P }[] = [
  { id: 'wormA', p: [-8.3, 20.55], out: [1, 42] },
  { id: 'wormB', p: [-6.6, 16.75], out: [19, -24] },
  { id: 'hyper', p: [6.25, 11.6], out: [-30, 5] },
];

export const FLIPPER = { px: 3.85, py: 1.6, len: 2.75, r0: 0.38, r1: 0.22, rest: -28 * D, up: 30 * D, speedUp: 34, speedDown: 16 };
