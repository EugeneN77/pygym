/* ============================================================================
   12. DOT-MATRIX DISPLAY, 128 x 32. Text and sprites go into a brightness
   buffer, then a mask turns pixels into round plasma dots.
   ========================================================================== */
import { CONFIG, clamp, smooth } from './core.js';
import { $ } from './gfx.js';

// 5x7 column font, ASCII 32 to 90, ten hex digits a glyph.
const FONT = '000000000000005F00000007000700147F147F14242A7F2A12231308646236495620500008070300001C2241000041221C002A1C7F1C2A08083E08080080703000080808080800006060002010080402' + '3E5149453E00427F400072494949462141494D331814127F1027454545393C4A49493141211109073649494936464949291E0000140000004034000000081422411414141414004122140802015909063E415D594E' + '7C1211127C7F494949363E414141227F4141413E7F494949417F090909013E414151737F0808087F00417F41002040413F017F081422417F404040407F021C027F7F0408107F3E4141413E7F090909063E4151215E7F09192946264949493203017F01033F4040403F1F2040201F3F4038403F631408146303047804036159494D43';
export class Dmd {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.b = new Float32Array(4096); this.s = document.createElement('canvas'); this.s.width = 128; this.s.height = 32; this.sg = this.s.getContext('2d'); this.im = this.sg.createImageData(128, 32); this.q = []; this.now = null; this.shown = 0; this.tint = [1, 0.62, 0.3];
    const m = this.mask = document.createElement('canvas'); m.width = canvas.width; m.height = canvas.height; const g = m.getContext('2d'), d = canvas.width / 128; g.fillStyle = '#1a0805'; g.fillRect(0, 0, m.width, m.height); g.globalCompositeOperation = 'destination-out'; for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) { g.beginPath(); g.arc((x + 0.5) * d, (y + 0.5) * d, d * 0.42, 0, 7); g.fill(); } }
  px(x, y, v = 1) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < 128 && y < 32) this.b[y * 128 + x] = v; }
  width(s, k = 1) { return s.length * 6 * k - k; }
  text(s, x, y, k = 1, v = 1, al = 0) { s = String(s).toUpperCase(); x -= Math.round(this.width(s, k) * al); for (const ch of s) { const o = (ch.charCodeAt(0) - 32) * 10; if (o >= 0 && o < FONT.length) for (let c = 0; c < 5; c++) { const bits = parseInt(FONT.substr(o + c * 2, 2), 16); for (let r = 0; r < 7; r++) if (bits >> r & 1) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) this.px(x + c * k + i, y + r * k + j, v); } x += 6 * k; } }
  sprite(g, x, y, v = 1, k = 1) { g.forEach((r, j) => r.forEach((q, i) => { if (q) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) this.px(x + i * k + a, y + j * k + b, q === 2 ? 0.25 : v); })); }
  /** Queue a message. A higher priority replaces what is showing. */
  show(big, small = '', t = 1.8, o = {}) { const m = { big, small, t, full: t, pri: 0, ...o }; if (!this.now || m.pri >= this.now.pri) { this.now = m; if (m.pri > 0) this.q.length = 0; } else if (this.q.length < 2) this.q.push(m); }
  draw(game, sprites, dt, t) {
    this.b.fill(0); this.shown += (game.score - this.shown) * Math.min(1, dt * 11); if (Math.abs(game.score - this.shown) < 6) this.shown = game.score;
    if (this.now && (this.now.t -= dt) <= 0) this.now = this.q.shift() || null;
    const n = this.now; if (n) this.message(n, sprites, t); else if (game.mode === 'attract') this.attract(sprites, t); else this.score(game, t);
    const d = this.im.data, [tr, tg, tb] = this.tint; for (let i = 0; i < 4096; i++) { const v = this.b[i], j = i * 4; const w = Math.min(1, v * 1.25); d[j] = 34 + 221 * w * tr; d[j + 1] = 14 + 241 * w * (0.55 + 0.45 * v) * tg; d[j + 2] = 10 + 245 * v * v * tb; d[j + 3] = 255; } this.sg.putImageData(this.im, 0, 0); this.g.imageSmoothingEnabled = false; this.g.drawImage(this.s, 0, 0, this.c.width, this.c.height); this.g.drawImage(this.mask, 0, 0);
  }
  score(g, t) { const s = Math.round(this.shown).toLocaleString('en-US'), k = this.width(s, 2) <= 126 ? 2 : 1; this.text(s, 64, k === 2 ? 4 : 8, k, 1, 0.5); const b = g.boss; this.text(b ? (b.shielded ? 'SHIELDED' : 'MOTHERSHIP') : 'BALL ' + g.ball, 1, 24, 1, 0.55); this.text(g.save > 0 && g.phase === 'live' && g.save % 0.5 > 0.2 ? 'BALL SAVE' : g.combo > 1 ? 'COMBO X' + g.combo : 'WAVE ' + g.wave, 127, 24, 1, 0.55, 1); if (b) { const w = Math.round(40 * (b.shielded ? b.sh / CONFIG.boss.shield : b.hp / b.max)); for (let x = 0; x < w; x++) { this.px(1 + x, 1, 0.8); } } }
  message(n, spr, t) {
    const k = clamp((n.full - n.t) * 5, 0, 1), y = Math.round((1 - smooth(k)) * -20), fl = n.blink ? (n.t * 7 % 1 > 0.4 ? 1 : 0.3) : 1, big = String(n.big), size = this.width(big, 2) <= 126 ? 2 : 1; this.text(big, 64, (n.small ? (size === 2 ? 4 : 7) : 9) + y, size, fl, 0.5); if (n.small) this.text(n.small, 64, 23, 1, 0.6 * k, 0.5);
    if (n.frame) for (let x = 0; x < 128; x++) { const v = (x + (t * 40 | 0)) % 8 < 4 ? 0.8 : 0.1; this.px(x, 0, v); this.px(127 - x, 31, v); }
  }
  attract(spr, t) {
    const c = t % 15, f = (t * 3 | 0) % 2; if (c < 5) { this.text('TILT VECTOR', 64, 6, 1, 1, 0.5); if (spr) ['scout', 'gunner', 'tank', 'diver', 'scout', 'gunner'].forEach((n, i) => this.sprite(spr[n][f], 10 + i * 19 + Math.round(Math.sin(t * 1.4) * 5), 18, 0.7)); }
    else if (c < 9) { this.text('PRESS', 64, 3, 1, 0.55, 0.5); this.text('START', 64, 13, 2, t % 0.8 < 0.5 ? 1 : 0.35, 0.5); } else { const b = best(); this.text('BEST FLIGHT', 64, 4, 1, 0.55, 0.5); const s = (b[0]?.s || 0).toLocaleString('en-US'); this.text(s, 64, 14, this.width(s, 2) <= 126 ? 2 : 1, 1, 0.5); }
  }
}
export function best() { try { return JSON.parse(localStorage.getItem('tilt-vector-best') || '[]'); } catch { return []; } }
export function saveBest(s, w) { const b = best(); b.push({ s, w }); b.sort((a, c) => c.s - a.s); b.length = Math.min(5, b.length); try { localStorage.setItem('tilt-vector-best', JSON.stringify(b)); } catch { /* storage can be blocked */ } return b[0].s === s; }

