/** Hooks for the Android shell and the browser checks. */
declare global {
  interface Window { __tl27: Record<string, any> }
}
export const hooks: Record<string, any> = window.__tl27 = {};
