/** Where everybody stands when play starts again: metres to the right as the team sees it, and forwards from the mark, by shirt. */
import type { Format } from '../config/laws';

export type Place = readonly [right: number, ahead: number];
/** Shirts 9 to 15 in Sevens, 1 to 15 in Fifteens. */
export type Places = Readonly<Record<Format, readonly Place[]>>;

/** The side that kicks. The kicker's own place is a little behind the mark. */
export const KICKS: Places = {
  sevens: [[-16, -1.6], [0, -2.6], [-27, -1.6], [-8, -1.6], [8, -1.6], [26, -1.6], [15, -10]],
  fifteens: [[-9, -1.6], [-12, -1.8], [-15, -1.6], [-18, -1.8], [-21, -1.6], [-24, -1.8], [-6, -1.8], [-27, -1.6], [-9, -9], [0, -2.6], [-31, -1.8], [8, -1.6], [16, -1.8], [27, -1.6], [7, -19]],
};
/** The side that waits for the kick. */
export const RECEIVES: Places = {
  sevens: [[0, -20], [-12, -29], [-24, -31], [-9, -13], [8, -13], [21, -29], [4, -38]],
  fifteens: [[-10, -12], [-4, -16], [5, -12], [-14, -17], [10, -17], [-20, -13], [17, -13], [-2, -23], [4, -28], [-10, -31], [-26, -30], [-17, -24], [15, -25], [26, -29], [5, -38]],
};
/** A tap: shirt 9 has the ball, and the others are behind them. */
export const TAPS: Places = {
  sevens: [[0, 0], [7, -3], [-17, -8], [-7, -3], [13, -6], [21, -9], [-10, -14]],
  fifteens: [[-3, -2.5], [2.5, -2.5], [-5.5, -4], [5, -4], [-8, -5.5], [7.5, -5.5], [-11, -7], [0.5, -5], [0, 0], [10, -9], [-25, -13], [17, -11.5], [23, -14], [28, -17], [-14, -16]],
};
export const AWAITS: Places = {
  sevens: [[0, -11.5], [-7, -11], [-23, -12.5], [7, -11], [14, -11.5], [23, -12.5], [0, -25]],
  fifteens: [[-2, -11], [2, -11], [-6, -11], [6, -11], [-10, -11.3], [10, -11.3], [-14, -11.6], [14, -11.6], [0, -15], [-18.5, -12], [-26, -14], [18.5, -12], [23.5, -12.5], [28, -15], [0, -28]],
};
/** A kick at goal: they watch the kicker, who is shirt 10 and has a place of their own. No two are as far aside and as far back, so that all of them can stand on either side. */
export const WATCH: Places = {
  sevens: [[-9, -6], [0, 0], [-16, -9], [-4, -9], [5, -10], [15, -8], [10, -13]],
  fifteens: [[-6, -7], [-9, -9], [-12, -7.5], [-15, -10], [-18, -8], [7, -10], [10, -12], [13, -9.5], [-3, -12], [0, 0], [-22, -11], [16, -13], [19, -10.5], [23, -13], [4, -16]],
};
