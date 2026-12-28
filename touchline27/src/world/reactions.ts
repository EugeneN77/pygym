/** What the people in the stands make of the match. The shader takes its numbers from here, so whatever is tested is what is drawn. */
import { smoothstep } from '../core/math';

export const REACTION_KINDS = ['try', 'break', 'hit', 'kick', 'late'] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];
/** Whom somebody is for: the team that did it, the other one, or nobody. */
export type Allegiance = 'for' | 'against' | 'others';
export interface Feeling {
  /** Share of these people who get to their feet. */
  up: number;
  /** Share of those who leap with their arms up, and share of the rest who clap. Whoever does neither waves. */
  leap: number; clap: number;
  /** Share of those still sitting who hold their heads. */
  sink: number;
}
interface Reaction extends Record<Allegiance, Feeling> {
  /** Seconds to get going, to keep it up and to settle down again. */
  rise: number; hold: number; fall: number;
  /** Metres it reaches. 0 is all round the stadium. */
  reach: number;
}

const feels = (up: number, leap: number, clap: number, sink = 0): Feeling => ({ up, leap, clap, sink });
export const REACTIONS: Record<ReactionKind, Reaction> = {
  try: { rise: 0.5, hold: 3.8, fall: 3, reach: 0, for: feels(0.96, 0.75, 0.55), against: feels(0.06, 0, 1, 0.6), others: feels(0.55, 0.08, 0.92) },
  break: { rise: 0.7, hold: 2.2, fall: 2.4, reach: 0, for: feels(0.72, 0.18, 0.25), against: feels(0.3, 0, 0, 0.15), others: feels(0.4, 0, 0.4) },
  hit: { rise: 0.35, hold: 0.9, fall: 1.6, reach: 55, for: feels(0.55, 0.3, 0.6), against: feels(0.1, 0, 0, 0.35), others: feels(0.25, 0, 1) },
  kick: { rise: 0.5, hold: 2.4, fall: 2.4, reach: 0, for: feels(0.7, 0.25, 0.8), against: feels(0.04, 0, 1, 0.3), others: feels(0.35, 0, 1) },
  late: { rise: 0.6, hold: 7, fall: 6, reach: 0, for: feels(0.97, 0.55, 0.6), against: feels(0.2, 0, 1, 0.55), others: feels(0.75, 0.03, 0.97) },
};

/** Seconds before anybody moves, metres that count as right beside it, and metres a second that it spreads. */
export const SPREAD = { first: 0.1, beside: 12, speed: 42 };
export const feeling = (kind: ReactionKind, side: Allegiance): Feeling => REACTIONS[kind][side];
/** Seconds until somebody so many metres away reacts. */
export const delay = (metres: number): number => SPREAD.first + Math.max(0, metres - SPREAD.beside) / SPREAD.speed;
/** How strongly somebody reacts so long after it reached them, 0 to 1. */
export function strength(kind: ReactionKind, seconds: number, metres: number): number {
  const { rise, hold, fall, reach } = REACTIONS[kind];
  return smoothstep(0, rise, seconds) * (1 - smoothstep(hold, hold + fall, seconds)) * (reach ? 1 - smoothstep(reach * 0.5, reach, metres) : 1);
}

/** Reactions that can go on at the same time. */
export const AT_ONCE = 4;
/** Poses on the sheet, from the top row down. */
export const POSES = ['sit', 'sink', 'stand', 'leap', 'clapOpen', 'clapShut', 'waveLeft', 'waveRight'] as const;
/** People on the sheet, and the metres each of them has to themselves. */
export const SHEET = { people: 12, width: 1, height: 2.3 };

const f = (x: number): string => x.toFixed(4);
/**
 * `react(place, who, up, how, sink)` gives the share on their feet around somebody, how those behave (leap and clap) and the share of
 * the others who hold their heads. `who` is: how soon somebody gets up, their picture, whom they are for (0, 1, or 2 for nobody), and their own time.
 */
export const REACTION_GLSL = /* glsl */`
  uniform float uTime, uMood;
  uniform vec4 uWhere[${AT_ONCE}], uCurve[${AT_ONCE}], uFeel[${AT_ONCE * 3}];
  void react(vec2 place, vec4 who, out float up, out vec2 how, out float sink) {
    float calm = uMood; up = 0.0; how = vec2(-1.0); sink = 0.0;
    for (int i = 0; i < ${AT_ONCE}; i++) {
      vec4 at = uWhere[i], c = uCurve[i], feel = uFeel[i * 3 + int(who.z + 0.5)];
      float far = distance(place, at.xy), s = uTime - at.z - ${f(SPREAD.first)} - max(0.0, far - ${f(SPREAD.beside)}) / ${f(SPREAD.speed)} - who.w * 0.4;
      float e = smoothstep(0.0, c.x, s) * (1.0 - smoothstep(c.y, c.y + c.z, s)) * (c.w > 0.0 ? 1.0 - smoothstep(c.w * 0.5, c.w, far) : 1.0);
      if (e * feel.x > up) { up = e * feel.x; how = feel.yz; }
      sink = max(sink, e * feel.w); calm *= 1.0 - e * feel.w;
    }
    if (calm > up) { up = calm; how = vec2(-1.0); }
  }`;
