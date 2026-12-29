/** Turns what happens in the match into what there is to hear: where it happens, how hard, and what the crowd makes of it. */
import type { Camera } from 'three';
import { clamp, hypot } from '../core/math';
import { threat } from '../game/stands';
import { stageOf } from '../sim/review';
import type { Match, MatchState, SimEvent } from '../sim/types';
import type { SoundId } from './sounds';

export interface Mixer {
  /** Everything that happened since the last picture, heard from where the camera is. */
  hear(match: Match, events: readonly SimEvent[], camera: Camera): void;
  setOn(on: boolean): void;
  /** Silence, at once, until `resume`. */
  stop(): void;
  resume(): void;
  /** Ends every sound but the murmur: another match begins. */
  clear(): void;
  /** How many sounds there are now, the crowd's murmur among them. */
  readonly playing: number;
  readonly silent: boolean;
  dispose(): void;
}
export interface MixerOptions { context?: BaseAudioContext; /** Without the crowd's murmur, for the checks. */ murmur?: boolean }

/** Most sounds at once, and as loud as it ever gets: −1 dB. */
const MOST = 12, CEILING = 0.891;
/** How loud each thing is next to the others. */
const LOUD = { whistle: 0.3, boot: 0.75, thud: 0.8, catch: 0.32, land: 0.3, roar: 1.5, groan: 0.8, swell: 0.6, turnover: 0.45, pack: 0.7, goodKick: 0.9, missedKick: 0.6, ruled: 0.8 };
/** The murmur while nothing goes on, how much a chance to score adds, and its share while somebody kicks at goal or everybody watches a replay. */
const MURMUR = { calm: 0.15, tense: 0.16, hush: 0.45 };
/** Metres from which a sound gets quieter, and the least that is left of it. */
const NEAR = 15, LEAST = 0.3;
/** Seconds between two rises of the crowd, and from one blast of the whistle to the next. */
const RISES = 9, BLASTS = 0.42;

