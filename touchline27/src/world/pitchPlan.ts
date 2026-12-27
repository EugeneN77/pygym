/** Metres. Halfway is z = 0, the middle of the pitch is x = 0. */
export const PITCH = Object.freeze({ halfLength: 50, halfWidth: 34, inGoal: 7, twentyTwo: 28 });

export const POSTS = Object.freeze({ gap: 5.6, crossbar: 3.0, height: 16 });

export interface Line {
  /** Direction the line runs: x across the pitch, z along it. */
  along: 'x' | 'z';
  /** Position on the other axis. */
  at: number;
  from: number;
  to: number;
  /** Metres painted, then metres left out. Missing for a solid line. */
  dash?: readonly [on: number, off: number];
}

/** Painted width of every line, metres. */
export const LINE_WIDTH = 0.1;

export function pitchLines(): Line[] {
  const { halfLength, halfWidth, inGoal, twentyTwo } = PITCH, dead = halfLength + inGoal;
  const across = (at: number, dash?: Line['dash']): Line => ({ along: 'x', at, from: -halfWidth, to: halfWidth, dash });
  const along = (at: number, reach: number, dash?: Line['dash']): Line => ({ along: 'z', at, from: -reach, to: reach, dash });
  return [
    across(0),
    ...[twentyTwo, halfLength, dead].flatMap(z => [across(-z), across(z)]),
    ...[10, halfLength - 5].flatMap(z => [across(-z, [2, 2]), across(z, [2, 2])]),
    along(-halfWidth, dead), along(halfWidth, dead),
    ...[halfWidth - 5, halfWidth - 15].flatMap(x => [along(-x, halfLength, [1, 4]), along(x, halfLength, [1, 4])]),
  ];
}
