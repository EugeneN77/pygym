/** The match display: scoreboard, name plate, advice, the meter of a kick at goal, and what has just happened. It writes to the page only what has changed. */
import { Vector3, type Camera } from 'three';
import { PITCH, rules } from '../config/rules';
import { clamp } from '../core/math';
import { buttonsOf } from '../sim/buttons';
import { ends, lawsOf, sudden } from '../sim/flow';
import { GREEN, pointerOf } from '../sim/contest';
import { inTime } from '../sim/selection';
import type { Match, MatchState, Offence, Phase, PieceKind, SimEvent, SquadPlayer, Team } from '../sim/types';
import { opponentOf } from '../sim/squads';
import { el } from './theme';

const PIECES: Record<PieceKind, string> = { kickOff: 'Kick-off', dropOut: '22 drop-out', goalDropOut: 'Goal line drop-out', freeKick: 'Free kick', lineout: 'Lineout', scrum: 'Scrum', penalty: 'Penalty', penaltyTap: 'Tap', penaltyTouch: 'Kick to touch', shot: 'Kick at goal' };
const OFFENCES: Record<Offence, string> = { holdingOn: 'Holding on', highTackle: 'High tackle' };
const PHASES: Partial<Record<Phase, string>> = { lineout: 'Lineout', scrum: 'Scrum', tap: 'Tap and go', try: 'Try', conversion: 'Conversion', penalty: 'Penalty', shot: 'Kick at goal', review: 'TMO review' };

