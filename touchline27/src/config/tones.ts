/** The skins that players come in, darkest first. Four are painted; the two in the middle are the painted ones in another tone, which costs no memory. */

export type Tone = 0 | 1 | 2 | 3 | 4 | 5;
/** The average colour of each of the four painted skins, red, green and blue. */
const PAINTED = [[87, 57, 40], [95, 60, 41], [223, 169, 137], [199, 156, 130]] as const;
/** Which painted skin it is, and the average colour that it should have. */
export const TONES: readonly { readonly layer: number; readonly looks: readonly [number, number, number] }[] = [
  { layer: 0, looks: [87, 57, 40] }, { layer: 1, looks: [118, 77, 54] }, { layer: 3, looks: [150, 104, 77] }, { layer: 3, looks: [178, 130, 102] }, { layer: 3, looks: [199, 156, 130] }, { layer: 2, looks: [223, 169, 137] },
];
const linear = (c: number): number => (c <= 10.3 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
/** What the painted skin is multiplied by, in linear light. */
export const tintOf = (tone: number): number[] => TONES[tone].looks.map((c, i) => linear(c) / linear(PAINTED[TONES[tone].layer][i]));
