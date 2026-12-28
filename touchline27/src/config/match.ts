export type Weather = 'clear' | 'overcast' | 'floodlit' | 'rain';

export const match = Object.freeze({
  /** Any whole number. The same seed always builds the same stadium, crowd and squads. */
  seed: 27,
  weather: 'floodlit' as Weather,
});
