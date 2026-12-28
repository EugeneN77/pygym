import { expect, test } from 'vitest';
import { bouncedOut, broughtBack, carriedOut, cornerFlagDive, lineoutAfterPunt, passedOut, slidOut } from './drive';

test('carried into touch: their lineout, where the foot went out', () => { const m = carriedOut({ z: -12 }); expect(m.state.phase).toBe('lineout'); expect(m.state.attacking).toBe(1); expect(m.state.ball.z).toBeCloseTo(-12, 1); });
test('never closer than 5 m to the goal line', () => expect(carriedOut({ z: -48.5 }).state.ball.z).toBeCloseTo(-45, 1));
test('a tackled carrier who slides out is in touch as well', () => expect(slidOut().state.phase).toBe('lineout'));
test.each([[-10, 'level with the kick'], [40, 'where it crossed']])('a punt straight into touch from z = %i: lineout %s', (z, where) => expect(lineoutAfterPunt(z)).toBe(where));
test('brought back into the own 22 counts as kicked from outside it', () => expect(broughtBack()).toBe('level with the kick'));
test('a kick that bounces into touch: where it crossed', () => expect(bouncedOut()).toEqual({ where: 'where it crossed', attacking: 1 }));
test('a pass into touch goes against the passer', () => expect(passedOut().state).toMatchObject({ phase: 'lineout', attacking: 1 }));
test('touch beats a try on the same step', () => expect(cornerFlagDive()).toMatchObject({ phase: 'lineout', score: [0, 0] }));
