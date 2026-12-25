// All sound is synthesised: crowd bed, roars, whistle, hits, kicks and passes.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume?.().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; let c; try { c = this.ctx = new C(); } catch { return; }
    this.master = c.createGain(); this.master.gain.value = this.on ? .8 : 0; const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    const n = c.sampleRate * 4, b = this.noise = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { l = l * .97 + (Math.random() * 2 - 1) * .13; d[i] = l; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } }
    const bed = (f, q, g, rate) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = 4 - 4000 / c.sampleRate; s.playbackRate.value = rate; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const v = c.createGain(); v.gain.value = g; s.connect(bp).connect(v).connect(this.master); s.start(0, Math.random() * 3); return { v, bp }; };
    this.bus = c.createGain(); this.bus.gain.value = 1.15; this.bus.connect(comp); this.bus.gain.value = this.on ? 1.15 : 0;
    this.beds = [bed(420, .6, .22, 1), bed(900, .9, .09, .83), bed(1700, 1.1, .0, 1.1)];
  }
  setOn(v) { this.on = v; if (this.ctx) { this.master.gain.setTargetAtTime(v ? .8 : 0, this.ctx.currentTime, .05); this.bus.gain.setTargetAtTime(v ? 1.15 : 0, this.ctx.currentTime, .05); } }
  voiceBus() { return this.bus; }
  suspend(p) { if (this.ctx) (p ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  /** 0 = murmur, 1 = roar; talk = somebody is commentating, so a little softer */
  crowd(x, talk = false) { if (!this.ctx) return; if (talk) x *= .62; const t = this.ctx.currentTime, w = (talk ? .7 : 1) * (.85 + .15 * Math.sin(t * .7) * Math.sin(t * .23)), B = this.beds; B[0].v.gain.setTargetAtTime((.16 + x * .5) * w, t, .35); B[1].v.gain.setTargetAtTime((.05 + x * .75) * w, t, .3); B[2].v.gain.setTargetAtTime(x * x * .55, t, .25); B[1].bp.frequency.setTargetAtTime(800 + x * 380, t, .5); }
  burst({ f = 200, q = 1, g = .5, a = .004, d = .2, type = 'bandpass', to }) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = type; bp.frequency.setValueAtTime(f, t); if (to) bp.frequency.exponentialRampToValueAtTime(to, t + d); bp.Q.value = q; const v = c.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.001, t + a + d); s.connect(bp).connect(v).connect(this.master); s.start(t, Math.random() * 3, a + d + .05); }
  tone(f0, f1, d, g, type = 'sine') { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v).connect(this.master); o.start(t); o.stop(t + d + .02); }
  whistle(kind) { if (!this.ctx) return; const c = this.ctx, blow = (at, d) => { const t = c.currentTime + at, v = c.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.16, t + .02); v.gain.setValueAtTime(.16, t + d - .05); v.gain.linearRampToValueAtTime(0, t + d); v.connect(this.master); for (const f of [2280, 2420]) { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(); o.type = 'triangle'; o.frequency.value = f; l.frequency.value = 38; lg.gain.value = 90; l.connect(lg).connect(o.frequency); o.connect(v); o.start(t); l.start(t); o.stop(t + d); l.stop(t + d); } }; if (kind === 'long') { blow(0, .35); blow(.5, .35); blow(1, 1.1); } else blow(0, kind === 'short' ? .28 : .6); }
  play(e, near = 1) { switch (e.type) {
    case 'shove': this.burst({ f: 160, q: .8, g: .5, d: .09, type: 'lowpass' }); break; case 'snatch': this.burst({ f: 700, q: .9, g: .3, d: .1 }); break;
    case 'tackle': this.burst({ f: 130, q: .7, g: 1.5 * near, d: .22, type: 'lowpass' }); this.tone(95, 42, .16, .5 * near); break;
    case 'missed': this.burst({ f: 500, q: .8, g: .35 * near, d: .12 }); break; case 'thud': this.burst({ f: 110, q: .7, g: (e.soft ? .35 : 1) * near, d: .14, type: 'lowpass' }); break;
    case 'pass': this.burst({ f: 900, q: 1.4, g: .22 * near, a: .03, d: .13, to: 1900 }); break; case 'catch': this.burst({ f: 300, q: .9, g: .5 * near, d: .07 }); break;
    case 'kick': this.tone(150, 60, .12, .7); this.burst({ f: 420, q: .8, g: .8, d: .09 }); break; case 'whistle': this.whistle(e.long ? 'long' : e.short ? 'short' : ''); break; case 'ui': this.burst({ f: 1300, q: 3, g: .18, d: .04 }); break; } }
}
