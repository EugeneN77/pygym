import { PerspectiveCamera } from 'three';
import { createMixer } from '../audio/mixer';
import { renderSounds, SOUND_IDS, type SoundId } from '../audio/sounds';
import { hooks } from '../debug';
import { createMatch } from '../sim/match';
import type { SimEvent } from '../sim/types';

const RATE = 48000;
/** The strongest pitch in the beginning of a sound, and the share of its energy that is low. */
function spectrum(x: Float32Array, rate: number): { strongest: number; below400: number } {
  const n = 1 << Math.ceil(Math.log2(Math.min(x.length, 16384))), re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) { re[j] = x[i] ?? 0; let m = n >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1; } j ^= m; }
  for (let s = 2; s <= n; s <<= 1) { const w = -2 * Math.PI / s; for (let k = 0; k < n; k += s) for (let i = 0; i < s / 2; i++) { const c = Math.cos(w * i), d = Math.sin(w * i), a = k + i, b = a + s / 2, r = re[b] * c - im[b] * d, q = re[b] * d + im[b] * c; re[b] = re[a] - r; im[b] = im[a] - q; re[a] += r; im[a] += q; } }
  let best = 0, at = 0, all = 0, low = 0; for (let i = 1; i < n / 2; i++) { const e = re[i] ** 2 + im[i] ** 2, pitch = i * rate / n; all += e; if (pitch < 400) low += e; if (e > best) { best = e; at = pitch; } }
  return { strongest: at, below400: low / all };
}
const loudness = (x: Float32Array, from: number, to: number): number => { let sum = 0; const a = Math.max(0, Math.round(from)), b = Math.min(x.length, Math.round(to)); for (let i = a; i < b; i++) sum += x[i] * x[i]; return Math.sqrt(sum / Math.max(1, b - a)); };

/** `?scene=sound`: every sound by itself, and what the mixer makes of a few seconds of a match, without a loudspeaker. */
export async function soundScene(): Promise<void> {
  const began = performance.now(), sounds = await renderSounds(RATE);
  const facts = Object.fromEntries(SOUND_IDS.map((id: SoundId) => {
    const b = sounds[id], x = b.getChannelData(0), { sampleRate: rate } = b, n = x.length; let peak = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
    let step = 0; for (let i = 1; i < n; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1])); let last = n - 1; while (last > 0 && Math.abs(x[last]) < 0.01) last--;
    return [id, { seconds: b.duration, lasts: last / rate, peak, ...spectrum(x, rate), seam: Math.abs(x[0] - x[n - 1]) / step, joins: loudness(x, 0, rate / 4) / loudness(x, n - rate / 4, n) }];
  }));
  interface Moment { at: number; events: SimEvent[]; state?: object }
  Object.assign(hooks, {
    facts, took: performance.now() - began,
    /** Loudness every 5 ms, the peak, and most sounds at once. */
    async rehearse(seconds: number, moments: Moment[], murmur: boolean) {
      const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), mixer = createMixer(sounds, { context, murmur }), camera = new PerspectiveCamera(40, 2, 0.1, 200); camera.position.set(0, 7, 18); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      const match = createMatch({ seed: 1, minutes: 2, difficulty: 'medium', nation: 'RSA', userKicks: true, autoplay: false }), told = new Set<Moment>(); let most = 0; const starts: number[] = [];
      for (let t = 0; t < seconds - 0.05; t += 1 / 60) void context.suspend(t).then(() => {
        const now = context.currentTime, due = moments.filter(m => !told.has(m) && now >= m.at - 1e-3); for (const m of due) { told.add(m); starts.push(now); const { ball, ...rest } = (m.state ?? {}) as { ball?: object }; Object.assign(match.state, rest); Object.assign(match.state.ball, ball); }
        mixer.hear(match, due.flatMap(m => m.events), camera); most = Math.max(most, mixer.playing); void context.resume();
      });
      const out = await context.startRendering(), l = out.getChannelData(0), r = out.getChannelData(1), mix = l.map((v, i) => (v + r[i]) / 2), every = RATE / 200; let peak = 0; for (const c of [l, r]) for (const v of c) peak = Math.max(peak, Math.abs(v));
      return { levels: Array.from({ length: Math.floor(mix.length / every) }, (_, i) => loudness(mix, i * every, (i + 1) * every)), left: loudness(l, 0, l.length), right: loudness(r, 0, r.length), peak, most, starts };
    },
  });
}
