import type { Reading } from './render/cooling';

/** What the app offers besides touch. A browser has none of it. */
interface Phone { /** How warm the phone is, as JSON. */ heat(): string; /** Keeps the screen on, or lets it sleep as usual. */ awake(on: boolean): void }
const phone = (): Phone | undefined => (window as { tl27Phone?: Phone }).tl27Phone;
const number = (v: unknown): number => (typeof v === 'number' ? v : NaN);

/** Null when there is nobody to ask. */
export function readHeat(): Reading | null {
  try {
    const said = JSON.parse(phone()?.heat() ?? 'null') as Record<keyof Reading, unknown> | null;
    return said === null ? null : { status: number(said.status), headroom: number(said.headroom), battery: number(said.battery), saver: said.saver === true };
  } catch { return null; }
}
export function keepAwake(on: boolean): void { try { phone()?.awake(on); } catch { /* then it sleeps when it likes */ } }
