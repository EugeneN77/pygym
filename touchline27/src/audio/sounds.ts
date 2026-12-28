/** Everything there is to hear in the stadium, worked out from nothing: no recordings, nothing to load. */
import { createRng } from '../core/rng';

export type SoundId = 'whistleShort' | 'whistleLong' | 'boot' | 'thud1' | 'thud2' | 'thud3' | 'catch' | 'bed' | 'swell' | 'roar' | 'groan';

/** Every sound comes out as loud as this, where 1 is as loud as it gets. The mixer turns them down from there. */
const PEAK = 0.8;
const TAU = Math.PI * 2;

/** The same noise every time. */
const dice = (seed: number): (() => number) => createRng(seed).next;
/** Lets through what lies round one pitch, `wide` octaves or so. */
class Band {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0; private readonly b: number; private readonly a1: number; private readonly a2: number;
  constructor(rate: number, pitch: number, q: number) { const w = TAU * Math.min(pitch, rate * 0.45) / rate, k = Math.sin(w) / (2 * q); this.b = k / (1 + k); this.a1 = -2 * Math.cos(w) / (1 + k); this.a2 = (1 - k) / (1 + k); }
  run(x: number): number { const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** Lets through what lies below a pitch. */
class Low { private y = 0; private z = 0; private readonly k: number; constructor(rate: number, pitch: number) { this.k = 1 - Math.exp(-TAU * pitch / rate); } run(x: number): number { this.y += this.k * (x - this.y); this.z += this.k * (this.y - this.z); return this.z; } }

function finish(channels: Float32Array[], rate: number, loops = false): Float32Array[] {
  let peak = 0; for (const c of channels) for (const v of c) peak = Math.max(peak, Math.abs(v));
  const n = channels[0].length, fade = loops ? 0 : Math.min(n, Math.round(rate * 0.012));
  for (const c of channels) for (let i = 0; i < n; i++) c[i] *= PEAK / peak * (i >= n - fade ? (n - 1 - i) / fade : 1);
  return channels;
}

/** A pea whistle: two tones side by side that beat, while the pea chops them up. */
function whistle(rate: number, seconds: number): Float32Array[] {
  const n = Math.round(rate * seconds), out = new Float32Array(n), rnd = dice(3), air = new Band(rate, 3400, 1.2); let a = 0, b = 0, pea = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, left = seconds - t, blow = Math.min(1, t / 0.018) * Math.min(1, left / 0.05), bend = 1 - 0.05 * Math.exp(-t / 0.03) - 0.03 * Math.max(0, 1 - left / 0.06);
    pea += TAU * (36 + 3 * Math.sin(t * 9)) / rate; const chop = 0.5 + 0.5 * Math.sin(pea);
    a += TAU * 2960 * bend * (1 + 0.012 * chop) / rate; b += TAU * 3310 * bend * (1 + 0.009 * chop) / rate;
    out[i] = blow * ((0.62 + 0.38 * chop) * (Math.sin(a) + 0.55 * Math.sin(b) + 0.12 * Math.sin(2 * a)) + 0.5 * air.run(rnd() * 2 - 1));
  }
  return finish([out], rate);
}

interface Blow { seconds: number; /** Pitch of the body of the sound, from and to, and how fast it drops and dies, seconds. */ from: number; to: number; drops: number; dies: number; /** Dull and bright noise on top: how much, below or round which pitch, and how long. */ dull: [number, number, number]; slap: [number, number, number]; seed: number }
function blow(rate: number, { seconds, from, to, drops, dies, dull, slap, seed }: Blow): Float32Array[] {
  const n = Math.round(rate * seconds), out = new Float32Array(n), rnd = dice(seed), low = new Low(rate, dull[1]), high = new Band(rate, slap[1], 0.9); let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, x = rnd() * 2 - 1; phase += TAU * (to + (from - to) * Math.exp(-t / drops)) / rate;
    out[i] = Math.min(1, t / 0.0015) * (Math.sin(phase) * Math.exp(-t / dies) + dull[0] * 3 * low.run(x) * Math.exp(-t / dull[2]) + slap[0] * high.run(x) * Math.exp(-t / slap[2]));
  }
  return finish([out], rate);
}
/** The small loudspeakers of a phone hardly do anything below 300 Hz, so each of them has a knock above that too. */
const BLOWS: Partial<Record<SoundId, Blow>> = {
  boot: { seconds: 0.3, from: 420, to: 105, drops: 0.022, dies: 0.06, dull: [0.9, 420, 0.03], slap: [2.6, 1300, 0.012], seed: 11 },
  thud1: { seconds: 0.28, from: 260, to: 82, drops: 0.03, dies: 0.05, dull: [2.1, 330, 0.05], slap: [1.5, 720, 0.03], seed: 21 },
  thud2: { seconds: 0.33, from: 240, to: 72, drops: 0.036, dies: 0.065, dull: [2.3, 300, 0.065], slap: [1.6, 640, 0.036], seed: 22 },
  thud3: { seconds: 0.38, from: 220, to: 62, drops: 0.045, dies: 0.085, dull: [2.5, 280, 0.08], slap: [1.8, 580, 0.045], seed: 23 },
  catch: { seconds: 0.16, from: 380, to: 210, drops: 0.02, dies: 0.022, dull: [0.8, 600, 0.02], slap: [2.4, 1150, 0.014], seed: 31 },
};

