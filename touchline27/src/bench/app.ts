import * as THREE from 'three';
import { loadFalls, type Falls } from '../anim/falls';
import { loadAssets, type Assets } from '../assets';
import { LOOKS } from '../config/heat';
import { match } from '../config/match';
import type { Fps, Quality } from '../config/phones';
import { SHOTS, type CameraShot } from '../config/shots';
import { hooks } from '../debug';
import { keepAwake, readHeat } from '../phone';
import { Cooling } from '../render/cooling';
import { effortOf, type Effort } from '../render/effort';
import { createPacer } from '../render/pace';
import { ResolutionScaler } from '../render/resolution';
import { createStats } from '../render/stats';
import { levelOf, loadFit, loadSettings } from '../save/store';
import { formatReport, PRESET_NAMES, WEATHER_NAMES, type CaseResult, type DeviceInfo } from './report';
import { BenchRunner, CASES, longTest, STANDARD, type BenchCase, type Facts, type FrameCost } from './runner';
import { checkSupport, CLOSED, describePhone, describeShaderError, GpuTimer, gpuName, measureRefresh, MESSAGES } from './support';
import { createStage, type Scene } from './stage';
import { Ui, type Look, type Screen } from './ui';

const FRAME_MS = 1000 / 60;

const SAVED = 'touchline27.lastTest';

interface Saved { results: CaseResult[]; device: DeviceInfo }
/** The last test, kept so that a stray swipe or a crash does not cost anyone 14 minutes. */
function readSaved(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Saved | null;
    return saved && saved.results.length ? saved : null;
  } catch { return null; }
}

