import { expect, test } from 'vitest';
import * as THREE from 'three';
import { createAgents } from '../../src/bench/agents';
import { SHOTS } from '../../src/config/shots';
import { formatReport, summarise, type CaseResult, type DeviceInfo } from '../../src/bench/report';
import { BenchRunner, CASES, longTest } from '../../src/bench/runner';
import { PITCH } from '../../src/world/pitchPlan';

const device: DeviceInfo = { gpu: 'Adreno (TM) 750', browser: 'Chrome 143', screen: '3120 × 1440', refreshHz: 120, loadMs: 2140, faults: [], notes: [] };
const cost = { animMs: 1, drawMs: 2 };
const sample = (over: Partial<CaseResult>): CaseResult[] => [{
  label: '', preset: 'high', players: 30, weather: 'rain', medianFps: 60, low1Fps: 60, frames: 900, animMs: 0.8, drawMs: 2.1, gpuMs: null,
  calls: 31, triangles: 483_000, width: 2549, height: 1176, textureMB: 160, scale: 1, restarts: 0, ...over,
}];
const clock = { now: 0 };
const startedRunner = () => { clock.now = 1000; const r = new BenchRunner(); r.start(); return r; };
const feed = (r: BenchRunner, seconds: number, ms = 1000 / 60) => {
  for (let t = 0; t < seconds * 1000 && !r.done; t += ms) r.frame(clock.now += ms, cost);
};

