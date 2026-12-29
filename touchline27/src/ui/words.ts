/** What the choices are called on screen. */
import type { Format } from '../config/laws';
import type { Weather } from '../config/match';
import type { Difficulty } from '../config/skill';

export const FORMATS: Record<Format, string> = { sevens: 'Sevens', fifteens: 'Fifteens' };
export const WEATHERS: Record<Weather, string> = { clear: 'Clear', overcast: 'Overcast', floodlit: 'Night', rain: 'Rain' };
export const LEVELS: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