export function createMixer(sounds: Record<SoundId, AudioBuffer>, { context = new AudioContext({ latencyHint: 'interactive' }), murmur = true }: MixerOptions = {}): Mixer {
  const master = context.createGain(), press = context.createDynamicsCompressor(), edge = context.createWaveShaper(), curve = new Float32Array(1025);
  press.threshold.value = -12; press.knee.value = 10; press.ratio.value = 5; press.attack.value = 0.003; press.release.value = 0.2;
  // Whatever still gets through is bent, not cut off.
  for (let i = 0; i < curve.length; i++) { const x = i / 512 - 1; curve[i] = CEILING * Math.tanh(x / CEILING * 1.15); } edge.curve = curve;
  master.connect(press).connect(edge).connect(context.destination);

  interface Voice { source: AudioBufferSourceNode; gain: GainNode; loud: number }
  const voices: Voice[] = [], crowd = context.createGain(); let level = MURMUR.calm, told = -1, toldAt = -9, rose = -99, near = 0, on = true, stopped = false;
  crowd.gain.value = level; crowd.connect(master);
  if (murmur) { const bed = context.createBufferSource(); bed.buffer = sounds.bed; bed.loop = true; bed.connect(crowd); bed.start(); }

  const play = (id: SoundId, loud: number, side = 0, wait = 0, rate = 1): void => {
    // Time stands still while it is silent, so everything would sound at once afterwards.
    if (!on || stopped) return;
    if (voices.length >= MOST - 1) { let least = 0; for (let i = 1; i < voices.length; i++) if (voices[i].loud < voices[least].loud) least = i; if (voices[least].loud >= loud) return; voices[least].source.stop(); voices.splice(least, 1); }
    const source = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner(), voice: Voice = { source, gain, loud };
    source.buffer = sounds[id]; source.playbackRate.value = rate; gain.gain.value = loud; pan.pan.value = side; source.connect(gain).connect(pan).connect(master);
    source.onended = () => { const i = voices.indexOf(voice); if (i >= 0) voices.splice(i, 1); pan.disconnect(); }; voices.push(voice); source.start(context.currentTime + Math.max(0, wait));
  };
  /** The same from a place on the pitch. */
  const playAt = (id: SoundId, loud: number, x: number, z: number, { position: p, matrixWorld: { elements: e } }: Camera, wait = 0, rate = 1): void => {
    const dx = x - p.x, dz = z - p.z, far = Math.max(1, hypot(dx, dz, p.y)); play(id, loud * clamp(NEAR / far, LEAST, 1), clamp((dx * e[0] + dz * e[2]) / far, -1, 1) * 0.8, wait, rate);
  };
  const rise = (loud: number): void => { if (context.currentTime - rose > RISES) { rose = context.currentTime; play('swell', loud); } };

  const answer = (e: SimEvent, events: readonly SimEvent[], { players, score, ball, setPiece }: MatchState, camera: Camera): void => {
    switch (e.type) {
      case 'whistle': {
        // Nobody blows for a try before the ball is down.
        let wait = 0; if (e.why === 'try') for (const t of events) if (t.type === 'try') wait = t.in + 0.25;
        const short = e.why === 'fullTime' ? 2 : e.why === 'halfTime' || e.why === 'extraTime' ? 1 : 0; for (let i = 0; i < short; i++) play('whistleShort', LOUD.whistle, 0.1, wait + i * BLASTS);
        play(e.why === 'start' || e.why === 'stoppage' ? 'whistleShort' : 'whistleLong', LOUD.whistle, 0.1, wait + short * BLASTS);
        if (e.why === 'fullTime' && score[0] !== score[1]) { const won = score[0] > score[1]; play(won ? 'roar' : 'groan', won ? LOUD.roar : LOUD.groan, 0, 1); } return;
      }
      case 'launch': { const p = players[e.player]; playAt('boot', LOUD.boot * (e.kick === 'chip' ? 0.6 : 1), p.x, p.z, camera, 0, 0.94 + (e.player % 5) * 0.03); return; }
      case 'hit': { const p = players[e.carrier], hard = clamp((e.speed - 2) / 7, 0, 1); playAt(hard > 0.66 ? 'thud3' : hard > 0.33 ? 'thud2' : 'thud1', LOUD.thud * (0.55 + 0.45 * hard), p.x, p.z, camera, 0, 0.93 + (e.tackler % 6) * 0.03); return; }
      case 'grounded': playAt('thud1', LOUD.land, e.x, e.z, camera, 0.25, 0.85); return;
      case 'catch': playAt('catch', LOUD.catch, ball.x, ball.z, camera, e.in, 0.92 + (e.player % 4) * 0.05); return;
      case 'try': { const ours = players[e.player].team === 0; play(ours ? 'roar' : 'groan', ours ? LOUD.roar : LOUD.groan, 0, e.in); rose = context.currentTime; return; }
      case 'conversion': case 'shot': case 'dropGoal': { const ours = players[e.player].team === 0; if (ours) play(e.good ? 'roar' : 'groan', e.good ? LOUD.goodKick : LOUD.missedKick, 0, 0.1, 1.05); return; }
      case 'turnover': case 'penalty': case 'fiftyTwentyTwo': if (e.team === 0) rise(LOUD.turnover); return;
      // What comes of a ball over the line is heard as a try or as one that was held up.
      case 'verdict': if (e.what !== 'grounding') { rose = context.currentTime; play(e.team === 0 ? 'swell' : 'groan', LOUD.ruled, 0, 0.1); } return;
      case 'heldUp': if (players[e.player].team === 0) play('groan', LOUD.missedKick, 0, 0.1, 1.05); else rise(LOUD.turnover); return;
      // Eight a side meet when the front rows have bound.
      case 'setPiece': if (setPiece?.places === 'pack') playAt('thud3', LOUD.pack, e.x, e.z, camera, 0.95, 0.8); return;
    }
  };

  const settle = (): void => { if (!('suspend' in context) || !(context instanceof AudioContext)) return; (on && !stopped ? context.resume() : context.suspend()).catch(() => { /* The game goes on without sound. */ }); };
  // Fades out where it can be heard, or it would click.
  const clear = (): void => { const now = context.currentTime, fade = context.state === 'running' ? 0.1 : 0; for (const { source, gain } of voices.splice(0)) { gain.gain.setTargetAtTime(0, now, 0.02); source.stop(now + fade); } };
  return {
    hear({ state }, events, camera) {
      for (let i = 0; i < events.length; i++) answer(events[i], events, state, camera);
      const now = context.currentTime, was = near; near = threat(state); if (near > 0.5 && was <= 0.5) rise(LOUD.swell);
      level = state.phase === 'conversion' || state.phase === 'shot' || state.review && stageOf(state.review) === 'replay' ? MURMUR.calm * MURMUR.hush : MURMUR.calm + MURMUR.tense * near;
      if (Math.abs(level - told) > 0.015 && now - toldAt > 0.12) { told = level; toldAt = now; crowd.gain.setTargetAtTime(level, now, 0.6); }
    },
    setOn(value) { on = value; if (!on) clear(); settle(); }, stop() { stopped = true; settle(); }, resume() { stopped = false; settle(); }, clear,
    get playing() { return voices.length + (murmur ? 1 : 0); }, get silent() { return context.state !== 'running'; },
    dispose() { if (context instanceof AudioContext) void context.close(); },
  };
}
