/** When a phone counts as warm, hot and very hot, and what the game then leaves out. A first guess: reports from the phone test will correct it. */
export type Warmth = 0 | 1 | 2 | 3;

/** From where on it is warm, hot and very hot. Android's thermal status runs to 6, a headroom of 1 is where it slows the phone down hard, and the battery is in °C. */
export const LINES = { status: [1, 2, 3], headroom: [0.8, 0.92, 1], battery: [38, 41, 44] } as const;
/** So far below a line it has to be before that counts as cooler, and for so many seconds. */
export const BELOW = { status: 0, headroom: 0.08, battery: 1.5 } as const, FOR = 60;
/** A phone that gets warmer again within so many seconds after it was let go has to wait twice as long the next time, up to the most. Otherwise it would change to and fro all match long. */
export const AGAIN = 300, MOST_FOR = 480;
/** Seconds between two looks at the phone. */
export const LOOKS = 10;

/** The most pictures a second, on Auto and if somebody asked for 60, and the sharpest picture. */
export const HOLDS_BACK = [{ auto: 60, asked: 60, most: 1 }, { auto: 60, asked: 60, most: 0.8 }, { auto: 30, asked: 60, most: 0.8 }, { auto: 30, asked: 30, most: 0.6 }] as const;