/** Vowels as the throat makes them: three pitches that ring, and how loud. */
const VOWELS = { ah: [[760, 1], [1230, 0.6], [2650, 0.28]], oh: [[470, 1], [840, 0.5], [2450, 0.1]], oo: [[360, 1], [760, 0.32], [2300, 0.06]], eh: [[560, 1], [1720, 0.5], [2550, 0.3]] } as const;
interface Shout { at: number; seconds: number; pitch: number; /** Share by which the pitch goes up, or down, until the end. */ bends: number; vowel: keyof typeof VOWELS; loud: number; /** −1 left, 1 right. */ side: number; rises: number; falls: number }

/** A crowd is many throats, and a rush of air that nobody can tell apart. `loops` lets the end run on into the beginning. */
class Crowd {
  readonly channels: [Float32Array, Float32Array]; private readonly n: number;
  constructor(private readonly rate: number, seconds: number, private readonly loops: boolean, readonly rnd: () => number) { this.n = Math.round(rate * seconds); this.channels = [new Float32Array(this.n), new Float32Array(this.n)]; }

  shout({ at, seconds, pitch, bends, vowel, loud, side, rises, falls }: Shout): void {
    const { rate, n, rnd, loops, channels: [left, right] } = this, wide = 0.94 + rnd() * 0.16, bands = VOWELS[vowel].map(([f, g]) => ({ band: new Band(rate, f * wide, 7), g })), m = Math.round(seconds * rate), from = Math.round(at * rate);
    const l = Math.sqrt((1 - side) / 2) * loud, r = Math.sqrt((1 + side) / 2) * loud, shakes = 4.5 + rnd() * 2, off = rnd() * TAU; let phase = rnd(), rough = 0;
    for (let i = 0; i < m; i++) {
      let k = from + i; if (k >= n) { if (!loops) return; k -= n; }
      const t = i / rate; if ((i & 63) === 0) rough = rnd() * 0.03;
      phase += pitch * (1 + bends * t / seconds + 0.012 * Math.sin(t * shakes * TAU + off) + rough) / rate; if (phase >= 1) phase -= 1;
      const x = (2 * phase - 1) * 0.8 + (rnd() * 2 - 1) * 0.35; let y = 0; for (let b = 0; b < 3; b++) y += bands[b].band.run(x) * bands[b].g;
      y *= Math.min(1, t / rises) * Math.min(1, (seconds - t) / falls); left[k] += y * l; right[k] += y * r;
    }
  }
  /** The rush: noise round one pitch, as loud as `at(t)` says. Going round twice lets a loop meet its own beginning. */
  rush(pitch: number, q: number, at: (t: number) => number): void {
    const { rate, n, rnd } = this;
    for (const out of this.channels) { const noise = new Float32Array(n), band = new Band(rate, pitch, q); for (let i = 0; i < n; i++) noise[i] = rnd() * 2 - 1; for (let i = 0; i < n; i++) band.run(noise[i]); for (let i = 0; i < n; i++) out[i] += band.run(noise[i]) * at(i / rate); }
  }
  clap(at: number, loud: number): void {
    const { rate, n, rnd, channels: [left, right] } = this, band = new Band(rate, 1100 + rnd() * 1100, 1.6), from = Math.round(at * rate), m = Math.round(rate * 0.03), side = rnd();
    for (let i = 0; i < m && from + i < n; i++) { const y = band.run(rnd() * 2 - 1) * Math.exp(-i / rate / 0.006) * loud; left[from + i] += y * (1 - side); right[from + i] += y * side; }
  }
}

