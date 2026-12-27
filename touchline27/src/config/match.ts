/** Overcast arrives with stage 1. */
export type Weather = 'clear' | 'floodlit' | 'rain';

export const match = Object.freeze({
  /** Any whole number. The same seed always builds the same stadium, crowd and squads. */
  seed: 27,
  weather: 'floodlit' as Weather,
});
