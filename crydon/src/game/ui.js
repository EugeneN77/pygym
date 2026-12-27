import { CONFIG } from '../config.js';
import { STATES } from '../hero/hero.js';

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const KEYS = [['W A S D', 'move'], ['Shift', 'run'], ['Mouse / arrows', 'look'], ['Click / J', 'attack, chain x3'], ['Right-click / K', 'block'], ['Space', 'roll'], ['E', 'kindle'], ['1 - 5', 'vantage points'], ['0', 'back to play'], ['R', 'new seed'], ['Tab', 'settings'], ['M', 'sound']];

/** Title card, vigil counter, prompts, settings drawer. Plain DOM, no framework. */
export class UI {
  constructor(api) {
    this.api = api; const r = (this.el = document.getElementById('ui'));
    this.load = h('div', { className: 'load' }, h('i')); this.bar = this.load.firstChild; this.status = h('p', { className: 'status' });
    this.begin = h('button', { className: 'begin', textContent: 'Enter', onclick: () => api.begin() }); this.begin.hidden = true;
    this.title = h('section', { className: 'title' }, h('h1', { textContent: 'Crydon' }), h('p', { textContent: 'The towers fell, the jungle came, and five vigil fires went cold. Relight them.' }), this.load, this.status, this.begin);
    this.keys = h('dl', { className: 'keys' }, ...KEYS.flatMap(([k, v]) => [h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v }))]));
    this.marks = h('div', { className: 'marks', ariaLabel: 'Vigil fires lit' }); this.prompt = h('div', { className: 'prompt' }); this.caption = h('div', { className: 'caption' }); this.stats = h('pre', { className: 'stats', hidden: true });
    this.panel = h('aside', { className: 'panel', hidden: true }); this.gear = h('button', { className: 'gear', textContent: 'Settings', onclick: () => this.toggle() }); this.buildPanel(); r.append(this.title, this.keys, this.marks, this.prompt, this.caption, this.stats, this.panel, this.gear);
  }
  buildPanel() {
    const live = (label, o, k, min, max, step, rebuild) => { const out = h('output', { textContent: o[k] }), i = h('input', { type: 'range', min, max, step, value: o[k], oninput: () => { o[k] = +i.value; out.textContent = i.value; if (rebuild) this.dirty.hidden = false; } }); return h('label', {}, h('span', { textContent: label }), i, out); }; const C = CONFIG;
    this.seed = h('input', { type: 'number', value: C.seed, onchange: () => { C.seed = Math.max(1, Math.floor(+this.seed.value) || 1); this.api.rebuild(); } }); this.dirty = h('p', { className: 'dirty', textContent: 'Changed values apply when you rebuild.', hidden: true });
    this.panel.append(h('h2', { textContent: 'World' }), h('label', {}, h('span', { textContent: 'Seed' }), this.seed), live('Nave height', C.cathedral, 'naveHeight', 30, 50, 1, true), live('Bays', C.cathedral, 'bays', 5, 10, 1, true), live('Tower height', C.cathedral, 'towerHeight', 44, 72, 1, true), live('Ruin', C.cathedral, 'ruin', 0, 0.9, 0.02, true), live('Flood depth', C.water, 'floodDepth', 0.1, 1.2, 0.02, true), live('Hero height', C.hero, 'height', 1.6, 2.4, 0.02, true), this.dirty, h('div', { className: 'row' }, h('button', { textContent: 'Rebuild', onclick: () => this.api.rebuild() }), h('button', { textContent: 'New seed', onclick: () => this.api.reseed() })),
      h('h2', { textContent: 'Atmosphere' }), live('Rain', C.weather, 'rain', 0, 1, 0.05), live('Wind', C.weather, 'windStrength', 0, 14, 0.5), live('Fog', C.fog, 'density', 0, 0.035, 0.0005), live('Light shafts', C.fog, 'shafts', 0, 2.5, 0.05), live('Exposure', C.light, 'exposure', 0.5, 2.2, 0.02), live('Cape stiffness', C.cape, 'stiffness', 0.3, 1, 0.02), live('Animation speed', C.animation, 'speed', 0.1, 1.6, 0.05),
      h('h2', { textContent: 'Animation' }), h('div', { className: 'states' }, ...STATES.map((s) => h('button', { textContent: s, onclick: () => this.api.demo(s) })), h('button', { textContent: 'Play all', onclick: () => this.api.demo('*') }), h('button', { textContent: 'Stop', onclick: () => this.api.demo(null) })), h('div', { className: 'row' }, h('button', { textContent: 'Performance stats', onclick: () => { this.stats.hidden = !this.stats.hidden; } })));
  }
  toggle(v = this.panel.hidden) { this.panel.hidden = !v; if (v) document.exitPointerLock?.(); }
  progress(t, k) { this.status.textContent = t; this.bar.style.transform = `scaleX(${k})`; }
  ready() { this.load.hidden = true; this.status.textContent = ''; this.begin.hidden = false; this.begin.focus({ preventScroll: true }); }
  enter() { document.body.classList.add('playing'); this.title.classList.add('gone'); setTimeout(() => document.body.classList.add('quiet'), 14000); }
  say(t, big = false, ms = 3800) { this.caption.textContent = t; this.caption.className = `caption on${big ? ' big' : ''}`; clearTimeout(this.ct); this.ct = setTimeout(() => { this.caption.className = 'caption'; }, ms); }
  setPrompt(t) { if (this.pt === t) return; this.pt = t; this.prompt.textContent = t ?? ''; this.prompt.classList.toggle('on', !!t); }
  setMarks(n, lit) { if (this.mk === n * 100 + lit) return; this.mk = n * 100 + lit; this.marks.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { className: i < lit ? 'lit' : '' }))); }
}