/** The phone test: menu, benchmark, long test, results and look-around mode. */
export async function startApp(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  // For the automatic checks: one-second cases in a small picture.
  const fast = query.has('fast');
  let screen: Screen = 'menu', stopped = false, saved = readSaved(), warning = '';
  let runner: BenchRunner | null = null, long = false, scaler: ResolutionScaler | null = null, scale = 1, previous = NaN, drawn = 0, counted = 0;
  let graphics: WebGL2RenderingContext | null = null;
  const cost: FrameCost = { animMs: 0, drawMs: 0, gpuMs: null };
  let facts: Facts | undefined;
  const look: Look = { shot: 'behindCarrier', weather: match.weather, preset: 'high', slow: false };
  const device = describePhone();
  const ui = new Ui({ runTest: () => begin(false), longTest: () => begin(true), lookAround, lastResults, leave: () => { leave(); }, toMenu, look: change });
  const halt = (next: Screen) => { stopped = true; show(next); };
  const lost = () => { halt('message'); ui.message(MESSAGES.lost, () => location.reload()); };

  // The test had the page to itself, so that nothing else takes part in the numbers.
  const leave = (): boolean => { location.replace(location.pathname); return true; };
  // For the phone's Back gesture: false means that there is nowhere to go back to, so the app may close.
  hooks.back = () => { if (screen === 'message' || screen === 'problem') return false; if (screen === 'menu') return leave(); toMenu(); return true; };

  /** Whatever goes wrong on a phone far away has to be readable there. */
  const fail = (error: unknown) => {
    if (stopped) return;
    if (graphics?.isContextLost()) { lost(); return; }
    const text = String((error as Error | undefined)?.stack ?? error);
    hooks.failed = text; device.faults.push(text); halt('problem');
    ui.problem(formatReport(runner?.results ?? [], device), () => location.reload());
  };
  addEventListener('error', e => fail(e.error ?? e.message));
  addEventListener('unhandledrejection', e => fail(e.reason));

  const problem = checkSupport();
  if (problem) { halt('message'); ui.message(problem); return; }
  ui.starting();

  const closed = CLOSED[query.get('closed') ?? ''];
  if (closed) { warning = `${closed}${saved ? ' Finished results are under Last results.' : ''}`; device.notes.push(closed); }

  let renderer: THREE.WebGLRenderer, assets: Assets, falls: [Falls, Falls];
  try {
    device.refreshHz = await measureRefresh();
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!stopped) lost(); });
    graphics = renderer.getContext() as WebGL2RenderingContext;
    [assets] = await Promise.all([loadAssets(), document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]);
    falls = [await loadFalls(assets.players), await loadFalls(assets.players)];
  } catch (error) { fail(error); return; }
  if (stopped) return;
  const gl = renderer.getContext() as WebGL2RenderingContext, stats = createStats(renderer), timer = new GpuTimer(gl);
  device.gpu = gpuName(gl);
  // three.js would carry on without the thing it could not draw, which makes the test faster and wrong.
  renderer.debug.onShaderError = (context, program, vertex, fragment) => {
    if (context.isContextLost()) return;
    const fault = describeShaderError(context, program, vertex, fragment);
    console.error(fault);
    if (!device.faults.includes(fault)) device.faults.push(fault);
    warning = 'This phone could not draw part of the picture. Run the test and send the results.';
    if (screen === 'menu') ui.menu(warning, saved !== null);
  };
  const stage = createStage(renderer, assets, falls, fast);
  hooks.stage = stage;

  function show(next: Screen): void { screen = next; hooks.screen = next; keepAwake(next === 'test' || next === 'look'); }
  function toMenu(): void {
    runner = null; scaler = null; scale = 1;
    show('menu'); ui.menu(warning, saved !== null);
  }
  // The long test plays as the game does on this phone, with everything that keeps it cool. The other one asks for all it has.
  const settings = loadSettings(), fit = loadFit(device.gpu, (navigator as { deviceMemory?: number }).deviceMemory), level: Quality = levelOf(settings, fit), pacer = createPacer();
  let cooling = new Cooling(), effort: Effort = { fps: 60, most: 1 }, looked = -Infinity;
  const hold = (): void => { effort = effortOf(settings.fps, fit, level, cooling); };
  const pace = (): Fps => (screen === 'menu' ? 30 : screen === 'test' && long ? effort.fps : 60);
  /** Reads how warm the phone is and writes it down. Android gives the headroom only now and then, so the last one that it gave counts. */
  const takeHeat = (now: number): void => {
    const to = readHeat(), since = (now - looked) / 1000; looked = now; if (!to) return;
    const { from, worst } = device.heat ?? { from: to, worst: to.status }; if (!Number.isFinite(from.headroom)) from.headroom = to.headroom; if (!Number.isFinite(to.headroom)) to.headroom = device.heat?.to.headroom ?? NaN;
    device.heat = { from, to, worst: Number.isFinite(to.status) ? Math.max(worst, to.status) : worst };
    if (long) { cooling.push(to, since); hold(); }
  };
  function begin(isLong: boolean): void {
    long = isLong; scaler = isLong ? new ResolutionScaler(FRAME_MS) : null; scale = 1;
    cooling = new Cooling(); looked = -Infinity; delete device.heat; if (isLong) hold(); takeHeat(performance.now());
    const plan = isLong ? longTest(level) : { cases: CASES, timing: STANDARD };
    runner = new BenchRunner(plan.cases, fast ? { ...plan.timing, warmUpMs: 300, measureMs: 1000, matchMs: 1000 } : plan.timing);
    hooks.runner = runner;
    runner.start(); show('test'); ui.test('Getting ready');
  }
  function lookAround(): void { scaler = new ResolutionScaler(FRAME_MS); scale = 1; show('look'); ui.look(look); }
  function lastResults(): void { if (saved) { show('results'); ui.results(saved.results, saved.device); } }
  function keep(results: readonly CaseResult[]): void {
    saved = { results: [...results], device: { ...device } };
    try { localStorage.setItem(SAVED, JSON.stringify(saved)); } catch { /* a full or closed store only costs the copy */ }
  }
  function change(to: Partial<Look>): void { Object.assign(look, to); if (to.preset || to.weather) { scaler = new ResolutionScaler(FRAME_MS); scale = 1; } ui.look(look); }

  const wanted = (): { scene: Scene; shot: CameraShot; speed: number } => {
    if (screen === 'test' && runner?.current) return { scene: runner.current, shot: SHOTS.behindCarrier, speed: 1 };
    if (screen === 'look') return { scene: { ...look, players: 30 }, shot: SHOTS[look.shot], speed: look.slow ? 0.25 : 1 };
    return { scene: { preset: 'balanced', players: 30, weather: 'floodlit' }, shot: SHOTS.establishing, speed: 1 };
  };

  const frame = (now: number) => {
    if (stopped) return;
    requestAnimationFrame(frame);
    // Results are plain text. Let the phone cool down behind them.
    if (screen === 'results' || document.hidden) { previous = NaN; return; }
    if (!(screen === 'test' && !long) && !pacer.due(now, pace())) return;
    scaler?.aim(pacer.gap(pace()), long && screen === 'test' ? effort.most : 1);
    if (screen === 'test' && now - looked >= LOOKS * 1000) takeHeat(now);
    const { scene, shot, speed } = wanted();
    if (!stage.ready(scene)) {
      if (screen === 'look') ui.loading(true);
      if (screen === 'test') ui.progress(runner!.progress, 'Building the stadium');
      // Let the message appear before the phone gets busy.
      if (stage.announce(scene)) return;
      stage.build(scene); facts = undefined;
      // The first picture is slow, because the phone translates every shader for it. Get it out of the way.
      stage.update(FRAME_MS / 1000, shot, scale, cost); stage.draw();
      const code = gl.getError();
      const note = `graphics error 0x${code.toString(16)} in ${PRESET_NAMES[scene.preset]}, ${WEATHER_NAMES[scene.weather]}`;
      if (code && !gl.isContextLost() && !device.notes.includes(note)) device.notes.push(note);
      runner?.interrupt(); previous = NaN;
      if (screen === 'look') ui.loading(false);
      return;
    }
    const took = Number.isNaN(previous) ? FRAME_MS : now - previous;
    if (runner?.current && screen === 'test') {
      const before = runner.results.length;
      runner.frame(now, cost, facts);
      const c = runner.current as BenchCase | null;
      if (!c) takeHeat(now);
      if (runner.results.length > before) keep(runner.results);
      if (!c) { const { results } = runner; show('results'); ui.results(results, device); runner = null; previous = NaN; return; }
      ui.progress(runner.progress, long ? `${c.label} of 14` : `${runner.results.length + 1} of ${CASES.length}: ${c.match ? 'Match, ' : ''}${PRESET_NAMES[c.preset]}, ${c.players} players, ${WEATHER_NAMES[c.weather]}`);
      if (!stage.ready(c)) { previous = NaN; return; }
    }
    if (scaler && !Number.isNaN(previous) && !runner?.settling) scale = scaler.push(took);
    previous = now;

    stage.update(Math.min(took / 1000, 0.25) * speed, shot, scale, cost);
    const moved = performance.now();
    stats.begin(); timer.begin(); stage.draw(); timer.end();
    const finished = performance.now();
    if (!device.loadMs) device.loadMs = finished; // since the page was opened
    drawn++;
    cost.drawMs = finished - moved; cost.gpuMs = timer.read();
    // Adding up every texture takes a moment, so look only now and then.
    if (screen === 'test' && (!facts || drawn % 20 === 0)) {
      const { calls, triangles, textureBytes } = stats.read();
      facts = { calls, triangles, textureMB: textureBytes / 1048576, scale, ...stage.size, ...(long && { goal: effort.fps }) };
    }
    if (screen === 'look' && now - counted > 1000) { ui.progress(0, `${Math.round((drawn * 1000) / (now - counted))} fps${scale < 1 ? ` at ${Math.round(scale * 100)}% size` : ''}`); drawn = 0; counted = now; }
  };

  document.addEventListener('visibilitychange', () => { runner?.interrupt(); previous = NaN; });
  toMenu();
  requestAnimationFrame(frame);
}
