/** What differs between Sevens and Fifteens. Everything else is in `rules`. Points, seconds and metres. */
export type Format = 'sevens' | 'fifteens';
export interface Laws {
  readonly perSide: 7 | 15;
  /** Lengths of a match that are on offer, both halves together, and the usual one. */
  readonly minutes: readonly number[]; readonly usual: number;
  /** A ruck is decided no sooner and no later than this. */
  readonly ruckFrom: number; readonly ruckLimit: number;
  /** Seconds in which a kick at goal has to be taken. */
  readonly shotTime: number;
  /** Whether the side that scored kicks off, or the one that conceded. */
  readonly scorersKickOff: boolean;
  /** Kicks at goal are place kicks from a tee instead of drop kicks. */
  readonly tee: boolean;
  /** Extra time: how many minutes a period has in a match of so many, and how many periods are played out before the first points end it. */
  readonly extra: { readonly minutes: number; readonly of: number; readonly before: number };
  /** The full game: contested scrums and lineouts, penalties, drop goals, knock-ons, 50:22. */
  readonly full: boolean;
}
export const LAWS: Readonly<Record<Format, Laws>> = Object.freeze({
  sevens: Object.freeze({ perSide: 7, minutes: [1, 2, 3, 5, 14], usual: 2, ruckFrom: 1.62, ruckLimit: 2.5, shotTime: 30, scorersKickOff: true, tee: false, extra: { minutes: 5, of: 14, before: 0 }, full: false }),
  fifteens: Object.freeze({ perSide: 15, minutes: [1, 2, 3, 5, 10, 20, 40, 80], usual: 10, ruckFrom: 2.55, ruckLimit: 3.4, shotTime: 60, scorersKickOff: false, tee: true, extra: { minutes: 10, of: 80, before: 2 }, full: true }),
} satisfies Record<Format, Laws>);
