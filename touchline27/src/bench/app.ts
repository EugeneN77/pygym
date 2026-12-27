import * as THREE from 'three';
import { loadAssets, type Assets } from '../assets';
import { match } from '../config/match';
import { QUALITY } from '../config/quality';
import { SHOTS, type CameraShot } from '../config/shots';
import { hooks } from '../debug';
import { createMatchView, type MatchView } from '../render/matchView';
import { fitPixels, ResolutionScaler } from '../render/resolution';
import { createStats } from '../render/stats';
import { createAgents, type Agents } from './agents';
import { PRESET_NAMES, WEATHER_NAMES, type DeviceInfo } from './report';
import { BenchRunner, CASES, longTest, STANDARD, type BenchCase, type Facts, type FrameCost } from './runner';
import { checkSupport, GpuTimer, measureRefresh, MESSAGES } from './support';
import { Ui, type Look, type Screen } from './ui';

type Scene = Pick<BenchCase, 'preset' | 'players' | 'weather'>;
const FRAME_MS = 1000 / 60;

/** The phone test: menu, benchmark, long test, results and look-around mode. */
export async function startApp(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  // For the automatic checks: one-second cases in a small picture.
  const fast = query.has('fast');
  let screen: Screen = 'menu', stopped = false;
  const look: Look = { shot: 'behindCarrier', weather: match.weather, preset: 'high', slow: false };
  const ui = new Ui({ runTest: () => begin(false), longTest: () => begin(true), lookAround, toMenu, look: change });
  const halt = (text: string, press?: () => void) => { stopped = true; screen = 'message'; ui.message(text, press); };

  // For the phone's Back gesture: false means that there is nowhere to go back to, so the app may close.
  hooks.back = () => { if (screen === 'menu' || screen === 'message') return false; toMenu(); return true; };

  const problem = checkSupport();
  if (problem) { halt(problem); return; }
  ui.menu();

  const device: DeviceInfo = {
    gpu: 'unknown graphics chip', browser: /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[0].replace('/', ' ').replace(/(\.0)+$/, '') ?? 'unknown browser',
    screen: `${Math.round(screenSize().w * devicePixelRatio)} × ${Math.round(screenSize().h * devicePixelRatio)}`, refreshHz: await measureRefresh(), loadMs: 0,
  };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext() as WebGL2RenderingContext, stats = createStats(renderer), timer = new GpuTimer(gl);
  const chip = gl.getExtension('WEBGL_debug_renderer_info');
  device.gpu = String(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); halt(MESSAGES.lost, () => location.reload()); });

  const [assets] = await Promise.all([loadAssets(), document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]) as [Assets, unknown, unknown];
  const stage = createStage(renderer, assets, fast);

  let runner: BenchRunner | null = null, long = false, scaler: ResolutionScaler | null = null, scale = 1, previous = NaN, drawn = 0, counted = 0;
  const cost: FrameCost = { animMs: 0, drawMs: 0, gpuMs: null };
  let facts: Facts | undefined;

  function show(next: Screen): void { screen = next; hooks.screen = next; }
  function toMenu(): void {
    runner = null; scaler = null; scale = 1;
    show('menu'); ui.menu();
  }
  function begin(isLong: boolean): void {
    long = isLong; scaler = isLong ? new ResolutionScaler(FRAME_MS) : null; scale = 1;
    const plan = isLong ? longTest() : { cases: CASES, timing: STANDARD };
    runner = new BenchRunner(plan.cases, fast ? { warmUpMs: isLong ? 0 : 300, measureMs: 1000 } : plan.timing);
    hooks.runner = runner;
    runner.start(); show('test'); ui.test('Getting ready');
  }
  function lookAround(): void { scaler = new ResolutionScaler(FRAME_MS); scale = 1; show('look'); ui.look(look); }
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
    const { scene, shot, speed } = wanted();
    if (!stage.ready(scene)) {
      if (screen === 'look') ui.loading(true);
      if (screen === 'test') ui.progress(runner!.progress, 'Building the stadium');
      // Let the message appear before the phone gets busy.
      if (stage.announce(scene)) return;
      stage.build(scene); facts = undefined;
      // The first picture is slow, because the phone translates every shader for it. Get it out of the way.
      stage.update(FRAME_MS / 1000, shot, scale); stage.draw();
      runner?.interrupt(); previous = NaN;
      if (screen === 'look') ui.loading(false);
      return;
    }
    const took = Number.isNaN(previous) ? FRAME_MS : now - previous;
    if (runner?.current && screen === 'test') {
      runner.frame(now, cost, facts);
      const c = runner.current as BenchCase | null;
      if (!c) { const { results } = runner; show('results'); ui.results(results, device); runner = null; previous = NaN; return; }
      ui.progress(runner.progress, long ? `${c.label} of 14` : `${runner.results.length + 1} of ${CASES.length}: ${PRESET_NAMES[c.preset]}, ${c.players} players, ${WEATHER_NAMES[c.weather]}`);
      if (!stage.ready(c)) { previous = NaN; return; }
    }
    if (scaler && !Number.isNaN(previous)) scale = scaler.push(took);
    previous = now;

    const began = performance.now();
    stage.update(Math.min(took / 1000, 0.25) * speed, shot, scale);
    const moved = performance.now();
    stats.begin(); timer.begin(); stage.draw(); timer.end();
    const finished = performance.now();
    if (!device.loadMs) device.loadMs = finished; // since the page was opened
    drawn++;
    cost.animMs = moved - began; cost.drawMs = finished - moved; cost.gpuMs = timer.read();
    // Adding up every texture takes a moment, so look only now and then.
    if (screen === 'test' && (!facts || drawn % 20 === 0)) {
      const { calls, triangles, textureBytes } = stats.read();
      facts = { calls, triangles, textureMB: textureBytes / 1048576, heapMB: heap(), scale, ...stage.size };
    }
    if (screen === 'look' && now - counted > 1000) { ui.progress(0, `${Math.round((drawn * 1000) / (now - counted))} fps${scale < 1 ? ` at ${Math.round(scale * 100)}% size` : ''}`); drawn = 0; counted = now; }
  };

  document.addEventListener('visibilitychange', () => { runner?.interrupt(); previous = NaN; });
  show('menu');
  requestAnimationFrame(frame);
}

