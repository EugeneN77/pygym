// Run anywhere, pass left, pass right and one action button (kick, intercept, counter, push, jump, throw), from keyboard or touch.
const DEAD = .16, FULL = .72; // joystick: ignored below, flat out above (parts of its radius)
const KEYS = { ArrowUp: 'run', KeyW: 'run', Space: 'run', ArrowLeft: 'left', ArrowRight: 'right', KeyA: 'passL', KeyD: 'passR', KeyQ: 'passL', KeyE: 'passR', KeyS: 'act', ArrowDown: 'act' };
const ACTIONS = { // the third button: what it says and shows
  kick: ['Kick', 'M4 19c5-1 9-5 11-11m-6-1.500 6.500-1.500 1.500 6.500'], intercept: ['Intercept', 'M5 12.500V8.500a1.500 1.500 0 0 1 3 0V11 6a1.500 1.500 0 0 1 3 0v4.500V5a1.500 1.500 0 0 1 3 0v5.500V7a1.500 1.500 0 0 1 3 0v8c0 3-2 5.500-5.500 5.500S7 19 5 15z'],
  counter: ['Counter', 'M12 20V5m-6 6 6-6 6 6M5 20h14'], push: ['Push', 'M12 20V5m-6 6 6-6 6 6M5 20h14'], goal: ['Kick', 'M7 3v17M17 3v17M7 12h10'],
  jump: ['Jump', 'M12 21V10m-5 5 5-5 5 5M9.500 5a2.500 2 0 1 0 5 0 2.500 2 0 1 0-5 0'], throw: ['Throw', 'M4 20c1-8 6-12 14-12m-4-4.500 4.500 4.500-4.500 4.500'],
};

export class Input {
  constructor({ pad, passL, passR, act, stage, onPause, onAny }) {
    this.keys = {}; this.touch = {}; this.taps = {}; this.enabled = false; this.usedTouch = false;
    addEventListener('keydown', e => {
      if (e.code === 'Escape' || e.code === 'KeyP') { onPause(); return; } const k = KEYS[e.code]; if (!k || !this.enabled) return; e.preventDefault(); if (!e.repeat) { this.keys[e.code] = k; this.taps[k] = true; onAny(k); }
    });
    addEventListener('keyup', e => { delete this.keys[e.code]; });
    addEventListener('blur', () => { this.keys = {}; this.touch = {}; this.paint(); });
    this.pad = pad; this.box = act.parentNode; this.btn = { passL, passR, act };
    /* Joystick. It rests in the corner; touch it there, or anywhere on the left side and it comes to your thumb.
       Pull past the rim and it follows, so you can turn back at once. */
    const base = pad.firstElementChild; this.knob = base.firstElementChild; this.base = base;
    const place = () => { const r = pad.getBoundingClientRect(); base.style.left = this.o.x - r.left + 'px'; base.style.top = this.o.y - r.top + 'px'; };
    const move = e => {
      const R = this.R, o = this.o; let dx = e.clientX - o.x, dy = e.clientY - o.y, l = Math.hypot(dx, dy); const far = l / (R * 1.25);
      if (far > 1) { o.x += dx * (1 - 1 / far); o.y += dy * (1 - 1 / far); dx /= far; dy /= far; l = R * 1.25; place(); }
      const k = Math.min(1, R / (l || 1)); this.knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; const p = l / R;
      if (p < DEAD) delete this.touch.pad; else this.touch.pad = { stick: { x: -dx / l, z: -dy / l, m: .35 + .65 * Math.min(1, (p - DEAD) / (FULL - DEAD)) } }; this.paint(); // screen left is +x on the pitch
    };
    pad.addEventListener('pointerdown', e => {
      e.preventDefault(); if (this.padId != null) return; this.usedTouch = true; try { pad.setPointerCapture(e.pointerId); } catch {} this.padId = e.pointerId;
      const r = base.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; this.R = r.width / 2; this.o = Math.hypot(e.clientX - c.x, e.clientY - c.y) < this.R * 1.1 ? c : { x: e.clientX, y: e.clientY };
      base.classList.add('held'); place(); move(e); onAny('run'); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === this.padId) move(e); });
    const up = e => { if (e.pointerId !== this.padId) return; this.padId = null; delete this.touch.pad; base.classList.remove('held'); base.style.left = base.style.top = this.knob.style.transform = ''; this.paint(); }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, up);
    for (const k of ['passL', 'passR', 'act']) { const b = this.btn[k]; b.addEventListener('pointerdown', e => { e.preventDefault(); this.usedTouch = true; this.taps[k] = true; this.touch[k] = { [k]: true }; this.paint(); onAny(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { delete this.touch[k]; this.paint(); }); }
    stage.addEventListener('contextmenu', e => e.preventDefault());
  }
  paint() { this.base.classList.toggle('on', !!this.touch.pad); for (const k of ['passL', 'passR', 'act']) this.btn[k].classList.toggle('on', !!this.touch[k]); }
  /** a = match.action(): sets the name, picture, glow and fill of the action button. defend: the pass buttons switch player instead.
      off = match.offers(): in a tackle they offload, and glow while somebody is there to take it. */
  action(a, defend = false, off = null) {
    const id = a?.id || '', c = this.btn.act, B = this.box, big = id === 'goal' || id === 'push', cls = `${a?.hot ? 'hot ' : ''}${!a || a.off ? 'off' : ''}`, fill = Math.round((a?.fill || 0) * 100);
    if (id !== this.actId) { this.actId = id; delete this.touch.act; delete this.taps.act; if (id) { c.children[1].textContent = ACTIONS[id][0]; c.querySelector('path').setAttribute('d', ACTIONS[id][1]); } if (big !== this.big) { this.big = big; B.classList.toggle('big', big); for (const k of ['passL', 'passR']) { delete this.touch[k]; delete this.taps[k]; } } this.paint(); }
    if (cls !== this.actCls) { this.actCls = cls; c.dataset.is = cls; } if (fill !== this.actFill) { this.actFill = fill; c.style.setProperty('--f', fill + '%'); }
    const say = off ? 'Offload' : defend ? 'Switch' : 'Pass'; if (say !== this.say) { this.say = say; this.btn.passL.children[1].textContent = off ? say : say + ' left'; this.btn.passR.children[1].textContent = off ? say : say + ' right'; }
    ['passL', 'passR'].forEach((k, i) => { const is = off ? off[i] ? 'hot' : 'off' : ''; if (this.btn[k].dataset.is !== is) this.btn[k].dataset.is = is; });
  }
  tap(k) { this.taps[k] = true; }
  /** state for one simulation step; quick taps are never lost between frames */
  read() {
    const s = { run: false, left: false, right: false, passL: false, passR: false, act: false }; for (const k of Object.values(this.keys)) s[k] = true; for (const t of Object.values(this.touch)) Object.assign(s, t); for (const k in this.taps) s[k] = true; this.taps = {};
    const j = s.stick; if (j) { if (j.z > .35) s.run = true; if (j.x > .42) s.left = true; else if (j.x < -.42) s.right = true; } return s;
  }
  clear() { this.keys = {}; this.touch = {}; this.taps = {}; this.paint(); }
}