type Work = Generator<void, Float32Array[], void>;
function* bed(rate: number): Work {
  const long = 11, c = new Crowd(rate, long, true, dice(41)), { rnd } = c, vowels = ['ah', 'oh', 'eh', 'oo'] as const;
  // The waves in it go round a whole number of times.
  const wave = (a: number, b: number) => (t: number): number => 1 + 0.16 * Math.sin(TAU * a * t / long) + 0.11 * Math.sin(TAU * b * t / long + 1);
  const slow = wave(2, 5), other = wave(3, 7);
  c.rush(420, 0.8, t => 0.3 * slow(t)); yield; c.rush(900, 0.9, t => 0.17 * other(t)); yield; c.rush(2300, 0.8, t => 0.045 * slow(t)); yield;
  for (let i = 0; i < 330; i++) { const seconds = 0.18 + rnd() * 0.45, high = rnd() < 0.35; c.shout({ at: rnd() * long, seconds, pitch: high ? 190 + rnd() * 90 : 95 + rnd() * 60, bends: rnd() * 0.3 - 0.2, vowel: vowels[Math.floor(rnd() * 4)], loud: 0.1 + 0.32 * rnd() ** 3, side: rnd() * 1.8 - 0.9, rises: 0.05, falls: 0.1 }); if (i % 4 === 0) yield; }
  return finish(c.channels, rate, true);
}
function* swell(rate: number): Work {
  const long = 3.4, c = new Crowd(rate, long, false, dice(42)), { rnd } = c, up = (t: number): number => Math.sin(Math.min(1, t / 1.5) * Math.PI / 2) ** 2 * Math.min(1, (long - t) / 1.6) ** 1.3;
  c.rush(480, 0.8, t => 0.5 * up(t)); yield; c.rush(1100, 0.9, t => 0.3 * up(t)); yield;
  for (let i = 0; i < 60; i++) { const at = rnd() * 0.9, seconds = 1.1 + rnd() * 1.2; c.shout({ at, seconds, pitch: rnd() < 0.4 ? 230 + rnd() * 100 : 125 + rnd() * 70, bends: 0.1 + rnd() * 0.2, vowel: rnd() < 0.6 ? 'oh' : 'ah', loud: 0.12 + rnd() * 0.2, side: rnd() * 1.8 - 0.9, rises: 0.5, falls: 0.7 }); if (i % 2 === 0) yield; }
  return finish(c.channels, rate);
}
function* roar(rate: number): Work {
  const long = 6.4, c = new Crowd(rate, long, false, dice(43)), { rnd } = c, up = (t: number): number => Math.min(1, t / 0.28) * (t < 1.8 ? 1 : Math.exp(-(t - 1.8) / 1.35)) * Math.min(1, (long - t) / 0.8);
  c.rush(620, 0.7, t => 0.7 * up(t)); yield; c.rush(1350, 0.8, t => 0.6 * up(t)); yield; c.rush(2800, 0.8, t => 0.26 * up(t)); yield;
  for (let i = 0; i < 150; i++) { const at = i < 60 ? rnd() * 0.35 : rnd() ** 1.6 * 4.4, seconds = 0.5 + rnd() * 1.1; c.shout({ at, seconds, pitch: rnd() < 0.45 ? 330 + rnd() * 170 : 190 + rnd() * 110, bends: 0.08 - rnd() * 0.25, vowel: rnd() < 0.7 ? 'ah' : 'eh', loud: (0.14 + rnd() * 0.24) * up(at + 0.3), side: rnd() * 1.8 - 0.9, rises: 0.06, falls: 0.3 }); if (i % 3 === 0) yield; }
  for (let i = 0; i < 700; i++) { const at = 0.7 + rnd() * 5; c.clap(at, 0.5 * up(at) * (0.4 + rnd())); } yield;
  return finish(c.channels, rate);
}
function* groan(rate: number): Work {
  const long = 2.7, c = new Crowd(rate, long, false, dice(44)), { rnd } = c, up = (t: number): number => Math.min(1, t / 0.22) * (t < 0.7 ? 1 : Math.exp(-(t - 0.7) / 0.6)) * Math.min(1, (long - t) / 0.5);
  c.rush(380, 0.9, t => 0.5 * up(t)); yield; c.rush(800, 1, t => 0.2 * up(t)); yield;
  for (let i = 0; i < 75; i++) { const at = rnd() * 0.35, seconds = 0.8 + rnd() * 1; c.shout({ at, seconds, pitch: rnd() < 0.35 ? 230 + rnd() * 80 : 115 + rnd() * 75, bends: -0.15 - rnd() * 0.2, vowel: rnd() < 0.75 ? 'oh' : 'oo', loud: 0.14 + rnd() * 0.22, side: rnd() * 1.8 - 0.9, rises: 0.12, falls: 0.6 }); if (i % 2 === 0) yield; }
  return finish(c.channels, rate);
}
const CROWDS: Partial<Record<SoundId, (rate: number) => Work>> = { bed, swell, roar, groan };
export const SOUND_IDS: readonly SoundId[] = ['whistleShort', 'whistleLong', 'boot', 'thud1', 'thud2', 'thud3', 'catch', 'bed', 'swell', 'roar', 'groan'];

/** Longest that the sums may keep a picture waiting, milliseconds. */
const SLICE = 5;
/** Makes every sound, a little at a time, so that the start screen keeps moving. There is nothing high in a far crowd, so half the detail will do for that. */
export async function renderSounds(rate: number): Promise<Record<SoundId, AudioBuffer>> {
  const all = {} as Record<SoundId, AudioBuffer>; let since = performance.now();
  const breathe = async (): Promise<void> => { if (performance.now() - since < SLICE) return; await new Promise(r => setTimeout(r, 8)); since = performance.now(); };
  for (const id of SOUND_IDS) {
    const crowd = CROWDS[id], at = crowd ? rate / 2 : rate; let channels: Float32Array[];
    if (crowd) { const work = crowd(at); let next = work.next(); while (!next.done) { await breathe(); next = work.next(); } channels = next.value; }
    else channels = BLOWS[id] ? blow(at, BLOWS[id]) : whistle(at, id === 'whistleLong' ? 1.15 : 0.32);
    const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: at }); channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i)); all[id] = buffer; await breathe();
  }
  return all;
}
