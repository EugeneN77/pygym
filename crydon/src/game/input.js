import { CONFIG } from '../config.js';

/** Keyboard, mouse (pointer lock, falling back to drag when a host forbids it) and touch. */
export class Input {
  constructor(el, on) {
    this.k = new Set(); this.el = el; this.on = on; this.x = this.z = 0; this.mouseBlock = false; this.stick = null; this.drag = null;
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,button,select')) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) on.key?.(e.code, e); this.k.add(e.code); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.mouseBlock = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => { on.any?.(); if (e.pointerType === 'touch') return this.touch(e, 'down'); if (e.button === 2) this.mouseBlock = true; if (document.pointerLockElement === el) { if (e.button === 0) on.attack?.(); return; } this.drag = { x: e.clientX, y: e.clientY, m: 0, b: e.button }; try { el.setPointerCapture(e.pointerId); const p = el.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* embedded frames may refuse: dragging still works */ } });
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return this.touch(e, 'move'); const s = CONFIG.controls.mouseSensitivity; if (document.pointerLockElement === el) on.look?.(e.movementX * s, e.movementY * s); else if (this.drag) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.m += Math.abs(dx) + Math.abs(dy); on.look?.(dx * s * 1.6, dy * s * 1.6); } });
    const up = (e) => { if (e.pointerType === 'touch') return this.touch(e, 'up'); if (e.button === 2) this.mouseBlock = false; if (this.drag && document.pointerLockElement !== el && this.drag.m < 5 && this.drag.b === 0) on.attack?.(); this.drag = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  touch(e, t) { const left = e.clientX < innerWidth * 0.45; if (t === 'down') { if (left && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else this.tl = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; } else if (t === 'move') { if (this.stick?.id === e.pointerId) { this.stick.dx = (e.clientX - this.stick.x) / 60; this.stick.dy = (e.clientY - this.stick.y) / 60; } else if (this.tl?.id === e.pointerId) { const dx = e.clientX - this.tl.x, dy = e.clientY - this.tl.y; this.tl.x = e.clientX; this.tl.y = e.clientY; this.tl.m += Math.abs(dx) + Math.abs(dy); this.on.look?.(dx * 0.006, dy * 0.006); } } else { if (this.stick?.id === e.pointerId) this.stick = null; if (this.tl?.id === e.pointerId) { if (this.tl.m < 8) this.on.attack?.(); this.tl = null; } } }
  /** Camera-relative intent for this frame. */
  read(yaw, dt) {
    const k = this.k, d = (a, b) => (k.has(a) || k.has(b) ? 1 : 0); let f = d('KeyW', 'KeyW') - d('KeyS', 'KeyS'), r = d('KeyD', 'KeyD') - d('KeyA', 'KeyA'), run = k.has('ShiftLeft') || k.has('ShiftRight'); if (this.stick) { r = Math.max(-1, Math.min(1, this.stick.dx)); f = Math.max(-1, Math.min(1, -this.stick.dy)); run = Math.hypot(this.stick.dx, this.stick.dy) > 1.1; }
    const lx = d('ArrowRight', 'ArrowRight') - d('ArrowLeft', 'ArrowLeft'), ly = d('ArrowDown', 'ArrowDown') - d('ArrowUp', 'ArrowUp'); if (lx || ly) this.on.look?.(lx * dt * 2.1, ly * dt * 1.3);
    const s = Math.sin(yaw), c = Math.cos(yaw); return { x: s * f - c * r, z: c * f + s * r, run, block: this.mouseBlock || k.has('KeyK') };
  }
}