/* ============================================================================
   13. SOUND. Everything is synthesised: no samples to load.
   ========================================================================== */
export class Sound {
  constructor() { this.on = true; this.ctx = null; this.mode = 0; this.last = {}; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC({ latencyHint: 'interactive' }), A = CONFIG.audio;
    this.master = c.createGain(); this.master.gain.value = this.on ? A.master : 0; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = A.fx; this.fx.connect(this.master); this.mus = c.createGain(); this.mus.gain.value = 0; this.mus.connect(this.master); this.echo = c.createDelay(1); this.echo.delayTime.value = 60 / A.bpm * 0.75; const fb = c.createGain(); fb.gain.value = 0.36; const lp = c.createBiquadFilter(); lp.frequency.value = 2200; this.echo.connect(lp).connect(fb).connect(this.echo); lp.connect(this.mus);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = n;
    const r = c.createBufferSource(); r.buffer = n; r.loop = true; this.rollF = c.createBiquadFilter(); this.rollF.type = 'bandpass'; this.rollF.frequency.value = 200; this.rollF.Q.value = 0.8; this.rollG = c.createGain(); this.rollG.gain.value = 0; r.connect(this.rollF).connect(this.rollG).connect(this.fx); r.start();
    this.step = 0; this.next = c.currentTime + 0.1; this.iv = setInterval(() => this.sched(), 50);
  }
  toggle() { this.on = !this.on; if (this.ctx) this.master.gain.setTargetAtTime(this.on ? CONFIG.audio.master : 0, this.ctx.currentTime, 0.03); return this.on; }
  suspend(v) { if (this.ctx) v ? this.ctx.suspend() : this.ctx.resume(); }
  tone(f0, f1, t, g, type = 'sine', at = 0, bus = this.fx) { const c = this.ctx; if (!c || c.state !== 'running') return; const s = at || c.currentTime, o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + t); e.gain.setValueAtTime(0.0001, s); e.gain.linearRampToValueAtTime(g, s + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(e).connect(bus); o.start(s); o.stop(s + t + 0.02); return e; }
  noise(f0, f1, t, g, q = 1, type = 'bandpass', at = 0, bus = this.fx) { const c = this.ctx; if (!c || c.state !== 'running') return; const s = at || c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); n.buffer = this.nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + t); e.gain.setValueAtTime(g, s); e.gain.exponentialRampToValueAtTime(0.0001, s + t); n.connect(f).connect(e).connect(bus); n.start(s, Math.random() * 0.8); n.stop(s + t + 0.02); }
  /** Rate limit by name, so a burst of hits does not become a buzz. */
  ok(k, gap) { const t = performance.now(); if (t - (this.last[k] || 0) < gap) return false; this.last[k] = t; return true; }
  run(notes, gap, type = 'square', g = 0.09, len = 0.16) { if (!this.ctx) return; const s = this.ctx.currentTime; notes.forEach((n, i) => this.tone(440 * 2 ** ((n - 69) / 12), 440 * 2 ** ((n - 69) / 12), len, g, type, s + i * gap + 0.001)); }
  play(k, d = {}) {
    if (!this.ctx) return; const v = clamp((d.v || 10) / 30, 0.15, 1);
    switch (k) {
      case 'flipUp': if (d.live) { this.noise(900, 180, 0.05, 0.34, 0.8); this.tone(150, 60, 0.07, 0.4, 'triangle'); } else this.noise(300, 120, 0.03, 0.08); break; case 'flipDown': this.noise(500, 160, 0.04, 0.1); break;
      case 'flipHit': if (this.ok(k, 40)) this.tone(210, 90, 0.05, 0.25 * v, 'triangle'); break; case 'wall': if (this.ok(k, 45)) { this.tone(1700, 900, 0.035, 0.08 * v, 'triangle'); this.noise(2600, 900, 0.03, 0.1 * v); } break; case 'clack': this.tone(3200, 2400, 0.03, 0.16, 'triangle'); break;
      case 'bumper': if (this.ok(k, 30)) { this.tone(290 + d.i * 60, 70, 0.14, 0.5, 'square'); this.noise(1600, 200, 0.07, 0.3); this.tone(880 + d.i * 220, 860, 0.25, 0.07); } break; case 'sling': if (this.ok(k, 40)) { this.noise(1800, 300, 0.06, 0.4); this.tone(220, 80, 0.08, 0.3, 'square'); } break;
      case 'drop': this.noise(700, 120, 0.09, 0.42); this.tone(520 + d.i * 130, 500, 0.3, 0.13, 'triangle'); break; case 'arm': this.tone(740 + d.i * 120, 730, 0.22, 0.14, 'triangle'); this.noise(1500, 500, 0.04, 0.2); break;
      case 'lane': this.run([81, 86], 0.05, 'triangle', 0.11); break; case 'spinner': for (let i = 0; i < Math.min(8, d.n); i++) this.noise(2400 - i * 90, 1500, 0.02, 0.2, 3, 'bandpass', this.ctx.currentTime + i * 0.045 + 0.001); break;
      case 'laser': this.tone(1500, 240, 0.11, 0.13, 'sawtooth'); this.tone(2100, 420, 0.07, 0.06, 'square'); break; case 'dry': this.tone(120, 90, 0.06, 0.12, 'square'); break; case 'spark': if (this.ok(k, 50)) this.noise(3400, 1200, 0.05, 0.13); break;
      case 'kill': this.noise(1300, 90, 0.28, 0.38, 0.6, 'lowpass'); this.tone(420 * (1 + d.combo * 0.12), 60, 0.2, 0.18, 'square'); break; case 'hurt': if (this.ok(k, 60)) this.tone(300, 180, 0.08, 0.18, 'square'); break; case 'foeFire': this.tone(620, 150, 0.2, 0.09, 'sawtooth'); break; case 'dive': this.tone(1100, 260, 0.75, 0.07, 'square'); break;
      case 'shieldHit': this.tone(130, 45, 0.3, 0.42, 'sawtooth'); this.noise(700, 90, 0.2, 0.3, 0.5, 'lowpass'); break; case 'stun': for (let i = 0; i < 4; i++) this.tone(480, 180, 0.28, 0.17, 'sawtooth', this.ctx.currentTime + i * 0.32 + 0.001); break; case 'reboot': this.run([50, 57, 62, 69], 0.06, 'triangle', 0.18); break; case 'shielded': if (this.ok(k, 90)) { this.tone(940, 1400, 0.12, 0.1); this.tone(1410, 2000, 0.1, 0.06); } break;
      case 'railIn': this.noise(300, 2600, 0.5, 0.2, 1.4); break; case 'ramp': this.run([62, 69, 74, 81], 0.05, 'square', 0.08); break; case 'jackpot': this.run([74, 78, 81, 86, 90, 93], 0.06, 'square', 0.11, 0.24); break; case 'orbit': this.noise(2400, 500, 0.4, 0.14); break; case 'skill': case 'mult': this.run([69, 74, 78, 81], 0.06, 'square', 0.1); break;
      case 'well': this.tone(500, 40, 0.9, 0.32, 'sine'); this.noise(900, 60, 0.9, 0.18); break; case 'eject': this.tone(80, 700, 0.25, 0.3, 'triangle'); this.noise(300, 2200, 0.2, 0.2); break; case 'lit': this.run([62, 66, 69, 74, 78], 0.07, 'triangle', 0.14, 0.3); break; case 'multiball': this.run([62, 69, 74, 69, 74, 78, 81, 86], 0.07, 'sawtooth', 0.08, 0.2); break;
      case 'launch': this.noise(300, 1800, 0.28, 0.35); this.tone(90, 180, 0.16, 0.45, 'triangle'); break; case 'kickFire': this.noise(400, 2200, 0.25, 0.4); this.tone(80, 260, 0.18, 0.5, 'square'); break; case 'drain': if (d.last) this.run([62, 58, 55, 50], 0.13, 'sawtooth', 0.1, 0.24); break; case 'saved': this.run([57, 64, 69], 0.07, 'square', 0.09); break;
      case 'nova': case 'bossDown': this.noise(3000, 40, 1.6, 0.6, 0.4, 'lowpass'); this.tone(170, 28, 1.4, 0.6, 'sawtooth'); this.tone(60, 1800, 0.35, 0.16, 'sawtooth'); break; case 'wave': this.run([50, 50, 57, 62], 0.1, 'square', 0.09); break; case 'boss': for (let i = 0; i < 3; i++) { this.tone(110, 98, 0.55, 0.3, 'sawtooth', this.ctx.currentTime + i * 0.7 + 0.001); this.tone(116, 104, 0.55, 0.22, 'square', this.ctx.currentTime + i * 0.7 + 0.001); } break;
      case 'waveClear': this.run([62, 66, 69, 74, 78, 81, 86], 0.07, 'square', 0.09, 0.22); break; case 'nudge': this.noise(180, 60, 0.12, 0.5, 0.6, 'lowpass'); break; case 'tilt': this.tone(200, 40, 1.1, 0.4, 'sawtooth'); break; case 'shieldDown': this.tone(1800, 60, 0.8, 0.2, 'sawtooth'); this.noise(4000, 200, 0.6, 0.3); break; case 'start': this.run([50, 57, 62, 66, 69, 74], 0.08, 'square', 0.1, 0.26); break; case 'over': this.run([62, 61, 57, 53, 50, 38], 0.2, 'triangle', 0.18, 0.5); break; case 'extra': this.run([74, 78, 81, 86, 81, 86], 0.09, 'triangle', 0.16, 0.2); break;
    }
  }
  roll(v) { if (!this.ctx) return; const t = this.ctx.currentTime; this.rollG.gain.setTargetAtTime(clamp(v / 40, 0, 1) * 0.1, t, 0.05); this.rollF.frequency.setTargetAtTime(140 + v * 16, t, 0.05); }
  /** Lookahead sequencer, sixteenths. mode 0 menu, 1 play, 2 multiball, 3 boss. */
  sched() {
    const c = this.ctx; if (c.state !== 'running') return; const s16 = 60 / (CONFIG.audio.bpm * (this.mode === 3 ? 1.1 : this.mode === 2 ? 1.15 : 1)) / 4; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05; this.mus.gain.setTargetAtTime(CONFIG.audio.music * (this.mode ? 1 : 0.5), c.currentTime, 0.4);
    while (this.next < c.currentTime + 0.16) {
      const i = this.step % 16, bar = (this.step / 16 | 0), m = this.mode, root = (m === 3 ? [38, 39, 38, 36] : [38, 38, 34, 36, 38, 38, 41, 40])[bar % (m === 3 ? 4 : 8)], minor = [0, 3, 7, 12, 15, 12, 7, 3], hz = n => 440 * 2 ** ((n - 69) / 12), T = this.next;
      if ([0, 3, 6, 8, 11, 14].includes(i) || m === 2 && i % 2 === 0) this.bass(hz(root + (i === 6 || i === 14 ? 12 : 0)), T, s16 * 1.7);
      if (m) { if (i % 4 === 0) { this.tone(130, 42, 0.15, 0.62, 'sine', T, this.mus); } if (i % 8 === 4) this.noise(1900, 900, 0.13, 0.26, 0.7, 'bandpass', T, this.mus); if (i % 2 === 0) this.noise(8200, 7000, i % 4 === 2 ? 0.07 : 0.025, 0.1, 1, 'highpass', T, this.mus); }
      if (m !== 3 ? (i % 2 === 0 || m === 2) : i % 3 === 0) { const n = root + 24 + minor[(this.step * (m === 3 ? 5 : 3)) % 8], e = this.tone(hz(n), hz(n), 0.17, m === 0 ? 0.1 : 0.075, m === 3 ? 'sawtooth' : 'square', T, this.mus); if (e) e.connect(this.echo); }
      if (i === 0) for (const k of [0, 7, 15]) this.pad(hz(root + 12 + k), T, s16 * 16); this.step++; this.next += s16;
    }
  }
  bass(f, t, l) { const c = this.ctx, o = c.createOscillator(), q = c.createBiquadFilter(), e = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; q.type = 'lowpass'; q.Q.value = 7; q.frequency.setValueAtTime(900, t); q.frequency.exponentialRampToValueAtTime(150, t + l); e.gain.setValueAtTime(0.36, t); e.gain.exponentialRampToValueAtTime(0.001, t + l); o.connect(q).connect(e).connect(this.mus); o.start(t); o.stop(t + l); }
  pad(f, t, l) { const c = this.ctx, q = c.createBiquadFilter(), e = c.createGain(); q.type = 'lowpass'; q.frequency.value = 700; e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.05, t + l * 0.3); e.gain.linearRampToValueAtTime(0.0001, t + l * 1.05); q.connect(e).connect(this.mus); for (const d of [-5, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(q); o.start(t); o.stop(t + l * 1.1); } }
}
