/** The browser's storage, without a browser. */
const kept = new Map<string, string>(); let full = false, closed = false;
const fake = {
  getItem: (k: string): string | null => { if (closed) throw new DOMException('refused', 'SecurityError'); return kept.get(k) ?? null; },
  setItem: (k: string, v: string): void => { if (full) throw new DOMException('full', 'QuotaExceededError'); kept.set(k, v); },
  removeItem: (k: string): void => { if (closed) throw new DOMException('refused', 'SecurityError'); kept.delete(k); },
};
Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
export const store = (raw: string): void => { kept.set('tl27', raw); };
export const empty = (): void => kept.clear();
export function withFullStorage<T>(run: () => T): T { full = true; try { return run(); } finally { full = false; } }
export function withoutStorage<T>(run: () => T): T { closed = true; full = true; try { return run(); } finally { closed = full = false; } }
