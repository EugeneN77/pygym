import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { Animator, MAX_STEP, type AgentState } from '../../src/anim/animator';
import { loadClips } from '../../src/anim/clips';
import { loadPlayers } from '../../src/anim/playerPack';
import { BONE, BONES, LEVEL_BONES } from '../../src/anim/skeleton';
import { anim } from '../../src/config/anim';
import { qHalfTwist, qMul } from '../../src/core/math';

const read = (name: string) => {
  const file = readFileSync(new URL(`../../assets/${name}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const players = loadPlayers(read('players.bin'));
const clips = loadClips(read('clips.bin'));
const DEG = 180 / Math.PI;
const agent = (over: Partial<AgentState> = {}): AgentState =>
  ({ x: 0, z: 0, heading: 0, speed: 0, turnRate: 0, accel: 0, level: 0, build: 3, ...over });

/** Height of the ball of the foot when standing flat. */
function restingHeight(build: number): number {
  let y = 0;
  for (let i = BONE.toeL; i >= 0; i = BONES[i].parent) y += players.bindLocal[(build * BONES.length + i) * 3 + 1];
  return y;
}

/** Moves one agent through a script and watches what its body does. */
class Run {
  readonly a: AgentState;
  readonly animator: Animator;
  time = 0;
  maxFootSlide = 0; maxJointStepDeg = 0; anyNaN = false; highestPlant = 0; plantedFrames = 0; frames = 0; lowestToe = 9;
  private anchor: ([number, number] | null)[] = [null, null];
  private last: Float32Array | null = null;
  constructor(start: Partial<AgentState> = {}, seed = 1) {
    this.a = agent(start);
    this.animator = new Animator(clips, players, 1, seed);
  }
  /** Same rules as the game: long frames only simulate a quarter of a second. */
  step(dt: number, drive?: (t: number, a: AgentState) => void) {
    const a = this.a, move = Math.min(dt, 0.25);
    const before = a.speed;
    this.time += move; drive?.(this.time, a);
    a.accel = (a.speed - before) / move;
    a.heading += a.turnRate * move;
    a.x += Math.sin(a.heading) * a.speed * move; a.z -= Math.cos(a.heading) * a.speed * move;
    this.animator.update(dt, [a]);
    this.watch();
  }
  watch() {
    const p = new Float32Array(3), { animator } = this;
    this.frames++;
    for (const [foot, bone] of [BONE.toeL, BONE.toeR].entries()) {
      animator.jointWorld(0, bone, p);
      this.lowestToe = Math.min(this.lowestToe, p[1]);
      if (!animator.planted[foot]) { this.anchor[foot] = null; continue; }
      this.plantedFrames++;
      const from = this.anchor[foot] ??= [p[0], p[2]];
      this.maxFootSlide = Math.max(this.maxFootSlide, Math.hypot(p[0] - from[0], p[2] - from[1]));
      this.highestPlant = Math.max(this.highestPlant, p[1]);
    }
    const pose = animator.pose;
    if (pose.some(Number.isNaN)) this.anyNaN = true;
    if (this.last) for (const b of LEVEL_BONES[this.a.level]) {
      let trace = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += pose[b * 12 + r * 4 + c] * this.last[b * 12 + r * 4 + c];
      this.maxJointStepDeg = Math.max(this.maxJointStepDeg, Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * DEG);
    }
    this.last = pose.slice();
  }
  go(seconds: number, hz = 60, drive?: (t: number, a: AgentState) => void): this {
    for (let i = 0; i < Math.round(seconds * hz); i++) this.step(1 / hz, drive);
    return this;
  }
}

/** Speeds up, cuts left and right, stops and goes again. */
const zigzag = (t: number, a: AgentState) => {
  const want = [1.5, 4.5, 6, 3, 0, 2, 5.5, 5.5, 0.6, 0][Math.floor(t) % 10];
  a.speed += Math.max(-6 / 60, Math.min(5 / 60, want - a.speed));
  a.turnRate = a.speed > 0.5 ? 1.4 * Math.sin(t * 2.1) : 0;
};

describe('planted feet', () => {
  test.each([1.5, 2.5, 3.5, 4.5, 5.5, 7.5, 8.5, 9.5, 9.7])('hold still at %s m/s', v => {
    for (const build of [0, 3, 5]) {
      const run = new Run({ speed: v, build }).go(5);
      expect(run.maxFootSlide).toBeLessThan(0.02);
      expect(run.highestPlant - restingHeight(build)).toBeLessThan(0.065);
    }
  });
  test('are on the ground for a human share of each stride', () => {
    const share = (speed: number) => { const r = new Run({ speed }).go(5); return r.plantedFrames / r.frames / 2; };
    expect(share(1.5)).toBeGreaterThan(0.5);
    expect(share(3.5)).toBeGreaterThan(0.2);
    expect(share(5.5)).toBeGreaterThan(0.15);
    expect(share(5.5)).toBeLessThan(0.4);
  });
  test.each([1.5, 2.5, 5.5, 7.5, 8.5, 9.5, 9.7])('do not drag the hips down at %s m/s', v => {
    const run = new Run({ speed: v }).go(1), p = new Float32Array(3);
    let lo = 9, hi = 0;
    for (let i = 0; i < 120; i++) { run.step(1 / 60); run.animator.jointWorld(0, BONE.pelvis, p); lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    expect(hi - lo).toBeLessThan(v < 2 ? 0.065 : 0.09);
  });
  test('hold while speeding up from 0 to 9.6 m/s in 3 s', () =>
    expect(new Run().go(3, 60, (t, a) => { a.speed = Math.min(9.6, t * 9.6 / 3); }).maxFootSlide).toBeLessThan(0.02));
  test('hold through cuts, stops and starts', () =>
    expect(new Run().go(10, 60, zigzag).maxFootSlide).toBeLessThan(0.02));
  test('step round when a standing player turns on the spot, instead of twisting the legs', () => {
    const run = new Run().go(1);
    run.go(1.5, 60, (_, a) => { a.turnRate = 1.5; });
    run.go(1, 60, (_, a) => { a.turnRate = 0; });
    expect(run.maxFootSlide).toBeLessThan(0.02);
    const l = new Float32Array(3), r = new Float32Array(3);
    run.animator.jointWorld(0, BONE.toeL, l); run.animator.jointWorld(0, BONE.toeR, r);
    const right = [Math.cos(run.a.heading), Math.sin(run.a.heading)];
    expect((r[0] - l[0]) * right[0] + (r[2] - l[2]) * right[1]).toBeGreaterThan(0.12);
  });
  test('never sink into the turf, not even the tip of the boot at push-off', () => {
    const run = new Run(), bind = (c: number) => { let v = 0; for (let i = BONE.toeL; i >= 0; i = BONES[i].parent) v += players.bindLocal[(3 * BONES.length + i) * 3 + c]; return v; };
    const tip = [bind(0), 0.005, bind(2) - 0.07];
    let lowest = 9;
    for (let i = 0; i < 1200; i++) {
      run.step(1 / 60, i < 600 ? zigzag : (_, a) => { a.speed = 7.5 + (i - 600) / 600 * 2.2; a.turnRate = 0; });
      const m = run.animator.pose.subarray(BONE.toeL * 12, BONE.toeL * 12 + 12);
      lowest = Math.min(lowest, m[4] * tip[0] + m[5] * tip[1] + m[6] * tip[2] + m[7]);
    }
    expect(run.lowestToe).toBeGreaterThan(0.02);
    expect(lowest).toBeGreaterThan(-0.012);
  });
});

test('no joint jumps while speed and turn change', () =>
  expect(new Run().go(10, 60, zigzag).maxJointStepDeg).toBeLessThan(25));

test('30, 60 and 120 Hz agree', () => {
  const phaseAfter = (hz: number) => new Run({ speed: 1 }).go(4, hz, (t, a) => { a.speed = 1 + t; }).animator.phase(0);
  const start = new Run({ speed: 1 }).animator.phase(0);
  expect(phaseAfter(60) - start).toBeGreaterThan(3);
  for (const hz of [30, 120]) expect(phaseAfter(hz)).toBeCloseTo(phaseAfter(60), 1);
  const steady = (hz: number) => new Run({ speed: 3.5 }).go(4, hz).animator.phase(0);
  for (const hz of [30, 120]) expect(steady(hz)).toBeCloseTo(steady(60), 2);
});

test('a half-second stall does not break the pose', () => {
  const run = new Run({ speed: 4 }).go(1);
  run.step(0.5);
  expect(run.anyNaN).toBe(false);
  run.maxFootSlide = 0; run.maxJointStepDeg = 0;
  run.go(1);
  expect(run.anyNaN).toBe(false);
  expect(run.maxFootSlide).toBeLessThan(0.02);
  expect(run.maxJointStepDeg).toBeLessThan(25);
  expect(MAX_STEP).toBeCloseTo(1 / 15);
});

test('a player moved to a new spot does not stretch a leg back to the old one', () => {
  const run = new Run().go(1);
  run.a.x = 30; run.step(1 / 60);
  const foot = new Float32Array(3); run.animator.jointWorld(0, BONE.footL, foot);
  expect(Math.abs(foot[0] - 30)).toBeLessThan(0.6);
});

test('teammates at the same speed are not in step', () => {
  const animator = new Animator(clips, players, 15, 7), agents = Array.from({ length: 15 }, () => agent({ speed: 3.5 }));
  for (let i = 0; i < 120; i++) animator.update(1 / 60, agents);
  const phases = agents.map((_, i) => animator.phase(i) % 1).sort((a, b) => a - b);
  const gaps = phases.map((p, i) => (i ? p - phases[i - 1] : p + 1 - phases[14]));
  expect(1 - Math.max(...gaps)).toBeGreaterThan(0.6);
});

/** Average sideways tilt of the body over whole strides, positive towards the inside of the turn. */
function leanDeg(over: Partial<AgentState>): number {
  const run = new Run(over).go(1), neck = new Float32Array(3);
  let sum = 0;
  for (let i = 0; i < 120; i++) {
    run.step(1 / 60);
    run.animator.jointWorld(0, BONE.neck1, neck);
    const { x, z, heading, turnRate } = run.a;
    sum += Math.atan2(((neck[0] - x) * Math.cos(heading) + (neck[2] - z) * Math.sin(heading)) * Math.sign(turnRate), neck[1]) * DEG;
  }
  return sum / 120;
}
test('a hard turn leans into the curve, capped at 35 degrees', () => {
  expect(leanDeg({ speed: 5.5, turnRate: 1.2 })).toBeGreaterThan(15);
  expect(leanDeg({ speed: 5.5, turnRate: -1.2 })).toBeGreaterThan(15);
  expect(leanDeg({ speed: 5.5, turnRate: 9 })).toBeLessThanOrEqual(anim.maxLeanDeg + 0.5);
});

test('knees and elbows never fold backwards, even with the feet held', () => {
  const run = new Run(), out: Record<string, Float32Array> = {};
  const at = (n: string) => { run.animator.jointWorld(0, BONE[n], out[n] ??= new Float32Array(3)); return out[n]; };
  let worst = 0;
  for (let i = 0; i < 600; i++) {
    run.step(1 / 60, zigzag);
    for (const s of ['L', 'R']) {
      const h = at(`thigh${s}`), k = at(`calf${s}`), f = at(`foot${s}`);
      // Knee sits in front of the hip–ankle line, as seen by the pelvis.
      const pelvis = BONE.pelvis * 12, pose = run.animator.pose, fwd = [-pose[pelvis + 2], -pose[pelvis + 6], -pose[pelvis + 10]];
      const d = [0, 1, 2].map(c => f[c] - h[c]), len2 = d.reduce((s, x) => s + x * x, 0);
      const t = d.reduce((s, x, c) => s + x * (k[c] - h[c]), 0) / len2;
      worst = Math.min(worst, fwd.reduce((s, x, c) => s + x * (k[c] - h[c] - d[c] * t), 0));
    }
  }
  expect(worst).toBeGreaterThan(-0.06);
});

test('a bone nobody draws at far detail costs nothing, and near detail moves every drawn bone', () => {
  const far = new Run({ speed: 5, level: 2 }).go(0.5);
  expect(far.anyNaN).toBe(false);
  const near = new Run({ speed: 5, level: 0 }).go(0.5);
  for (const b of LEVEL_BONES[0]) expect(Math.abs(near.animator.pose[b * 12 + 3]) + Math.abs(near.animator.pose[b * 12 + 11])).toBeGreaterThan(0);
});

test('shorts swing in a run and hang still on a standing player', () => {
  const swing = (speed: number) => {
    const run = new Run({ speed }).go(1);
    let lo = 9, hi = -9;
    for (let i = 0; i < 60; i++) {
      run.step(1 / 60);
      const p = run.animator.pose, b = BONE.shortsBackL * 12, t = BONE.thighL * 12;
      let trace = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) trace += p[b + r * 4 + c] * p[t + r * 4 + c];
      const a = Math.acos(Math.min(1, (trace - 1) / 2)) * DEG; lo = Math.min(lo, a); hi = Math.max(hi, a);
    }
    return hi - lo;
  };
  expect(swing(5)).toBeGreaterThan(8);
  expect(swing(0)).toBeLessThan(3);
});

test('thirty animated players fit the frame budget', () => {
  const animator = new Animator(clips, players, 30, 1);
  const agents = Array.from({ length: 30 }, (_, i) => agent({ x: i, speed: 1 + i * 0.15, level: i < 6 ? 0 : i < 20 ? 1 : 2, build: i % 6 }));
  for (let i = 0; i < 200; i++) animator.update(1 / 60, agents);
  const start = performance.now();
  for (let i = 0; i < 300; i++) animator.update(1 / 60, agents);
  const ms = (performance.now() - start) / 300;
  console.log(`30 players animated in ${ms.toFixed(2)} ms`);
  expect(ms).toBeLessThan(2.5);
});

describe('twist bones share a limb\'s spin so skin does not wring', () => {
  /** World rotation of a bone, read back from the pose. */
  const turn = (run: Run, bone: number): Float64Array => {
    const m = run.animator.pose.subarray(bone * 12, bone * 12 + 12);
    const w = Math.sqrt(Math.max(0, 1 + m[0] + m[5] + m[10])) / 2;
    return Float64Array.of((m[9] - m[6]) / (4 * w), (m[2] - m[8]) / (4 * w), (m[4] - m[1]) / (4 * w), w);
  };
  /** Spin of `bone` about its own length, relative to `base`, in degrees. */
  const spin = (run: Run, base: string, bone: string, from: string, to: string): number => {
    const a = turn(run, BONE[base]), out = new Float64Array(4);
    a[0] *= -1; a[1] *= -1; a[2] *= -1;
    qMul(out, 0, a, 0, turn(run, BONE[bone]), 0);
    const chain = BONE[to] * 3; // `to` hangs straight off `from`, so its bind offset is the limb
    expect(BONES[BONE[to]].parent).toBe(BONE[from]);
    const u = [0, 1, 2].map(c => players.bindLocal[3 * BONES.length * 3 + chain + c]), n = Math.hypot(...u);
    qHalfTwist(out, 0, out, 0, u[0] / n, u[1] / n, u[2] / n);
    return 4 * Math.asin(out[0] * u[0] / n + out[1] * u[1] / n + out[2] * u[2] / n) * DEG;
  };
  test.each([
    ['clavicleR', 'upperArmTwistR', 'upperArmR', 'foreArmR'], ['pelvis', 'thighTwistL', 'thighL', 'calfL'],
  ])('%s to %s', (base, twist, limb, end) => {
    const run = new Run({ speed: 5 }); let most = 0;
    for (let i = 0; i < 60; i++) {
      run.step(1 / 60);
      const whole = spin(run, base, limb, limb, end), half = spin(run, base, twist, limb, end);
      if (Math.abs(whole) > Math.abs(most)) most = whole;
      expect(Math.abs(half - whole / 2)).toBeLessThan(3);
    }
    expect(Math.abs(most)).toBeGreaterThan(5);
  });
  test('foreArmR to foreArmTwistR takes half of the hand', () => {
    const run = new Run({ speed: 3.5 }).go(0.5);
    const hand = spin(run, 'foreArmR', 'handR', 'foreArmR', 'handR'), half = spin(run, 'foreArmR', 'foreArmTwistR', 'foreArmR', 'handR');
    expect(Math.abs(half - hand / 2)).toBeLessThan(1);
  });
});