test('frame statistics', () => {
  const s = summarise([...Array(99).fill(16), 40]);
  expect(s.medianFps).toBeCloseTo(62.5, 1);
  expect(s.low1Fps).toBeCloseTo(25, 1);
});
test('the slowest 1% is an average of those frames, not the single worst', () => {
  const s = summarise([...Array(196).fill(10), 20, 20, 20, 40]);
  expect(s.low1Fps).toBeCloseTo(1000 / 30, 3);
  expect(summarise([])).toEqual({ medianFps: 0, low1Fps: 0 });
});
test('an interrupted case starts again and keeps none of its frames', () => {
  const r = startedRunner(); feed(r, 5); r.interrupt(); feed(r, 17.1);
  expect(r.results).toHaveLength(1);
  expect(r.results[0].frames).toBeLessThanOrEqual(15 * 60 + 1);
  expect(r.results[0].low1Fps).toBeGreaterThan(55);
  expect(r.results[0].restarts).toBe(1);
});
test('time away from the app is never counted as a slow frame', () => {
  const r = startedRunner(); feed(r, 8); r.interrupt(); clock.now += 60_000; feed(r, 17.1);
  expect(r.results[0].low1Fps).toBeGreaterThan(55);
  // Loading the next case takes time too.
  r.interrupt(); clock.now += 3000; feed(r, 17.1);
  expect(r.results).toHaveLength(2);
  expect(r.results[1].low1Fps).toBeGreaterThan(55);
});
test('loading a case is not reported as a restart', () => {
  const r = startedRunner(); r.interrupt(); feed(r, 17.1);
  expect(r.results[0].restarts).toBe(0);
});
test('runs all eight cases, then stops', () => {
  const r = startedRunner(); feed(r, 5 * 17.2); expect(r.current?.match).toBe(true); feed(r, 61); expect(r.current?.match).toBe(true); feed(r, 62); expect(r.current?.match).toBe(true); feed(r, 1.4 + 17.2);
  expect(r.done).toBe(true); expect(r.current).toBeNull(); expect(r.progress).toBe(1);
  expect(r.results.map(c => `${c.preset} ${c.players} ${c.weather}`)).toEqual([
    'performance 30 floodlit', 'balanced 14 floodlit', 'balanced 30 floodlit', 'high 14 rain', 'high 30 rain', 'high 14 rain', 'high 30 rain', 'max 30 rain']);
  expect(r.results.map(c => c.label)).toEqual(['', '', '', '', '', 'Match', 'Match', '']); expect(r.results[5].frames).toBeCloseTo(3600, -2);
  r.frame(clock.now + 16, cost);
  expect(r.results).toHaveLength(CASES.length);
});
test('a slow phone still gets a measured result', () => {
  const r = startedRunner(); feed(r, 40, 400);
  expect(r.results[0].medianFps).toBeCloseTo(2.5, 1);
});
test('a case reports its middle costs, its heaviest picture and its smallest size', () => {
  const r = startedRunner(), facts = { calls: 20, triangles: 1000, width: 10, height: 5, textureMB: 90, scale: 1 };
  for (let i = 0; !r.results.length; i++) r.frame(clock.now += 16, { animMs: i % 3, drawMs: 4, gpuMs: i % 2 ? 9 : null }, i === 500 ? { ...facts, calls: 25, scale: 0.8 } : facts);
  expect(r.results[0]).toMatchObject({ animMs: 1, drawMs: 4, gpuMs: 9, calls: 25, triangles: 1000, width: 10, textureMB: 90, scale: 0.8 });
});
test('a match says what its rules, its players and its falls cost, and all three in the slowest pictures', () => {
  const r = new BenchRunner([CASES[5]]); clock.now = 0; r.start();
  // The clock of a browser is coarse, so the middle value of something quick would be 0.
  for (let i = 0; !r.results.length; i++) r.frame(clock.now += 16, { animMs: 2, drawMs: 3, simMs: i % 4 ? 0 : 0.4, physicsMs: i % 50 ? 0.5 : 4.5 });
  const [c] = r.results; expect(c.simMs).toBeCloseTo(0.1, 2); expect(c.animMs).toBeCloseTo(2, 5); expect(c.physicsMs).toBeCloseTo(0.58, 2); expect(c.worstMs).toBeCloseTo(6.9, 1);
  const text = formatReport(r.results, device); expect(text).toContain('Match · High · 14 players · rain: 63 fps'); expect(text).toContain('rules 0.1 ms, players 2.0 ms, falls 0.6 ms, all three 6.9 ms in the slowest 1% (limit 5)');
  expect(formatReport(sample({}), device)).not.toContain('rules');
});
test('a match is held to the limits of High', () => {
  const match = { label: 'Match', players: 14, simMs: 0.2, physicsMs: 0.4, worstMs: 3 };
  expect(formatReport(sample({ ...match, medianFps: 60, low1Fps: 50 }), device)).toContain('PASS'); expect(formatReport(sample({ ...match, medianFps: 60, low1Fps: 49 }), device)).toContain('FAIL');
});
test('the long test reports each of its 14 minutes', () => {
  clock.now = 0;
  const { cases, timing } = longTest('balanced'), r = new BenchRunner(cases, timing);
  r.start(); feed(r, 14 * 60 + 5, 50);
  expect(r.results).toHaveLength(14);
  expect(r.results[13].label).toBe('Minute 14');
  expect(cases.every(c => c.preset === 'balanced' && c.players === 14 && c.weather === 'rain' && c.match)).toBe(true);
});
test('the long test lets the phone settle at the start and after an interruption, and loses no time between minutes', () => {
  clock.now = 0;
  const { cases, timing } = longTest('balanced'), r = new BenchRunner(cases, timing), waking = () => { for (const ms of [400, 120, 80, 50]) r.frame(clock.now += ms, cost); };
  r.start(); r.frame(clock.now, cost); waking(); feed(r, 90);
  expect(r.results).toHaveLength(1);
  r.interrupt(); clock.now += 30_000; r.frame(clock.now, cost); waking(); feed(r, 63);
  expect(r.results).toHaveLength(2);
  for (const c of r.results) expect(c.low1Fps).toBeGreaterThan(55);
  expect(r.results.map(c => c.restarts)).toEqual([0, 1]);
  const before = r.results.length; feed(r, 120.1);
  expect(r.results).toHaveLength(before + 2);
});
test('the runner says when frames are not counted yet', () => {
  const r = startedRunner(); expect(r.settling).toBe(true);
  feed(r, 1); expect(r.settling).toBe(true);
  feed(r, 2); expect(r.settling).toBe(false);
  r.interrupt(); expect(r.settling).toBe(true);
});

