/** What the player chose, kept on the phone. Nothing that comes from there is trusted. */
import { LAWS, type Format } from '../config/laws';
import { LIGHT } from '../config/light';
import type { View } from '../config/camera';
import type { Weather } from '../config/match';
import type { QualityName } from '../config/quality';
import { SKILL, type Difficulty } from '../config/skill';
import { COUNTRIES, type Nation } from '../config/nations';
import type { MatchSetup } from '../sim/types';

export type Quality = Exclude<QualityName, 'max'>;
export interface Settings {
  format: Format; nation: Nation; /** The other side. */ against: Nation; /** How long a match of Sevens takes, and one of Fifteens. */ minutes: number; minutesXV: number; difficulty: Difficulty; userKicks: boolean; weather: Weather;
  quality: Quality; view: View; sound: boolean; vibration: boolean;
}

const KEY = 'tl27';
/** Which defaults the choices were made with. Before 1, Fifteens started at 80 minutes. */
const SINCE = 1;
const NATIONS = COUNTRIES.map(c => c.code);
/** Everything that can be chosen, in the order in which it is offered. */
export const CHOICES: { readonly [K in keyof Settings]: readonly Settings[K][] } = {
  format: ['sevens', 'fifteens'], nation: NATIONS, against: NATIONS, minutes: LAWS.sevens.minutes, minutesXV: LAWS.fifteens.minutes, difficulty: Object.keys(SKILL) as Difficulty[], userKicks: [true, false], weather: Object.keys(LIGHT) as Weather[],
  quality: ['performance', 'balanced', 'high'], view: ['tv', 'drone'], sound: [true, false], vibration: [true, false],
};
export const DEFAULTS: Readonly<Settings> = Object.freeze({ format: 'sevens', nation: 'RSA', against: 'NZL', minutes: LAWS.sevens.usual, minutesXV: LAWS.fifteens.usual, difficulty: 'medium', userKicks: true, weather: 'floodlit', quality: 'balanced', view: 'tv', sound: true, vibration: true });

const allows = (key: keyof Settings, value: unknown): boolean => (CHOICES[key] as readonly unknown[]).includes(value);
export const isValid = (s: Settings): boolean => (Object.keys(CHOICES) as (keyof Settings)[]).every(key => allows(key, s[key])) && s.nation !== s.against;
/** Somebody to play against, whoever that country plays usually. */
export const otherThan = (nation: Nation): Nation => (nation === DEFAULTS.against ? DEFAULTS.nation : DEFAULTS.against);

/** The setting in which the length of such a match is kept. */
export const lengthOf = (format: Format): 'minutes' | 'minutesXV' => (format === 'fifteens' ? 'minutesXV' : 'minutes');
/** The match that these choices make. */
export const setupFrom = (s: Settings, seed: number): MatchSetup => ({ seed, format: s.format, minutes: s[lengthOf(s.format)], difficulty: s.difficulty, nation: s.nation, against: s.against, userKicks: s.userKicks, autoplay: false });

/** The graphics chips of the last fast phones. */
const isFast = (gpu: string): boolean => Number(/Adreno \(TM\) (\d{3})/.exec(gpu)?.[1]) >= 730 || /Immortalis|Xclipse 9[2-9]\d/.test(gpu);

/** The last choices. Whatever is missing or makes no sense starts as on the first day. */
export function loadSettings(gpu: string): Settings {
  const now: Settings = { ...DEFAULTS, quality: isFast(gpu) ? 'high' : 'balanced' }; let kept: unknown;
  try { kept = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return now; }
  if (typeof kept !== 'object' || kept === null) return now;
  const old = !((kept as { since?: unknown }).since === SINCE);
  for (const key of Object.keys(CHOICES) as (keyof Settings)[]) { if (old && key === 'minutesXV' && (kept as Settings).minutesXV === 80) continue; const value = (kept as Record<string, unknown>)[key]; if (allows(key, value)) Object.assign(now, { [key]: value }); }
  if (now.nation === now.against) now.against = otherThan(now.nation);
  return now;
}
/** False when the phone will not keep them. They still count until the game is closed. */
export function saveSettings(s: Settings): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, since: SINCE })); return true; } catch { return false; }
}
