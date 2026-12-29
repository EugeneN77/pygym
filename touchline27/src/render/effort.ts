import { HOLDS_BACK, type Warmth } from '../config/heat';
import type { Fit, Fps, Quality } from '../config/phones';

/** How hard the phone has to work: pictures a second, and the most of full width and height to draw. */
export interface Effort { fps: Fps; most: number }

/** `asked` is the choice in the settings, `level` the graphics that are on screen. */
export function effortOf(asked: 'auto' | Fps, fit: Fit, level: Quality, { warmth, saver }: { warmth: Warmth; saver: boolean }): Effort {
  const { auto, asked: most60, most } = HOLDS_BACK[warmth];
  if (asked !== 'auto') return { fps: Math.min(asked, most60) as Fps, most };
  return { fps: level === 'performance' || saver ? 30 : Math.min(fit.fps, auto) as Fps, most };
}
