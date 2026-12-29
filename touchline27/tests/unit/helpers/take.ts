/** Looks at movements while they are being built, before they are packed. */
import type { Take } from '../../../pipeline/moves/take';
import { shapeAt } from '../../../pipeline/moves/take';
import { body } from './human';

export { bone, body, gap, type V } from './human';
export const shapeOf = (t: Take, f: number) => shapeAt(body, t, Math.min(t.rot.length - 1, Math.max(0, f)));