test('a picture with missing parts never passes, and the report says what the phone refused', () => {
  const text = formatReport(sample({ medianFps: 60, low1Fps: 60 }), { ...device, faults: ['Fragment shader of "players": ERROR 0:12'], notes: ['Android closed the page once'] });
  expect(text).not.toContain('PASS'); expect(text).toContain('NOT VALID');
  expect(text).toContain('Fragment shader of "players": ERROR 0:12'); expect(text).toContain('Android closed the page once');
});
test('report states the verdict against the spec', () => {
  const text = formatReport(sample({ preset: 'high', players: 30, medianFps: 60, low1Fps: 52 }), device);
  expect(text).toContain('High · 30 players · rain: 60 fps, slowest 1% 52 fps, PASS');
});
test.each([
  ['high', 60, 49, 'FAIL'], ['high', 59, 58, 'FAIL'], ['high', 59.7, 50.2, 'PASS'],
  ['balanced', 60, 45, 'PASS'], ['balanced', 60, 44, 'FAIL'],
  ['performance', 40, 30, 'PASS'], ['performance', 60, 29, 'FAIL'], ['max', 50, 40, 'no target'],
] as const)('%s at %d and %d fps: %s', (preset, medianFps, low1Fps, verdict) => {
  expect(formatReport(sample({ preset, medianFps, low1Fps }), device)).toMatch(new RegExp(`slowest 1% \\d+ fps, ${verdict}`));
});
test('report lists the phone and what each case cost', () => {
  const text = formatReport(sample({ gpuMs: 9.44, restarts: 2 }), device);
  for (const part of ['Adreno (TM) 750', 'Chrome 143', '3120 × 1440', '120 Hz', '2.1 s', '0.8 ms', '9.4 ms', '31 draw calls', '483,000 triangles', '2549 × 1176', 'restarted 2 times']) expect(text).toContain(part);
  expect(formatReport(sample({}), device)).toContain('graphics chip time not available');
});

