import { expect, test } from 'vitest';
import { aimOut, dropFrom, dropsAs, dropsWhen, kickOutOf, mainButton, offered, passWhileAiming, shortKickOut, tackledWhile, tappedTwice } from './driveXV';

const FORMATS = ['sevens', 'fifteens'] as const;
test.each([[43, false], [41, true], [6, true], [4, false]])('%i m out: on offer %s', (out, on) => expect(offered({ out })).toBe(on));
test('never in Sevens', () => expect(offered({ out: 20, format: 'sevens' })).toBe(false));
test('the pointer runs for 3.5 s while play goes on, then the button is back', () => { const a = aimOut(); expect(a).toMatchObject({ moved: true, swings: true, button: 'dropGoal' }); expect(a.seconds).toBeCloseTo(3.5, 1); });
test('over: 3 points and the others kick off', () => expect(dropFrom('good')).toMatchObject({ score: [3, 0], next: 'kickOff', by: 1, inside: true }));
test('wide: 22 m drop-out', () => expect(dropFrom('wide')).toMatchObject({ score: [0, 0], next: 'dropOut', by: 1, inside: false }));
test('on the run and from the side it goes over as well', () => { for (const x of [-20, 18]) expect(dropFrom('good', x, -25)).toMatchObject({ score: [3, 0], inside: true }); });
test('tackled while aiming or before the boot: no kick', () => expect([tackledWhile('aiming'), tackledWhile('runUp')]).toEqual([{ phase: 'tackle', aiming: null, kick: null, meter: null }, { phase: 'tackle', aiming: null, kick: null, meter: null }]));
test('a pass ends the aiming', () => expect(passWhileAiming().state).toMatchObject({ aiming: null, meter: null }));
test('Kick out finds touch from anywhere, in both formats, and the match is over', () => { for (const f of FORMATS) for (const x of [-30, 0, 30]) for (const z of [-46, 0, 48, 53]) expect(kickOutOf(f, x, z), `${f} from ${x}, ${z}`).toBe('fullTime'); });
test('without the stick back, or before time is up, Kick is Kick', () => expect([mainButton({ back: false, late: true }), mainButton({ back: true, late: false }), mainButton({ back: true, late: true })]).toEqual(['kick', 'kick', 'kickOut']));
test('forwards leave it to the backs', () => { for (const n of [1, 5, 8]) expect(dropsAs(n), `${n}`).toBe(false); for (const n of [9, 10, 15]) expect(dropsAs(n), `${n}`).toBe(true); });
test('the computer drops for goal when three points win it in the last two minutes', () => { expect(dropsWhen({ behind: 2, left: 60 })).toBeGreaterThan(0.5); expect(dropsWhen({ behind: 5, left: 60 })).toBe(0); }, 20000);
test.each([0.1, 0.3])('a second tap on Drop goal after %f s does not kick, one after a second does', after => expect(tappedTwice('dropGoal', after)).toEqual({ kicks: false, later: true }));
test.each(FORMATS)('a kick out that stays in the field in %s is there to be picked up', format => expect(shortKickOut(format)).toBeLessThan(10));
