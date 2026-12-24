// Five actions from keyboard or touch. Everything else in the game is automatic.
const KEYS = { ArrowUp: 'run', KeyW: 'run', Space: 'run', ArrowLeft: 'left', ArrowRight: 'right', KeyA: 'passL', KeyD: 'passR', KeyQ: 'passL', KeyE: 'passR' };

export class Input {
  constructor({ pad, passL, passR, stage, onPause, onAny }) {
    this.keys = {}; this.touch = {}; this.taps = {}; this.enabled = false; this.usedTouch = false;
    addEventListener('keydown', e => {
      if (e.code === 'Escape' || e.code === 'KeyP') { onPause(); return; } const k = KEYS[e.code]; if (!k || !this.enabled) return; e.preventDefault(); if (!e.repeat) { this.keys[e.code] = k; this.taps[k] = true; onAny(k); }
    });
    addEventListener('keyup', e => { delete this.keys[e.code]; });
    addEventListener('blur', () => { this.keys = {}; this.touch = {}; this.paint(); });
    this.pad = pad; this.btn = { passL, passR };
    // left thumb slides across Run left · Run · Run right without lifting
    const move = e => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, h = {}; if (x < .40) h.left = true; else if (x > .60) h.right = true; if (x > .22 && x < .78) h.run = true; this.touch.pad = h; this.paint(); };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); this.usedTouch = true; try { pad.setPointerCapture(e.pointerId); } catch {} this.padId = e.pointerId; move(e); for (const k in this.touch.pad) this.taps[k] = true; onAny('run'); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === this.padId) move(e); });
    const up = e => { if (e.pointerId === this.padId) { this.padId = null; delete this.touch.pad; this.paint(); } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, up);
    for (const k of ['passL', 'passR']) { const b = this.btn[k]; b.addEventListener('pointerdown', e => { e.preventDefault(); this.usedTouch = true; this.taps[k] = true; this.touch[k] = { [k]: true }; this.paint(); onAny(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { delete this.touch[k]; this.paint(); }); }
    stage.addEventListener('contextmenu', e => e.preventDefault());
  }
  paint() { const p = this.touch.pad || {}; this.pad.dataset.on = [p.left && 'left', p.run && 'run', p.right && 'right'].filter(Boolean).join(' '); for (const k of ['passL', 'passR']) this.btn[k].classList.toggle('on', !!this.touch[k]); }
  tap(k) { this.taps[k] = true; }
  /** state for one simulation step; quick taps are never lost between frames */
  read() { const s = { run: false, left: false, right: false, passL: false, passR: false }; for (const k of Object.values(this.keys)) s[k] = true; for (const t of Object.values(this.touch)) for (const k in t) s[k] = true; for (const k in this.taps) s[k] = true; this.taps = {}; return s; }
  clear() { this.keys = {}; this.touch = {}; this.taps = {}; this.paint(); }
}
