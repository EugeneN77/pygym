/** What the choices are called on screen. */
import type { Weather } from '../config/match';
import type { Difficulty } from '../config/skill';
import type { Nation } from '../sim/types';

export const NATIONS: Record<Nation, string> = { RSA: 'South Africa', NZL: 'New Zealand' };
export const WEATHERS: Record<Weather, string> = { clear: 'Clear', overcast: 'Overcast', floodlit: 'Night', rain: 'Rain' };
export const LEVELS: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
