/** What the player chose, kept on the phone. Nothing that comes from there is trusted. */
import { LAWS, type Format } from '../config/laws';
import { LIGHT } from '../config/light';
import type { View } from '../config/camera';
import type { Weather } from '../config/match';
import { suits, type Fit, type Fps, type Quality } from '../config/phones';
import { SKILL, type Difficulty } from '../config/skill';
import { COUNTRIES, type Nation } from '../config/nations';
import type { MatchSetup } from '../sim/types';

export type { Quality };
export interface Settings {
  format: Format; nation: Nation; /** The other side. */ against: Nation; /** How long a match of Sevens takes, and one of Fifteens. */ minutes: number; minutesXV: number; difficulty: Difficulty; userKicks: boolean; weather: Weather;
  /** Auto is what suits the phone. */ quality: 'auto' | Quality; /** Pictures a second. */ fps: 'auto' | Fps; view: View; sound: boolean; vibration: boolean;
}

const KEY = 'tl27';
/** Which defaults the choices were made with. Before 1, Fifteens started at 80 minutes. Before 2, the graphics were kept even if nobody had chosen them. */
const SINCE = 2;
const NATIONS = COUNTRIES.map(c => c.code);
/** Everything that can be chosen, in the order in which it is offered. */
export const CHOICES: { readonly [K in keyof Settings]: readonly Settings[K][] } = {
  format: ['sevens', 'fifteens'], nation: NATIONS, against: NATIONS, minutes: LAWS.sevens.minutes, minutesXV: LAWS.fifteens.minutes, difficulty: Object.keys(SKILL) as Difficulty[], userKicks: [true, false], weather: Object.keys(LIGHT) as Weather[],
  quality: ['auto', 'performance', 'balanced', 'high'], fps: ['auto', 30, 60], view: ['tv', 'drone'], sound: [true, false], vibration: [true, false],
};
export const DEFAULTS: Readonly<Settings> = Object.freeze({ format: 'sevens', nation: 'RSA', against: 'NZL', minutes: LAWS.sevens.usual, minutesXV: LAWS.fifteens.usual, difficulty: 'medium', userKicks: true, weather: 'floodlit', quality: 'auto', fps: 'auto', view: 'tv', sound: true, vibration: true });

const allows = (key: keyof Settings, value: unknown): boolean => (CHOICES[key] as readonly unknown[]).includes(value);
export const isValid = (s: Settings): boolean => (Object.keys(CHOICES) as (keyof Settings)[]).every(key => allows(key, s[key])) && s.nation !== s.against;
/** Somebody to play against, whoever that country plays usually. */
export const otherThan = (nation: Nation): Nation => (nation === DEFAULTS.against ? DEFAULTS.nation : DEFAULTS.against);

/** The setting in which the length of such a match is kept. */
export const lengthOf = (format: Format): 'minutes' | 'minutesXV' => (format === 'fifteens' ? 'minutesXV' : 'minutes');
/** The match that these choices make. */
export const setupFrom = (s: Settings, seed: number): MatchSetup => ({ seed, format: s.format, minutes: s[lengthOf(s.format)], difficulty: s.difficulty, nation: s.nation, against: s.against, userKicks: s.userKicks, autoplay: false });

/** The last choices. Whatever is missing or makes no sense starts as on the first day. */
export function loadSettings(): Settings {
  const now: Settings = { ...DEFAULTS }; let kept: unknown;
  try { kept = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return now; }
  if (typeof kept !== 'object' || kept === null) return now;
  const { since } = kept as { since?: unknown }, made = typeof since === 'number' ? since : 0;
  for (const key of Object.keys(CHOICES) as (keyof Settings)[]) { if (made < 1 && key === 'minutesXV' && (kept as Settings).minutesXV === 80 || made < 2 && key === 'quality' && (kept as Settings).quality !== 'performance') continue; const value = (kept as Record<string, unknown>)[key]; if (allows(key, value)) Object.assign(now, { [key]: value }); }
  if (now.nation === now.against) now.against = otherThan(now.nation);
  return now;
}
/** False when the phone will not keep them. They still count until the game is closed. */
export function saveSettings(s: Settings): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, since: SINCE })); return true; } catch { return false; }
}

/** The level at which the stadium is built. */
export const levelOf = ({ quality }: Pick<Settings, 'quality'>, fit: Fit): Quality => (quality === 'auto' ? fit.quality : quality);

const FIT = `${KEY}.fit`, RANK: readonly unknown[] = CHOICES.quality.slice(1);
/** What suits this phone. One that turned out weaker than its chip is remembered. */
export function loadFit(gpu: string, memory?: number): Fit {
  const fit = suits(gpu, memory);
  try {
    const kept = JSON.parse(localStorage.getItem(FIT) ?? 'null') as Partial<Record<'gpu' | keyof Fit, unknown>> | null, rank = RANK.indexOf(kept?.quality);
    if (kept?.gpu === gpu && rank >= 0 && rank <= RANK.indexOf(fit.quality) && (kept.fps === 30 || kept.fps === fit.fps)) return { quality: kept.quality as Quality, fps: kept.fps as Fps };
  } catch { /* then its chip has to do */ }
  return fit;
}
export function saveFit(gpu: string, fit: Fit): void { try { localStorage.setItem(FIT, JSON.stringify({ gpu, ...fit })); } catch { /* it will be found out again */ } }
export function forgetFit(): void { try { localStorage.removeItem(FIT); } catch { /* nor was it kept */ } }