function screenSize() { return { w: Math.max(window.screen.width, window.screen.height), h: Math.min(window.screen.width, window.screen.height) }; }
function heap(): number { return ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576; }

/** Holds the match that is on show, and rebuilds it when another preset, weather or number of players is wanted. */
function createStage(renderer: THREE.WebGLRenderer, assets: Assets, fast: boolean) {
  let view: MatchView | null = null, agents: Agents | null = null, shown = '', announced = '', width = 0, height = 0, cssW = 0, cssH = 0;
  let x = 0, z = 0;
  const key = (s: Scene) => `${s.preset} ${s.players} ${s.weather}`;
  const fit = (preset: Scene['preset']) => {
    cssW = innerWidth; cssH = innerHeight;
    const size = fitPixels(cssW, cssH, devicePixelRatio, fast ? 40_000 : QUALITY[preset].maxPixels);
    width = size.width; height = size.height; view!.setSize(width, height);
  };
  return {
    ready: (s: Scene) => key(s) === shown,
    /** True the first time a scene is asked for, so that the caller can show a message first. */
    announce(s: Scene) { const first = announced !== key(s); announced = key(s); return first; },
    build(s: Scene) {
      view?.dispose();
      view = createMatchView(renderer, assets, { weather: s.weather, quality: QUALITY[s.preset], players: s.players, seed: match.seed });
      agents = createAgents(s.players as 14 | 30, match.seed);
      view.setLooks(agents.looks); view.setPriority(agents.carrier, 1); view.setMood(0.3);
      const c = agents.states[agents.carrier]; x = c.x; z = c.z;
      shown = key(s); fit(s.preset);
    },
    update(dt: number, shot: CameraShot, scale: number) {
      if (innerWidth !== cssW || innerHeight !== cssH) fit(shown.split(' ')[0] as Scene['preset']);
      agents!.update(dt);
      // The camera trails the ball carrier like one on a cable.
      const c = agents!.states[agents!.carrier], ease = 1 - Math.exp(-dt * 2.2);
      x += (c.x - x) * ease; z += (c.z - z) * ease;
      const close = shot === SHOTS.closeUp;
      view!.setScale(scale); view!.aim(shot, close ? c.x : x, close ? c.z : z); view!.update(dt, agents!.states);
    },
    draw() { view!.render(); },
    get size() { return { width, height }; },
  };
}
