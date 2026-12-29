/** The game from the first moment to the last: start screen, match, pause and full time, and whatever may come between. */
import { CUPS, type CupId } from '../config/cups';
import type { Format } from '../config/laws';
import { bodiesIn } from '../game/looks';
import { COUNTRIES, type Nation } from '../config/nations';
import * as THREE from 'three';
import { createMixer, type Mixer } from '../audio/mixer';
import { renderSounds, type SoundId } from '../audio/sounds';
import { loadFalls, type Falls } from '../anim/falls';
import { loadAssets, type Assets } from '../assets';
import { formatReport } from '../bench/report';
import { checkSupport, CLOSED, describePhone, describeShaderError, gpuName, MESSAGES } from '../bench/support';
import { hooks } from '../debug';
import { feel, tapFor } from '../haptics';
import { bot } from '../dev/bot';
import { createGround, type Ground } from '../game/ground';
import { createPlay, type Play } from '../game/play';
import { LOOKS } from '../config/heat';
import { keepAwake, readHeat } from '../phone';
import { Cooling } from '../render/cooling';
import { effortOf, type Effort } from '../render/effort';
import { createPacer } from '../render/pace';
import { ResolutionScaler } from '../render/resolution';
import { createStats } from '../render/stats';
import { createCup, record, type Cup } from '../cup/cup';
import { matchOf, resultOf, type Tab } from '../cup/view';
import { loadLineup, saveLineup } from '../save/lineups';
import { usualLineup } from '../sim/squads';
import { cupKey, dropCup, loadCup, saveCup } from '../save/cups';
import { forgetFit, lengthOf, levelOf, loadFit, loadSettings, saveFit, saveSettings, setupFrom, type Settings } from '../save/store';
import { weaker, type Fit, type Quality } from '../config/phones';
import { digest, IDLE } from '../sim/match';
import type { Match, MatchSetup, SimEvent } from '../sim/types';
import { cupScreen, cupsScreen, newCupScreen, type CupHandlers } from './cups';
import { fullTimeScreen } from './fullTime';
import { lineupScreen, reservesScreen } from './lineup';
import { pauseScreen } from './pause';
import { creditsText, Screens } from './screens';
import { settingsScreen, startScreen, type StartHandlers } from './start';
import { teamsScreen } from './teams';
import { applyTheme, button, el } from './theme';
import { GRAPHICS } from './words';

export type Screen = 'loading' | 'start' | 'settings' | 'credits' | 'teams' | 'cups' | 'cup' | 'lineup' | 'match' | 'paused' | 'reserves' | 'fullTime' | 'message' | 'problem';

/** Four rotors round a body, as one sees it from above. */
const DRONE = '<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M10 10 22 22M22 10 10 22"/><circle cx="8" cy="8" r="5"/><circle cx="24" cy="8" r="5"/><circle cx="8" cy="24" r="5"/><circle cx="24" cy="24" r="5"/><rect x="12.5" y="12.5" width="7" height="7" rx="2"/></svg>';
const FRAME_MS = 1000 / 60;
/** Seconds of joy and sorrow before the numbers come, and between two pictures of a match that stands still. */
const AFTER = 3.5, STILL = 0.5;
/** Longest step for one picture, seconds. */
const MOST = 0.25;
const NOTE = 'Building the stadium…';
/** Choices that make another match, in the same stadium. */
const MATCH: readonly string[] = ['format', 'minutes', 'minutesXV', 'nation', 'against', 'userKicks', 'difficulty'] satisfies (keyof Settings)[];

/**
 * Opens the game. For the checks: `&seed=` for every match, `&auto=1` for an average person at the controls, `&pixels=` for a smaller picture,
 * `&still=1` to move everything on by hand with `__tl27.advance(steps)` and `__tl27.draw()`, and `&stats=1` to count what is drawn.
 */
