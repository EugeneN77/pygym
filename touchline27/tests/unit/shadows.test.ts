import { expect, test } from 'vitest';
import { QUALITY } from '../../src/config/quality';
import { PlayerRenderer } from '../../src/render/players';
import type { PlayerTextures } from '../../src/render/textures';
import { players } from './helpers/run';

/** By detail, near first: whether players at that detail throw a mapped shadow. */
const casts = (all: boolean): boolean[] => new PlayerRenderer(players, {} as PlayerTextures, 14, all).group.children.slice(0, 3).map(m => m.castShadow);

test('on Performance only the few players at near detail throw a mapped shadow', () => { expect(QUALITY.performance.allShadows).toBe(false); expect(casts(false)).toEqual([true, false, false]); });
test('elsewhere everybody does', () => { for (const q of ['balanced', 'high', 'max'] as const) expect(QUALITY[q].allShadows).toBe(true); expect(casts(true)).toEqual([true, true, true]); });
