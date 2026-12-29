/** Replaces part of a shader. A silent miss would draw something subtly wrong, so it is an error. */
export function put(source: string, find: string, text: string): string {
  if (!source.includes(find)) throw new Error(`Shader has no ${find}`);
  return source.replace(find, () => text);
}

/** `put` for each pair in turn. */
export function patch(source: string, changes: Record<string, string>): string {
  return Object.entries(changes).reduce((s, [find, text]) => put(s, find, text), source);
}
