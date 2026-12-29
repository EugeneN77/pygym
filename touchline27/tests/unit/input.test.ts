import { expect, test } from 'vitest';
import { keysHeld, LABELS, outlineOf, SHAPES, stickFrom } from '../../src/ui/input';
import { buttonsOf } from '../../src/sim/buttons';
import { fullMatch } from './helpers/camera';

test('the middle 12% does nothing, then speed follows the thumb', () => {
  expect(stickFrom(5, 0, 50)).toEqual({ x: 0, y: 0 });
  expect(stickFrom(50, 0, 50).x).toBeCloseTo(1, 5); expect(stickFrom(28, 0, 50).x).toBeCloseTo(0.5, 2); expect(stickFrom(0, -50, 50).y).toBeCloseTo(1, 5);
  expect(Math.hypot(...Object.values(stickFrom(200, 200, 50)))).toBeCloseTo(1, 5);
});
test('keys match the spec', () => expect(keysHeld(['KeyW', 'KeyA', 'Space', 'KeyQ', 'KeyE', 'KeyF'])).toMatchObject({ x: -Math.SQRT1_2, y: Math.SQRT1_2, main: true, left: true, right: true, read: true }));
test('Z and C skip a player', () => { expect(keysHeld(['KeyZ'])).toMatchObject({ skipL: true, skipR: false, left: false }); expect(keysHeld(['KeyC'])).toMatchObject({ skipL: false, skipR: true, right: false }); });
test('only what goes to one side has the shape of an arrow', () => { const arrows = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter(id => outlineOf('right', id) === SHAPES.right[2]); expect(arrows).toContain('passR'); expect(arrows).not.toContain('switch'); });
test('opposite keys cancel out, and one key is full speed', () => {
  expect(keysHeld(['KeyA', 'KeyD'])).toMatchObject({ x: 0, y: 0, main: false }); expect(keysHeld(['KeyS'])).toMatchObject({ x: 0, y: -1 }); expect(keysHeld([])).toMatchObject({ x: 0, y: 0 });
});
test('every button of a match has a label of its own, and both that shoot are called Shoot', () => {
  const seen = new Set<string>();
  for (const match of fullMatch(1, { difficulty: 'medium' })) for (const slot of Object.values(buttonsOf(match.state))) if (slot) seen.add(slot.id);
  expect([...seen].filter(id => !LABELS[id as keyof typeof LABELS])).toEqual([]); expect(new Set(Object.values(LABELS)).size).toBe(Object.keys(LABELS).length - 1);
});
