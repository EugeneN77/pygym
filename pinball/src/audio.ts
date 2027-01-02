// All sounds are made in the browser; there are no audio files.
import type { Sound } from './rules';
let ac: AudioContext | null = null, out: GainNode, noise: AudioBuffer, rollGain: GainNode;
export let muted = false;
export function unlock() {
  if (ac) { void ac.resume(); return; }
  ac = new AudioContext(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.5;
  const comp = ac.createDynamicsCompressor(); out.connect(comp).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
  rollGain = ac.createGain(); rollGain.gain.value = 0; src.connect(lp).connect(rollGain).connect(out); src.start();
}
export function setMuted(m: boolean) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : 0.5, ac.currentTime, 0.02); }
export function rolling(speed: number) { if (ac) rollGain.gain.setTargetAtTime(Math.min(0.5, speed / 130), ac.currentTime, 0.05); }
function tone(f0: number, f1: number, len: number, vol = 0.3, type: OscillatorType = 'triangle', at = 0) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function hit(freq: number, len: number, vol = 0.3, at = 0) {
  if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5, len);
}
const tune = (notes: number[], gap: number, type: OscillatorType = 'square', vol = 0.12) => notes.forEach((n, i) => tone(440 * 2 ** (n / 12), 440 * 2 ** (n / 12), gap * 1.8, vol, type, i * gap));
export const wallHit = (v: number) => hit(900, 0.04, Math.min(0.25, v / 260));
export const flipSound = () => { hit(300, 0.06, 0.5); tone(140, 60, 0.07, 0.3, 'square'); };
const S: Record<Sound, () => void> = {
  bumper: () => { tone(520 + Math.random() * 180, 110, 0.16, 0.4); hit(1800, 0.05, 0.3); },
  sling: () => { tone(260, 90, 0.1, 0.35, 'square'); hit(1200, 0.05, 0.3); },
  target: () => { tone(880, 660, 0.1, 0.25, 'square'); hit(2500, 0.04, 0.3); },
  roll: () => tone(990, 1320, 0.12, 0.2),
  hole: () => tone(900, 70, 0.6, 0.3, 'sawtooth'),
  eject: () => { tone(90, 700, 0.18, 0.3, 'sawtooth'); hit(400, 0.1, 0.4); },
  launch: () => { hit(500, 0.25, 0.5); tone(80, 420, 0.4, 0.25, 'sawtooth'); },
  drain: () => tune([0, -3, -7, -12], 0.14, 'triangle', 0.3),
  accept: () => tune([0, 4, 7], 0.08), bank: () => tune([7, 12, 16], 0.06), ramp: () => tone(300, 1400, 0.35, 0.2),
  win: () => tune([0, 4, 7, 12, 7, 12], 0.09), rank: () => tune([0, 0, 7, 7, 12, 16, 19, 24], 0.1),
  tilt: () => tone(160, 50, 1, 0.5, 'sawtooth'), save: () => tune([12, 7, 12], 0.07), over: () => tune([7, 4, 0, -5, -12], 0.2, 'triangle', 0.3),
  extra: () => tune([0, 7, 12, 19, 12, 19, 24], 0.08),
};
export const play = (s: Sound) => S[s]();
