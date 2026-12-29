import { readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadPlayers } from '../../src/anim/playerPack';
import { BONE, BONES } from '../../src/anim/skeleton';
import { readPack } from '../../src/core/pack';
import { loop, measureGait } from './helpers/gait';

const read = (name: string) => {
  const file = readFileSync(new URL(`../../assets/${name}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const players = loadPlayers(read('players.bin'));
const { meta, arrays } = readPack(read('clips.bin'));

interface Clip { name: string; frames: number; speed: number; cycle: number; rot: Float32Array; root: Float32Array; contact: Uint8Array }
const clips: Clip[] = meta.clips.map((c: Clip) => ({
  ...c, rot: arrays[`${c.name}.rot`], root: arrays[`${c.name}.root`], contact: arrays[`${c.name}.contact`],
}));
const forward = clips.filter(c => c.speed > 0 && !/shuffle|back/.test(c.name));
const moving = clips.filter(c => c.speed > 0 && !/shuffle/.test(c.name));
const clip = (name: string) => clips.find(c => c.name === name)!;

type V = [number, number, number];
const N = BONES.length, DEG = 180 / Math.PI;
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const quat = (c: Clip, frame: number, bone: number) => [...c.rot.subarray((frame * N + bone) * 4, (frame * N + bone) * 4 + 4)];
function rotate([x, y, z, w]: number[], v: V): V {
  const t = cross([x, y, z], v).map(n => n * 2) as V, u = cross([x, y, z], t);
  return [v[0] + w * t[0] + u[0], v[1] + w * t[1] + u[1], v[2] + w * t[2] + u[2]];
}
const bind = (bone: number): V => [...players.bindLocal.subarray((3 * N + bone) * 3, (3 * N + bone) * 3 + 3)] as V;

/** Largest turn of any joint between two frames. */
function maxJointStepDeg(c: Clip, a: number, b: number): number {
  let worst = 0;
  for (let i = 0; i < N; i++) {
    const p = quat(c, a, i), q = quat(c, b, i);
    worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(p.reduce((s, x, k) => s + x * q[k], 0)))) * DEG);
  }
  return worst;
}
const maxInnerStepDeg = (c: Clip) => Math.max(...Array.from({ length: c.frames - 1 }, (_, f) => maxJointStepDeg(c, f, f + 1)));
const stepsPerSecond = (name: string) => 2 / (clip(name).frames / meta.fps);
const framesWithNoContact = (name: string) => {
  const c = clip(name);
  return Array.from({ length: c.frames }, (_, f) => c.contact[f * 2] + c.contact[f * 2 + 1]).filter(n => n === 0).length;
};

/** Bend at every knee and elbow in every frame: positive is the way the joint really folds. */
function flexions(c: Clip): number[] {
  const out: number[] = [];
  for (const [upper, lower, end, fold] of [['thigh', 'calf', 'foot', 1], ['upperArm', 'foreArm', 'hand', -1]] as const)
    for (const s of ['L', 'R']) {
      const u = unit(bind(BONE[lower + s])), w = unit(bind(BONE[end + s])), axis = unit(cross(u, [0, 0, fold]));
      expect(BONES[BONE[lower + s]].parent).toBe(BONE[upper + s]);
      for (let f = 0; f < c.frames; f++) {
        const d = rotate(quat(c, f, BONE[lower + s]), w);
        out.push(Math.atan2(dot(axis, cross(u, d)), dot(u, d)) * DEG);
      }
    }
  return out;
}
const minFlexionDeg = (c: Clip) => Math.min(...flexions(c));
const maxFlexionDeg = (c: Clip) => Math.max(...flexions(c));

/** Where a bone sits, relative to the ground point under the player. */
function place(c: Clip, frame: number, bone: number): V {
  let p: V = [0, 0, 0];
  for (let i = bone; i > 0; i = BONES[i].parent) {
    const offset = BONES[i].name === 'pelvis' ? [...c.root.subarray(frame * 3, frame * 3 + 3)] as V : bind(i);
    p = rotate(quat(c, frame, i), p).map((x, k) => x + offset[k]) as V;
  }
  return p;
}

test('there is a loop for standing, walking, jogging and running', () => {
  expect(forward.map(c => [c.name, c.speed])).toEqual([['walk', 1.5], ['jog', 3.5], ['run', 5.5], ['fast', 7.5], ['sprint', 9.5]]);
  expect(statSync(new URL('../../assets/clips.bin', import.meta.url)).size).toBeLessThan(2_000_000);
  for (const c of clips) {
    expect(c.rot.length).toBe(c.frames * N * 4);
    expect(c.root.length).toBe(c.frames * 3);
    expect(c.contact.length).toBe(c.frames * 2);
    if (!/fast|sprint/.test(c.name)) expect(c.cycle).toBeCloseTo(c.speed * c.frames / meta.fps, 5);
  }
});

test.each(clips)('$name joins its own start without a visible seam', c =>
  expect(maxJointStepDeg(c, c.frames - 1, 0)).toBeLessThan(maxInnerStepDeg(c) * 1.25));

// Hands on hips is for tired players, who may hang their heads.
test.each(clips.filter(c => c.name !== 'idleHands'))('$name looks ahead, not at the ground or away', c => {
  const looks = Array.from({ length: c.frames }, (_, f) => {
    let d: V = [0, 0, -1];
    for (let b = BONE.head; b > 0; b = BONES[b].parent) d = rotate(quat(c, f, b), d);
    return { up: Math.asin(d[1]) * DEG, right: Math.atan2(d[0], -d[2]) * DEG };
  }), mean = (get: (l: typeof looks[0]) => number) => looks.reduce((s, l) => s + get(l), 0) / c.frames;
  expect(mean(l => l.up)).toBeGreaterThan(-12);
  expect(Math.abs(mean(l => l.right))).toBeLessThan(8);
  for (const l of looks) { expect(l.up).toBeGreaterThan(-25); expect(Math.abs(l.right)).toBeLessThan(30); }
});

test('step rates are human', () => {
  expect(stepsPerSecond('walk')).toBeCloseTo(1.9, 0);
  expect(Math.abs(stepsPerSecond('jog') - 2.7)).toBeLessThan(0.35);
  expect(Math.abs(stepsPerSecond('run') - 3.1)).toBeLessThan(0.35);
});

test('running has flight, walking does not', () => {
  expect(framesWithNoContact('run')).toBeGreaterThan(0);
  expect(framesWithNoContact('walk')).toBe(0);
});

test.each(clips)('$name knees and elbows only bend the right way', c => {
  expect(minFlexionDeg(c)).toBeGreaterThan(-2);
  expect(maxFlexionDeg(c)).toBeLessThan(150);
});

test.each(moving)('$name lands on the left foot at the start and the right foot half way', c => {
  const lands = (foot: number) => Array.from({ length: c.frames }, (_, f) => f)
    .filter(f => c.contact[f * 2 + foot] && !c.contact[((f + c.frames - 1) % c.frames) * 2 + foot]);
  expect(lands(0)).toEqual([0]);
  expect(lands(1)).toEqual([c.frames / 2]);
});

test.each(forward)('$name plants its foot on the ground, moving back as fast as the player moves forward', c => {
  for (const [foot, s] of ['L', 'R'].entries()) {
    let distance = 0, steps = 0;
    for (let f = 0; f < c.frames; f++) {
      const next = (f + 1) % c.frames;
      if (!c.contact[f * 2 + foot] || !c.contact[next * 2 + foot]) continue;
      const a = place(c, f, BONE[`toe${s}`]), b = place(c, next, BONE[`toe${s}`]);
      expect(Math.abs(a[1] - bindHeight(`toe${s}`))).toBeLessThan(0.07);
      distance += b[2] - a[2]; steps++;
    }
    const speed = distance / steps * c.frames / (c.cycle / c.speed);
    expect(speed).toBeGreaterThan(c.speed * 0.8);
    expect(speed).toBeLessThan(c.speed * 1.2);
  }
});

test.each([['fast', 3.75, 2.0, 0.145, 7, 115], ['sprint', 4.4, 2.16, 0.11, 8, 125]] as const)('%s meets the spec', (id, rate, step, contact, lean, knee) => {
  const g = measureGait(loop(id));
  expect(Math.abs(g.stepsPerSecond - rate)).toBeLessThan(0.15);
  expect(Math.abs(g.step - step)).toBeLessThan(0.05);
  expect(Math.abs(g.contact - contact)).toBeLessThan(0.015);
  expect(Math.abs(g.leanDeg - lean)).toBeLessThan(2);
  expect(Math.abs(g.kneeDeg - knee)).toBeLessThan(6);
  expect(g.hipHeight).toBeGreaterThan(0.93 * measureGait(loop('run')).hipHeight); // tall, not squatting
});
test('a sprinter drives with bent arms and a high knee', () => {
  const g = measureGait(loop('sprint'));
  expect(g.elbowDeg.min).toBeGreaterThan(55); expect(g.elbowDeg.max).toBeLessThan(125);
  expect(g.thighLiftDeg).toBeGreaterThan(65); // from hanging straight down
});

test('players run upright and facing forwards', () => {
  for (const c of clips) for (let f = 0; f < c.frames; f++) {
    const head = place(c, f, BONE.head), pelvis = place(c, f, BONE.pelvis);
    expect(head[1] - pelvis[1]).toBeGreaterThan(0.45);
    expect(place(c, f, BONE.thighR)[0]).toBeGreaterThan(place(c, f, BONE.thighL)[0]);
  }
});

function bindHeight(name: string): number {
  let y = 0;
  for (let i = BONE[name]; i >= 0; i = BONES[i].parent) y += bind(i)[1];
  return y;
}

test('a standing player breathes and shifts weight but keeps both feet still and apart', () => {
  const c = clip('idle');
  for (const s of ['L', 'R']) {
    const spots = Array.from({ length: c.frames }, (_, f) => place(c, f, BONE[`toe${s}`]));
    for (const k of [0, 2]) expect(Math.max(...spots.map(p => p[k])) - Math.min(...spots.map(p => p[k]))).toBeLessThan(0.04);
  }
  expect(place(c, 0, BONE.toeR)[0] - place(c, 0, BONE.toeL)[0]).toBeGreaterThan(0.15);
  const head = Array.from({ length: c.frames }, (_, f) => place(c, f, BONE.head)[0]);
  expect(Math.max(...head) - Math.min(...head)).toBeGreaterThan(0.004);
});
