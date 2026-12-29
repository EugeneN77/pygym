import { expect, test } from 'vitest';
import { loadClips } from '../../src/anim/clips';
import { LOOP_IDS, MOVE_IDS } from '../../src/anim/moves';
import { BONE, BONES } from '../../src/anim/skeleton';
import { timing } from '../../src/config/timing';
import { expectHuman, facing, get, hipHeight, lowestSkin, read, speedAt, STANDING_HIP } from './helpers/human';

const clips = loadClips(read('clips.bin'));

test('the catalogue is the spec\'s list', () => {
  const counts = Object.fromEntries(Object.entries(MOVE_IDS).map(([g, ids]) => [g, ids.length]));
  expect(counts).toEqual({ locomotion: 13, evasion: 8, ball: 12, kicking: 4, tackling: 12, breakdown: 5, ground: 4, mood: 8, setPieces: 8, referee: 6 });
  expect(LOOP_IDS).toHaveLength(11);
  expect(new Set(Object.values(MOVE_IDS).flat()).size).toBe(80);
});

test.each([['getUpFront', 'chestUp', -1], ['getUpBack', 'chestUp', 1], ['getUpLeft', 'chestSide', 1], ['getUpRight', 'chestSide', -1]] as const)(
  '%s starts lying the right way and ends on both feet', (id, axis, sign) => {
    const m = get(id);
    expect(facing(m, 0)[axis] * sign).toBeGreaterThan(0.7);
    expect(hipHeight(m, 0)).toBeLessThan(0.35);
    expect(hipHeight(m, m.seconds)).toBeGreaterThan(0.9 * STANDING_HIP);
    expect(m.contact.slice(-2)).toEqual(Uint8Array.of(1, 1));
    expectHuman(m);
  });

test.each(['getUpFront', 'getUpBack', 'getUpLeft', 'getUpRight'] as const)('%s keeps the body or a foot on the ground, not just the arms', id => {
  const m = get(id);
  for (let t = 0; t <= m.seconds; t += 0.05) expect(lowestSkin(m, t, ['support']), `at ${t.toFixed(2)} s`).toBeLessThan(0.03);
});

test('get-ups take as long as the simulation expects', () => {
  expect(get('getUpFront').seconds).toBeCloseTo(timing.getUpFront, 2);
  expect(get('getUpBack').seconds).toBeCloseTo(timing.getUpBack, 2);
  expect(get('getUpLeft').seconds).toBeCloseTo(timing.getUpSide, 2);
  expect(get('getUpRight').seconds).toBeCloseTo(timing.getUpSide, 2);
});

test('stop brings a run down to standing, start does the opposite', () => {
  const stop = get('stop'), start = get('start');
  expect(speedAt(stop, 0.1)).toBeGreaterThan(3.5);
  expect(speedAt(stop, stop.seconds)).toBeLessThan(0.7);
  expect(speedAt(start, 0)).toBeLessThan(0.8);
  expect(speedAt(start, start.seconds)).toBeGreaterThan(3.5);
  expectHuman(stop); expectHuman(start);
});

const N = BONES.length;
/** Which way the ground runs under a planted foot, turned round: the way the player travels. +x is right, +z is backwards. */
function travelDirection(c: (typeof clips)['idles'][number]) {
  let x = 0, z = 0;
  const bind = (i: number) => Array.from(read3(i));
  const place = (f: number, bone: number) => {
    let p = [0, 0, 0];
    for (let i = bone; i > 0; i = BONES[i].parent) {
      const [qx, qy, qz, w] = c.rot.subarray((f * N + i) * 4, (f * N + i) * 4 + 4), o = i === BONE.pelvis ? c.root.subarray(f * 3, f * 3 + 3) : bind(i);
      const tx = 2 * (qy * p[2] - qz * p[1]), ty = 2 * (qz * p[0] - qx * p[2]), tz = 2 * (qx * p[1] - qy * p[0]);
      p = [p[0] + w * tx + qy * tz - qz * ty + o[0], p[1] + w * ty + qz * tx - qx * tz + o[1], p[2] + w * tz + qx * ty - qy * tx + o[2]];
    }
    return p;
  };
  for (let f = 0; f < c.frames - 1; f++) for (const k of [0, 1]) {
    if (!c.contact[f * 2 + k] || !c.contact[f * 2 + 2 + k]) continue;
    const a = place(f, [BONE.toeL, BONE.toeR][k]), b = place(f + 1, [BONE.toeL, BONE.toeR][k]);
    x -= b[0] - a[0]; z -= b[2] - a[2];
  }
  return { x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) };
}
import { players } from './helpers/human';
const read3 = (i: number) => players.bindLocal.subarray((3 * N + i) * 3, (3 * N + i) * 3 + 3);

test.each([['right', 1, 0], ['left', -1, 0], ['back', 0, 1]] as const)('the %s loop travels the right way while facing forwards', (id, x, z) => {
  const c = clips.sideways[id], d = travelDirection(c);
  expect(d.x * x + d.z * z).toBeGreaterThan(0.97);
  expect(c.speed).toBeGreaterThan(1.2);
  expect(2 * Math.asin(Math.abs(c.rot[BONE.pelvis * 4 + 1]))).toBeLessThan(0.45); // hips within 25° of straight ahead
});
test('forward loops stay sorted and nothing else is among them', () => {
  expect(clips.loops.map(c => c.name).filter(n => /shuffle|back|Ready|Hands/.test(n))).toEqual([]);
  expect(clips.loops.map(c => c.speed)).toEqual([...clips.loops.map(c => c.speed)].sort((a, b) => a - b));
  expect(clips.idles.map(c => c.name).slice(0, 2)).toEqual(['idle', 'idleReady']);
});
test('a defender at the ready stands lower than a player at rest', () => {
  const height = (c: (typeof clips)['idles'][number]) => c.root[1];
  expect(height(clips.idles[1])).toBeLessThan(height(clips.idles[0]) - 0.02);
});