function minPairDistance(agents: ReturnType<typeof createAgents>, seconds: number, dt = 1 / 60): number {
  let least = Infinity;
  for (let t = 0; t < seconds; t += dt) {
    agents.update(dt);
    const s = agents.states;
    for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) least = Math.min(least, Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z));
  }
  return least;
}
test('agents never overlap', () => expect(minPairDistance(createAgents(30, 27), 60)).toBeGreaterThan(0.6));
test('agents never overlap on a phone that stutters, with fewer players or another seed', () => {
  expect(minPairDistance(createAgents(30, 5), 60, 0.1)).toBeGreaterThan(0.6);
  expect(minPairDistance(createAgents(14, 99), 60)).toBeGreaterThan(0.6);
});
test('agents run at believable speeds, stay on the pitch and keep moving', () => {
  const agents = createAgents(30, 27);
  let fastest = 0, slowest = 9, moving = 0, count = 0, wide = 0, long = 0, jolt = 0, slide = 0;
  for (let i = 0; i < 60 * 90; i++) {
    const before = agents.states.map(a => [a.x, a.z, a.speed]);
    agents.update(1 / 60);
    agents.states.forEach((a, k) => {
      fastest = Math.max(fastest, a.speed); slowest = Math.min(slowest, a.speed);
      count++; if (a.speed > 1) moving++;
      wide = Math.max(wide, Math.abs(a.x)); long = Math.max(long, Math.abs(a.z)); jolt = Math.max(jolt, Math.abs(a.speed - before[k][2]));
      // Players move the way they face, or their feet would slide.
      const dx = a.x - before[k][0], dz = a.z - before[k][1];
      slide = Math.max(slide, Math.abs(dx - Math.sin(a.heading) * a.speed / 60), Math.abs(dz + Math.cos(a.heading) * a.speed / 60));
    });
  }
  expect(wide).toBeLessThan(PITCH.halfWidth); expect(long).toBeLessThan(PITCH.halfLength + PITCH.inGoal);
  expect(jolt).toBeLessThan(0.2); expect(slide).toBeLessThan(0.012);
  expect(fastest).toBeGreaterThan(4.8); expect(fastest).toBeLessThanOrEqual(5.5); expect(slowest).toBeLessThan(0.3);
  expect(moving / count).toBeGreaterThan(0.5);
});
test('players move on every frame at 120 Hz, not every other one', () => {
  const agents = createAgents(14, 27);
  for (let i = 0; i < 120; i++) agents.update(1 / 120);
  const a = agents.states[0], steps = Array.from({ length: 20 }, () => { const z = a.z; agents.update(1 / 120); return z - a.z; });
  expect(Math.min(...steps)).toBeGreaterThan(Math.max(...steps) * 0.5);
});
test('two teams, each with shirts 1 to 15 in different builds', () => {
  const { looks, states } = createAgents(30, 27);
  for (const team of [0, 1]) expect(looks.filter(l => l.team === team).map(l => l.number).sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  expect(new Set(looks.map(l => l.build)).size).toBe(6);
  states.forEach((s, i) => expect(s.build).toBe(looks[i].build));
  expect(createAgents(14, 27).states).toHaveLength(14);
});

test('the test shows most of the attack, and nobody as only a head at the bottom of the picture', () => {
  const agents = createAgents(30, 27), { eye, target, fov } = SHOTS.behindCarrier, point = new THREE.Vector3();
  const camera = new THREE.PerspectiveCamera(fov, 2.17, 0.1, 200);
  const seen: number[] = [], cut: string[] = [];
  for (let i = 0; i < 60 * 6; i++) { // one run and the contact after it
    agents.update(1 / 60);
    const c = agents.states[agents.carrier];
    camera.position.set(c.x + eye[0], eye[1], c.z + eye[2]); camera.lookAt(c.x + target[0], target[1], c.z + target[2]); camera.updateMatrixWorld();
    const at = (a: typeof c, y: number) => point.set(a.x, y, a.z).project(camera);
    const attack = agents.states.filter((_, k) => agents.looks[k].team === 0);
    seen.push(attack.filter(a => { const p = at(a, 1); return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1; }).length);
    attack.forEach((a, k) => {
      const head = at(a, 1.8), show = head.z < 1 && Math.abs(head.x) < 1 && head.y > -1 && head.y < 1;
      if (show && at(a, 0).y < -1.12) cut.push(`${k} at ${i}`);
    });
  }
  expect(Math.min(...seen)).toBeGreaterThanOrEqual(9);
  expect(cut).toEqual([]);
});
test('a minute is held to the pace that was asked for, and to the slower one if that changed on the way', () => {
  const facts = { calls: 20, triangles: 1000, width: 10, height: 5, textureMB: 90, scale: 1 }, { cases, timing } = longTest('balanced'), r = new BenchRunner(cases, timing); clock.now = 0; r.start(); r.frame(0, cost);
  while (!r.results.length) { const fps = clock.now < 40_000 ? 60 : 30; r.frame(clock.now += 1000 / fps, cost, { ...facts, goal: fps }); }
  while (r.results.length < 2) r.frame(clock.now += 1000 / 30, cost, { ...facts, goal: 30 });
  expect(r.results.map(c => c.goal)).toEqual([30, 30]); expect(formatReport(r.results, device).match(/PASS/g)).toHaveLength(2);
});
test.each([['balanced', 30, 30, 25, 'PASS'], ['balanced', 30, 30, 24, 'FAIL'], ['balanced', 30, 28, 27, 'FAIL'], ['balanced', 60, 30, 28, 'FAIL'], ['performance', 60, 60, 45, 'PASS'], ['performance', 60, 40, 40, 'FAIL'], ['high', 60, 60, 49, 'FAIL']] as const)('%s asked for %s pictures a second: %s, slowest %s is a %s', (preset, goal, medianFps, low1Fps, verdict) =>
  expect(formatReport(sample({ preset, goal, medianFps, low1Fps }), device)).toContain(`slowest 1% ${low1Fps} fps, ${verdict}`));
test('the report says how warm the phone got, as far as it is known', () => {
  const cool = { status: 0, headroom: 0.41, battery: 30.5, saver: false }, warm = { status: 2, headroom: 0.93, battery: 40.2, saver: false };
  const lines = (heat: DeviceInfo['heat']) => formatReport(sample({}), { ...device, heat }).split('\n').filter(l => l.startsWith('Heat'));
  expect(lines({ from: cool, to: warm, worst: 3 })).toEqual(['Heat: battery 30.5 °C, then 40.2 °C · headroom 0.41, then 0.93 · status 0, then 2, at most 3']);
  expect(lines({ from: { ...cool, headroom: NaN, status: NaN }, to: { ...warm, headroom: NaN, status: NaN }, worst: NaN })).toEqual(['Heat: battery 30.5 °C, then 40.2 °C']);
  // As it comes back from the store.
  expect(lines(JSON.parse(JSON.stringify({ from: { ...cool, headroom: NaN }, to: { ...warm, headroom: NaN }, worst: 2 })))).toEqual(['Heat: battery 30.5 °C, then 40.2 °C · status 0, then 2, at most 2']);
  expect(lines(undefined)).toEqual([]); expect(lines({ from: { ...cool, headroom: NaN, status: NaN, battery: NaN }, to: { ...cool, headroom: NaN, status: NaN, battery: NaN }, worst: NaN })).toEqual([]);
});
