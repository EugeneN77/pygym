/** Freezes a config object after checking its numbers, so a typo fails loudly at start-up. */
export function defineConfig<T extends object>(
  name: string,
  values: T,
  ranges: Partial<Record<keyof T, readonly [number, number]>>,
): Readonly<T> {
  for (const key of Object.keys(ranges) as (keyof T & string)[]) {
    const [min, max] = ranges[key]!;
    const value = values[key] as unknown as number;
    if (!(value >= min && value <= max)) throw new Error(`${name}.${key} = ${value} is outside ${min}–${max}`);
  }
  return Object.freeze(values);
}
