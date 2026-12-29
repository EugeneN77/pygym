/** What a phone can carry for a whole match without getting hot, judged by its graphics chip. */
import type { QualityName } from './quality';

export type Quality = Exclude<QualityName, 'max'>;
/** Pictures a second. */
export type Fps = 30 | 60;
export interface Fit { quality: Quality; fps: Fps }

/** The best phones, older top phones, the middle class with everything unknown, and entry phones. */
const BEST: Fit = { quality: 'high', fps: 60 }, STRONG: Fit = { quality: 'balanced', fps: 60 }, MIDDLE: Fit = { quality: 'balanced', fps: 30 }, ENTRY: Fit = { quality: 'performance', fps: 30 };
/** What the browser calls a phone with 3 GB of memory. It rounds to powers of two, and says 4 for one with 6 GB as well. */
const LITTLE = 2;

function byChip(gpu: string): Fit {
  const number = (name: RegExp): number => Number(name.exec(gpu)?.[1] ?? NaN), adreno = number(/Adreno \(TM\) (\d{3})/), xclipse = number(/Xclipse (\d{3})/), mali = number(/Mali-G(\d{2,3})/);
  if (adreno >= 820 || adreno >= 740 && adreno < 800 || xclipse >= 940 || gpu.includes('Immortalis')) return BEST;
  if (adreno < 640 || /Mali-T|PowerVR Rogue/.test(gpu) || mali < 68 || mali > 69 && mali < 76 || mali === 310) return ENTRY;
  if (adreno >= 640 && adreno < 700 && !(adreno >= 642 && adreno <= 644) || adreno >= 725 && adreno < 740 || xclipse >= 900 || mali >= 76 && mali < 100 || mali >= 700) return STRONG;
  return MIDDLE;
}
/** `gpu` is the name that the browser gives, `memory` the gigabytes that it owns up to, if any. */
export const suits = (gpu: string, memory = Infinity): Fit => ({ ...(memory <= LITTLE ? ENTRY : byChip(gpu)) });
/** What suits a phone that was too slow for `now`: 30 pictures a second first, then the next lower level. Null when that is not for Auto to decide, or nothing is left. */
export function weaker(fit: Fit, asked: { quality: 'auto' | Quality; fps: 'auto' | Fps }, now: Fit): Fit | null {
  if (asked.fps === 'auto' && now.fps === 60) return { ...fit, fps: 30 };
  if (asked.quality === 'auto' && fit.quality === now.quality && fit.quality !== 'performance') return { ...fit, quality: fit.quality === 'high' ? 'balanced' : 'performance' };
  return null;
}