/** The line under the score. The distance is what the side with the ball still has to go. */
export function statusLine(state: MatchState): string {
  const { phase, restart } = state;
  if (phase === 'halfTime') return state.half === 1 ? 'Half-time' : 'Extra time';
  if (phase === 'fullTime') return 'Full time';
  if (state.lastPlay && phase !== 'review') return 'Last play';
  const half = state.half === 1 ? '1st half' : state.half === 2 ? '2nd half' : sudden(state) ? 'Next score wins' : 'Extra time', what = phase === 'restart' ? PIECES[restart?.kind ?? 'kickOff'] : PHASES[phase];
  if (what) return `${half} · ${what}`;
  const far = PITCH.halfLength + state.ball.z * (state.attacking === 0 ? 1 : -1);
  return `${half} · Phase ${state.phaseCount} · ${Math.max(0, Math.round(far))} m`;
}
/** What to do now, for somebody who does not know the buttons yet. */
export function promptFor(state: MatchState): string {
  const { main, left, right, read } = buttonsOf(state);
  if (main?.enabled) switch (main.id) {
    case 'kickOff': return 'Aim, then tap Kick off. Pull back for a short one';
    case 'convert': return 'Tap Convert in the green';
    case 'shoot': return 'Tap Shoot in the green';
    case 'secure': return 'Tap Secure';
    case 'steal': return 'Tap Steal';
    case 'drive': return 'Tap Drive in the green';
    case 'jump': return 'Tap Jump in the green';
    case 'kickOut': return `Tap Kick out to end the ${state.half === 1 ? 'half' : ends(state) && (!state.setup.decides || state.score[0] !== state.score[1]) ? 'match' : 'period'}`;
  }
  if (left?.id === 'penaltyTap' && left.enabled) return main?.enabled ? 'Tap and run, kick to touch, or go for the posts' : 'Tap and run, or kick to touch';
  if (read?.id === 'shootDrop' && read.enabled) return 'Tap Shoot in the green';
  if (left?.id === 'offloadL' && (left.enabled || right?.enabled)) return 'Offload before you go down';
  return read?.id !== 'catch' ? '' : inTime(state, state.players[state.selected]) ? 'Get under it, then tap Catch' : 'Chase the ball';
}
/** Seconds as `m:ss`. It says 0:00 only when time is up. */
export function clockText(seconds: number): string { const s = Math.max(0, Math.ceil(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
export const plateOf = ({ shirt, name }: SquadPlayer): string => `${shirt} ${name}`;

/** A pointer that has to be stopped in the green: where it is, −1 to 1, how much of the way to either end is green, the seconds left, if they matter, and how it went, once somebody has tapped. */
export interface Pointer { readonly x: number; readonly green: number; readonly left: string; readonly tapped: '' | 'well' | 'badly' }
/** The pointer that waits for the user's thumb now. Null while there is none. */
export function pointerFor(state: MatchState): Pointer | null {
  const { setPiece, meter, shot, aiming, kick, setup } = state, contest = setPiece?.contest;
  if (contest) {
    if (state.next || setup.autoplay || contest.decided) return null;
    const tapped = contest.at < 0 ? '' : contest.well ? 'well' : 'badly'; return { x: pointerOf(tapped ? { time: contest.at } : setPiece), green: GREEN, left: '', tapped };
  }
  if (!meter || kick || (shot ? shot.team : state.players[aiming!.player].team) !== 0) return null;
  return { x: meter.x, green: Math.min(1, rules.goalWidth / meter.spread), left: String(Math.ceil(meter.secondsLeft)), tapped: '' };
}
/** What is called out, and for how many seconds. */
interface Call { title: string; more: string; for: number }
function callOf(e: SimEvent, match: Match, codes: readonly string[]): Call | null {
  const nameOf = (id: number): string => { const n = match.squads[0].length; return plateOf(match.squads[id < n ? 0 : 1][id % n]); };
  switch (e.type) {
    // What the TMO has decided stands on their own strip.
    case 'try': return e.how === 'given' ? null : { title: 'Try', more: nameOf(e.player), for: rules.tryPause };
    case 'conversion': return { title: e.good ? 'Conversion good' : 'Conversion missed', more: '', for: 1.8 };
    case 'shot': return { title: e.good ? 'Penalty goal' : 'Penalty missed', more: e.good ? nameOf(e.player) : '', for: 1.8 };
    case 'dropGoal': return { title: e.good ? 'Drop goal' : 'Drop goal missed', more: e.good ? nameOf(e.player) : '', for: 1.8 };
    // Several steps of the rules may lie between that and this picture.
    case 'penalty': return match.state.time - match.state.reviewed < 0.5 ? null : { title: 'Penalty', more: OFFENCES[e.why], for: 1.8 };
    case 'knockOn': return { title: 'Knock-on', more: nameOf(e.player), for: 1.8 };
    case 'heldUp': return match.state.review ? null : { title: 'Held up', more: nameOf(e.player), for: 1.8 };
    case 'fiftyTwentyTwo': return { title: '50:22', more: codes[e.team], for: 1.8 };
    case 'substitute': return { title: 'Reserve on', more: `${plateOf(e.on)} for ${plateOf(e.off)}`, for: 2.6 };
    case 'turnover': return { title: 'Turnover', more: codes[e.team], for: 1.4 };
    case 'setPiece': return e.kind === 'conversion' || e.kind === 'kickOff' ? null : { title: PIECES[e.kind], more: codes[e.team], for: 1.8 };
    case 'whistle': return e.why === 'halfTime' ? { title: 'Half-time', more: '', for: 2.5 } : e.why === 'extraTime' ? { title: 'Extra time', more: match.state.half >= 2 + lawsOf(match.state).extra.before ? 'The next score wins' : match.state.half === 2 ? 'First period' : 'Second period', for: 2.5 } : null;
    default: return null;
  }
}

export interface Place { readonly x: number; readonly z: number }
export interface Hud {
  /** What is being called out, as `title|more`, or nothing. */
  readonly call: string;
  /** `places` are where the players are drawn, a little behind where the rules have them. */
  update(match: Match, camera: Camera, events?: readonly SimEvent[], places?: readonly Place[]): void;
  dispose(): void;
}

/** The name stands this high over the turf, metres. */
const HEAD = 2.05;
/** Half a pixel is not worth a new layout. */
const fine = (v: number): number => Math.round(v * 2) / 2;

export function createHud(root: HTMLElement): Hud {
  const text = (e: HTMLElement): ((now: string) => void) => { let was = ''; return now => { if (now !== was) { was = now; e.textContent = now; } }; };
  const styled = (e: HTMLElement, key: 'transform' | 'width'): ((now: string) => void) => { let was = ''; return now => { if (now !== was) { was = now; e.style[key] = now; } }; };
  const shown = (e: HTMLElement): ((now: boolean) => void) => { let was = false; e.hidden = true; return now => { if (now !== was) { was = now; e.hidden = !now; } }; };

  const flags = [el('img', 'flag'), el('img', 'flag')], codes = [el('b'), el('b')], points = [el('strong'), el('strong')], clock = el('time'), status = el('p', 'now'), spot = el('i'), way = el('div', 'way', spot);
  for (const f of flags) f.alt = '';
  const board = el('div', 'board', el('div', 'score', flags[0], codes[0], points[0], points[1], codes[1], flags[1], clock), el('div', 'where', way, status));
  const power = el('i'), bar = el('div', 'power', power), name = el('span'), plate = el('div', 'plate', bar, name);
  const green = el('i', 'green'), pointer = el('i', 'pointer'), left = el('b'), meter = el('div', 'meter', el('div', 'track', green, pointer), left);
  const prompt = el('p', 'prompt'), title = el('b'), more = el('span'), call = el('div', 'call', title, more), thumb = el('div', 'thumb'), layer = el('div', 'hud', board, plate, prompt, meter, call, thumb);
  root.append(layer);

  const set = {
    codes: codes.map(text), points: points.map(text), clock: text(clock), status: text(status), spot: styled(spot, 'transform'), name: text(name), plateAt: styled(plate, 'transform'), plate: shown(plate), bar: shown(bar), power: styled(power, 'transform'),
    prompt: text(prompt), meter: shown(meter), tapped: (now: string): void => { if (now !== meter.dataset.tapped) meter.dataset.tapped = now; }, green: styled(green, 'width'), pointer: styled(pointer, 'transform'), left: text(left), call: shown(call), title: text(title), more: text(more), last: false,
  };
  // The part of the screen that belongs to the right thumb, and the size of everything, looked up only when the screen changes.
  let wide = 1, high = 1, thumbX = 0, thumbY = 0, stale = true, nations = '', said: Call | null = null, until = -1, saidAs = '';
  const resized = (): void => { stale = true; };
  addEventListener('resize', resized);
  const at = new Vector3();

  return {
    get call() { return saidAs; },
    update(match, camera, events = match.events, places = match.state.players) {
      const { state, setup } = match, teams = [setup.nation, opponentOf(setup)];
      if (stale) { stale = false; wide = layer.clientWidth; high = layer.clientHeight; const r = thumb.getBoundingClientRect(); thumbX = r.left; thumbY = r.top; }
      if (nations !== setup.nation) { nations = setup.nation; teams.forEach((code, i) => { set.codes[i](code); flags[i].src = `assets/flags/${code}.webp`; }); }
      for (const team of [0, 1] as Team[]) set.points[team](String(state.score[team]));
      set.clock(clockText(state.clock)); set.status(statusLine(state));
      if (state.lastPlay !== set.last) { set.last = state.lastPlay; board.toggleAttribute('data-last', set.last); }
      // Left is the user's own line, right is the one they attack.
      set.spot(`translateX(${fine(clamp(0.5 - state.ball.z / PITCH.halfLength / 2, 0, 1) * 110)}px)`);

      const { x, z } = places[state.selected], { squads } = match; at.set(x, HEAD, z).project(camera);
      const px = fine((at.x + 1) / 2 * wide), py = fine((1 - at.y) / 2 * high) - 6, clear = !(px > thumbX - 60 && py > thumbY), { phase } = state, inPlay = phase !== 'fullTime' && phase !== 'halfTime' && phase !== 'try' && phase !== 'conversion' && phase !== 'shot' && phase !== 'review' && !state.setPiece?.contest;
      set.plate(inPlay && clear && at.z < 1 && Math.abs(at.x) < 0.97 && Math.abs(at.y) < 0.97);
      set.name(plateOf(squads[0][state.selected])); set.plateAt(`translate(${px}px, ${py}px)`);
      set.bar(state.power > 0); if (state.power > 0) set.power(`scaleX(${state.power.toFixed(2)})`);

      const aims = pointerFor(state); set.prompt(promptFor(state)); set.meter(aims !== null);
      if (aims) { set.green(`${(aims.green * 100).toFixed(1)}%`); set.pointer(`translateX(${fine(aims.x * 150)}px)`); set.left(aims.left); set.tapped(aims.tapped); }

      let fresh = 0;
      for (const e of events) { if (e.type === 'substitute') fresh++; const c = callOf(e, match, teams); if (c) { said = c; until = state.time + c.for; call.toggleAttribute('data-big', c.title === 'Try'); } }
      if (fresh > 1) said = { title: `${fresh} reserves on`, more: '', for: 2.6 };
      if (said && (state.time >= until || state.review)) said = null;
      saidAs = said ? `${said.title}|${said.more}` : ''; set.call(said !== null); if (said) { set.title(said.title); set.more(said.more); }
    },
    dispose() { removeEventListener('resize', resized); layer.remove(); },
  };
}