export async function startGame(first: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  applyTheme();
  const root = el('div', 'game'), screens = new Screens(), phone = describePhone(), pause = button('', 'pause', hold), eye = button('', 'eye', () => change({ view: settings.view === 'tv' ? 'drone' : 'tv' })); let canvas = first;
  pause.setAttribute('aria-label', 'Pause'); pause.append(el('i'), el('i')); pause.addEventListener('pointerdown', hold); first.after(root);
  eye.innerHTML = DRONE; eye.setAttribute('aria-label', 'Drone view');
  // They stay on the screen while Space kicks and tackles, so they must not keep the keys.
  for (const b of [pause, eye]) b.addEventListener('click', () => b.blur());
  let screen: Screen = 'loading', stopped = false, warning = CLOSED[query.get('closed') ?? ''] ?? '', settings!: Settings, /** What the phone can carry. */ fit!: Fit;
  let renderer!: THREE.WebGLRenderer, assets!: Assets, falls!: Falls, ground!: Ground, play!: Play, scaler = new ResolutionScaler(FRAME_MS), effort: Effort = { fps: 30, most: 1 }, over = 0, idle = 0;
  /** Another stadium is wanted. `begins` when the match should start, or go on, as soon as it stands. */
  let stale = false, begins = false, waits = 0;

  /** The match stands still under what is on the screen. */
  const still = (): boolean => screen === 'paused' || screen === 'reserves';
  const go = (next: Screen): void => { screen = next; hooks.screen = next; root.dataset.screen = next; idle = STILL; keepAwake(next === 'match'); adjust(); hush(); };
  const fail = (error: unknown): void => {
    if (stopped) return;
    if (renderer?.getContext().isContextLost()) { lost(); return; }
    stopped = true; const text = String((error as Error | undefined)?.stack ?? error); hooks.failed = text; phone.faults.push(text);
    go('problem'); screens.problem(formatReport([], phone), () => location.reload());
  };
  addEventListener('error', e => fail(e.error ?? e.message));
  addEventListener('unhandledrejection', e => fail(e.reason));

  // --- The graphics
  const connect = (): void => {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost(); }); if (query.has('stats')) hooks.stats = createStats(renderer);
    // Without the thing that it could not draw, three.js would just carry on.
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      if (gl.isContextLost()) return;
      const fault = describeShaderError(gl, program, vertex, fragment); console.error(fault); if (!phone.faults.includes(fault)) phone.faults.push(fault);
      warning = 'This phone could not draw part of the picture. Run the phone test under Settings and send the results.'; if (screen === 'start') home();
    };
  };
  let before: Screen = 'start', onward: (() => void) | null = null;
  /** Android took the graphics away. The match itself is safe, so it goes on with new ones. */
  const lost = (): void => {
    if (stopped || screen === 'message') return;
    before = screen; play?.session.pause(); go('message'); onward = before === 'loading' ? () => location.reload() : recover; screens.message(MESSAGES.lostMatch, onward);
  };
  const recover = (): void => {
    const fresh = canvas.cloneNode() as HTMLCanvasElement; canvas.replaceWith(fresh); canvas = fresh;
    try { ground.dispose(); renderer.dispose(); connect(); ground = build(); play.move(ground); if (play.begun) stale = false; } catch (error) { fail(error); return; }
    renew(); if (before === 'match') { screens.hide(); resume(); } else back(before);
  };
  const level = (): Quality => levelOf(settings, fit);
  const build = (): Ground => createGround(renderer, assets, { weather: settings.weather, quality: level(), players: bodiesIn('fifteens'), pixels: Number(query.get('pixels')) || undefined });
  const renew = (): void => { scaler = new ResolutionScaler(FRAME_MS); tired = false; adjust(); };

  // --- How hard the phone has to work
  const cooling = new Cooling(), memory = (navigator as { deviceMemory?: number }).deviceMemory, pacer = createPacer();
  /** Too slow for 60 in this match, but warm as well. */
  let tired = false;
  /** In a match, for the graphics that are on screen. */
  const inMatch = (): Effort => effortOf(settings.fps, tired ? { ...fit, fps: 30 } : fit, ground.quality as Quality, cooling);
  function adjust(): void { if (!ground) return; const wanted = inMatch(); effort = screen === 'match' ? wanted : { ...wanted, fps: 30 }; scaler.aim(pacer.gap(effort.fps), effort.most); }
  let looked = -Infinity;
  const look = (now: number): void => { const reading = readHeat(); if (reading) { cooling.push(reading, (now - looked) / 1000); adjust(); } looked = now; };
  /** Even the least sharp picture takes too long. Every phone is slow while it is warm or saves its battery, so that counts for this match only. */
  const strained = (): void => {
    scaler.rest(); if (cooling.warmth || cooling.saver) { if (settings.fps === 'auto' && effort.fps === 60) { tired = true; adjust(); } return; }
    const less = weaker(fit, settings, { quality: ground.quality as Quality, fps: effort.fps }); if (!less) return;
    fit = less; if (settings.quality === 'auto') saveFit(phone.gpu, fit); adjust();
  };
  /** What the settings and the pause say about it. */
  const about = (): string => (cooling.warmth ? 'The phone is warm, so the game draws less for now.' : `Auto is ${GRAPHICS[fit.quality]} at ${effortOf('auto', fit, fit.quality, cooling).fps} on this phone. Low and 30 keep it coolest.`);

  // --- Sound and touch
  let sounds: Record<SoundId, AudioBuffer> | null = null, mixer: Mixer | null = null, touched = false;
  /** There is no sound before the first tap: browsers forbid it. */
  const speak = (): void => { if (mixer || !sounds || !touched) return; mixer = createMixer(sounds); mixer.setOn(settings.sound); hooks.mixer = mixer; hush(); };
  function hush(): void { if (document.hidden || still() || screen === 'message' || screen === 'problem') mixer?.stop(); else mixer?.resume(); }
  const tapped = (): void => { touched = true; speak(); };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, tapped, { capture: true });
  const hear = (match: Match, events: readonly SimEvent[], camera: THREE.Camera): void => {
    mixer?.hear(match, events, camera); if (!settings.vibration) return; const { selected } = match.state;
    for (let i = 0; i < events.length; i++) { const tap = tapFor(events[i], selected); if (tap) feel(tap); }
  };

  // --- One match after another
  const anySeed = (): number => Number(query.get('seed')) || 1 + Math.floor(Math.random() * 0x7ffffffe);
  /** The tournament that the match in the stadium belongs to. */
  let cup: Cup | null = null;
  /** The teams that the user has picked, so that they count even when the phone will not keep them. Null is the default one. */
  const picked = new Map<string, number[] | null>(), nameOf = (format: Format, nation: Nation): string => `${format}.${nation}`;
  const lineupOf = (format: Format, nation: Nation): number[] | null => { const key = nameOf(format, nation); if (!picked.has(key)) picked.set(key, loadLineup(format, nation)); return picked.get(key)!; };
  const setup = (): MatchSetup => { const next = cup ? matchOf(cup, anySeed()) : setupFrom(settings, anySeed()), lineup = lineupOf(next.format!, next.nation); return lineup ? { ...next, lineup } : next; };
  /** Puts the next match in the stadium. It waits there until it begins. */
  const prepare = (): void => { play?.dispose(); mixer?.clear(); play = createPlay(ground, assets, falls, root, setup(), { input: query.has('auto') ? m => ({ ...IDLE, ...bot(m) }) : undefined, hear }); root.append(eye, pause); watch(); hooks.play = play; };
  const watch = (): void => { play.watchFrom(settings.view); eye.setAttribute('aria-pressed', String(settings.view === 'drone')); };
  const begin = (): void => {
    if (stale) { begins = true; return; }
    warning = ''; over = 0; renew(); screens.hide(); delete root.dataset.over; play.begin(); go('match');
  };
  const again = (): void => { prepare(); wanted(); if (stale) note(NOTE); begin(); };
  /** Pauses the match. One that is over cannot be paused, let alone played again: then its result is shown. */
  function hold(): void { if (screen !== 'match') return; if (over) { ended(); return; } play.session.pause(); play.controls.reset(); showPause(); }
  function showPause(): void { begins = false; go('paused'); screens.show('paused', ...pauseScreen(settings, cooling.warmth ? about() : '', { change, resume, reserves() { go('reserves'); screens.show('reserves', ...reservesScreen(play.session.match, { resume, back: showPause })); }, restart: again, exit: leave })); }
  function resume(): void { if (stale) { begins = true; return; } screens.hide(); play.controls.reset(); play.session.resume(); go('match'); }

  // --- The screens
  /** Looks whether the stadium is still the right one. */
  const wanted = (): void => { stale = settings.weather !== ground.weather || level() !== ground.quality; waits = 0; };
  const change = (to: Partial<Settings>): void => {
    settings = { ...settings, ...to }; saveSettings(settings); if ('sound' in to) mixer?.setOn(settings.sound); if ('view' in to) watch();
    if (to.quality || to.fps) { if (to.quality === 'auto' || to.fps === 'auto') forgetFit(); fit = loadFit(phone.gpu, memory); adjust(); }
    idle = STILL; if (to.quality || to.weather || !play.begun) wanted(); note(stale ? NOTE : ''); if (screen === 'paused') return;
    if (!stale) { if (Object.keys(to).some(key => MATCH.includes(key))) prepare(); }
  };
  const on: StartHandlers = {
    change, play: showLineup, home: () => home(), cups: toCups,
    pick(side) { const other = side === 'nation' ? 'against' : 'nation'; pickTeam(side === 'nation' ? 'You play as' : 'They play as', COUNTRIES.map(c => c.code), settings[side], settings[other], code => { if (code !== settings[side]) change(code === settings[other] ? { [side]: code, [other]: settings[side] } : { [side]: code }); home(); }, home); },
    settings() { go('settings'); screens.show('settings', ...settingsScreen(settings, about, on)); if (stale) note(NOTE); }, phoneTest() { location.replace(`${location.pathname}?test=1${query.has('closed') ? `&closed=${query.get('closed')}` : ''}`); },
    async credits() { go('credits'); screens.credits('', home); const text = await creditsText(); if (screen === 'credits') screens.credits(text, home); },
  };
  function home(): void { go('start'); screens.show('start', ...startScreen(settings, warning, on)); if (stale) note(NOTE); }
  function toStart(): void { cup = null; begins = false; renew(); prepare(); wanted(); home(); }
  let closeTeams = home;
  const pickTeam = (title: string, countries: readonly Nation[], chosen: Nation, taken: Nation | null, pick: (nation: Nation) => void, close: () => void): void => { closeTeams = close; go('teams'); screens.show('teams', ...teamsScreen(title, countries, chosen, taken, pick, close)); };

  /** The team sheets of the match in the stadium. Whoever the user picks comes into it at the kick-off. */
  function showLineup(): void {
    const { setup: now } = play.session.match, next = stale ? setup() : now, { nation } = next, format = next.format!; go('lineup');
    screens.show('lineup', ...lineupScreen({ ...next, lineup: lineupOf(format, nation) ?? undefined }, {
      back: leaveLineup, change(lineup) { picked.set(nameOf(format, nation), lineup); saveLineup(format, nation, lineup); },
      play() { if (!stale && String(lineupOf(format, nation) ?? usualLineup(format)) !== String(play.session.match.squads[0].map(p => p.shirt))) prepare(); begin(); },
    })); if (stale) note(NOTE);
  }
  function leaveLineup(): void { if (cup) showCup(); else home(); }

  // --- The tournaments
  let cupFormat: Format | null = null, tab: Tab['id'] | null = null;
  /** Those that have begun, so that they go on even when the phone will not keep them. */
  const begun = new Map<string, Cup>();
  const cupOf = (id: CupId, format: Format): Cup | null => { const key = cupKey(id, format); if (!begun.has(key)) { const kept = loadCup(id, format); if (kept) begun.set(key, kept); } return begun.get(key) ?? null; };
  const keep = (now: Cup): void => { begun.set(cupKey(now.setup.id, now.setup.format), now); saveCup(now); };
  /** A tournament that has not begun yet, as the user would play it. */
  const fresh = (id: CupId, format: Format): Cup => { const teams = CUPS[id].groups.flat(); return createCup({ id, format, nation: teams.includes(settings.nation) ? settings.nation : teams[0], minutes: settings[lengthOf(format)], difficulty: settings.difficulty, seed: anySeed() }); };
  function toCups(): void { cupFormat ??= settings.format; const format = cupFormat; go('cups'); screens.show('cups', ...cupsScreen(format, id => cupOf(id, format), { format(f) { cupFormat = f; toCups(); }, open(id) { tab = null; enterCup(cupOf(id, format) ?? fresh(id, format)); }, back: toStart })); }
  /** Puts its next match in the stadium, and shows how it stands. */
  function enterCup(now: Cup): void { cup = now; begins = false; renew(); prepare(); wanted(); showCup(); }
  function showCup(): void { const now = cup!, { id, format } = now.setup, on = cupOf(id, format) === now; go('cup'); play.picture.beside = on; screens.show('cup', ...(on ? cupScreen(now, tab, onCup) : newCupScreen(now, onCup))); if (stale) note(NOTE); }
  const onCup: CupHandlers = {
    change(to) { enterCup(createCup({ ...cup!.setup, ...to })); }, start() { keep(cup!); showCup(); }, tab(id) { tab = id; showCup(); }, play: showLineup, back: toCups,
    pick() { const { plan, setup: now } = cup!; pickTeam('You play as', plan.groups.flat(), now.nation, null, nation => enterCup(createCup({ ...now, nation })), showCup); },
    // One that is over is kept until the new one starts.
    anew() { const { champion, setup: { id, format } } = cup!; if (!champion) { begun.delete(cupKey(id, format)); dropCup(id, format); } tab = null; enterCup(fresh(id, format)); },
  };
  /** Out of a match, or away from its result. A match of a tournament that was not played to its end is still to be played. */
  function leave(): void { if (cup) { tab = null; enterCup(cup); } else toStart(); }
  const note = (text: string): void => { document.querySelector('.ui .note')?.remove(); if (text) document.querySelector('.ui')!.append(el('p', 'note', text)); };
  const ended = (): void => { go('fullTime'); screens.show('fullTime', ...fullTimeScreen(play.session.match, cup ? { next: 'Continue', onward: leave } : { next: 'Play again', onward: again, home: toStart })); };
  const back = (to: Screen): void => { if (to === 'paused' || to === 'reserves') { screen = 'match'; hold(); } else if (to === 'fullTime') { play.session.resume(); ended(); } else { play.session.resume(); if (to === 'lineup') showLineup(); else if (to === 'cup' && cup) showCup(); else if (cup) toStart(); else home(); } };

  // False means that there is nowhere to go back to, so the app may close.
  hooks.back = (): boolean => {
    if (screen === 'match') hold(); else if (screen === 'paused') resume(); else if (screen === 'reserves') showPause(); else if (screen === 'lineup') leaveLineup(); else if (screen === 'fullTime') leave(); else if (screen === 'settings' || screen === 'credits') home(); else if (screen === 'teams') closeTeams(); else if (screen === 'cup') toCups(); else if (screen === 'cups') toStart(); else if (screen === 'message' && onward) onward(); else return false;
    return true;
  };
  hooks.digest = () => digest(play.session.match.state);
  addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat && hooks.back()) e.preventDefault(); else if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && screen === 'match') eye.click(); });
  addEventListener('resize', () => { idle = STILL; }); addEventListener('blur', hold); addEventListener('pagehide', hold); document.addEventListener('visibilitychange', () => { if (document.hidden) hold(); hush(); });

  // --- What happens in every picture
  const frame = (dt: number): boolean => {
    if (stopped || screen === 'message' || screen === 'loading') return false;
    if (stale) {
      // Let the note appear before the phone gets busy.
      if (waits++ < 2) return false;
      stale = false; if (play.begun) { ground.dispose(); ground = build(); play.move(ground); } else { play.dispose(); ground.dispose(); ground = build(); prepare(); }
      renew(); play.frame(FRAME_MS / 1000); play.draw(); note(''); if (begins) { begins = false; if (play.begun) resume(); else begin(); } return true;
    }
    if (still()) { idle += dt; if (idle < STILL) return false; idle = 0; }
    play.frame(dt);
    if (screen === 'match' && play.session.match.state.phase === 'fullTime') { if (!over) { root.dataset.over = ''; if (cup) { record(cup, resultOf(play.session.match.state)); keep(cup); } } if ((over += dt) > AFTER) ended(); }
    return true;
  };
  let last = NaN;
  const tick = (now: number): void => {
    if (stopped) return;
    requestAnimationFrame(tick); if (document.hidden) { last = NaN; return; } if (!pacer.due(now, effort.fps)) return; scaler.aim(pacer.gap(effort.fps), effort.most); if (now - looked >= LOOKS * 1000) look(now);
    const took = Number.isNaN(last) ? FRAME_MS : now - last; last = now;
    if (!frame(Math.min(took / 1000, MOST))) return;
    if (!still()) { ground.view.setScale(scaler.push(took)); if (screen === 'match' && scaler.strained) strained(); } play.draw();
  };
  Object.assign(hooks, { advance(steps: number) { for (let i = 0; i < steps; i++) frame(FRAME_MS / 1000); }, draw() { play.draw(); }, /** The stadium that is wanted stands. */ settled: () => !stale, effort: () => ({ ...effort, match: inMatch().fps, scale: scaler.now, warmth: cooling.warmth, level: ground.quality, fit }) });

  const problem = checkSupport();
  if (problem) { stopped = true; go('message'); screens.message(problem); return; }
  go('loading'); screens.show('loading', el('h1', 'name', 'Touchline Rugby 27'), el('p', 'lead', 'Loading…'));
  try {
    connect(); [assets] = await Promise.all([loadAssets(), document.fonts.load('700 100px Barlow'), document.fonts.load('500 40px Barlow')]); falls = await loadFalls(assets.players);
    if (stopped || renderer.getContext().isContextLost()) return;
    phone.gpu = gpuName(renderer.getContext()); fit = loadFit(phone.gpu, memory); settings = loadSettings(); ground = build(); prepare(); play.frame(FRAME_MS / 1000); play.draw(); phone.loadMs = performance.now();
  } catch (error) { fail(error); return; }
  home(); if (!query.has('still')) requestAnimationFrame(tick);
  // Not before there is something to look at.
  sounds = await renderSounds(48000); speak();
}
