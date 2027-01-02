import { flipSound, muted, play, rolling, setMuted, unlock, wallHit } from './audio';
import { Dmd } from './dmd';
import { RANKS, Rules } from './rules';
import { Sim } from './sim';
import { View } from './view/scene';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const store = { get: () => { try { return Number(localStorage.getItem('nova-drift-best')) || 0; } catch { return 0; } }, set: (n: number) => { try { localStorage.setItem('nova-drift-best', String(n)); } catch { /* private mode */ } } };

async function main() {
  await Promise.race([document.fonts.load('italic 800 40px "Saira Condensed"').then(() => document.fonts.load('800 40px "Saira Condensed"')), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  const view = new View($<HTMLCanvasElement>('view')), dmd = new Dmd($<HTMLCanvasElement>('dmd')), sim = await Sim.create(), rules = new Rules();
  let paused = false, charge = -1, queue: boolean[] = [], autoWait = 0, best = store.get();

  const layout = () => {
    const w = innerWidth, h = innerHeight, side = w / h >= 1.35, pads = $('pads').offsetHeight;
    view.resize(w, h, side ? { l: Math.min(340, w * 0.26), r: Math.min(340, Math.max(10, w - Math.min(340, w * 0.26) - h * 0.84)), t: 0, b: pads } : { l: 0, r: 0, t: $('hud').offsetHeight, b: pads });
  };
  addEventListener('resize', layout);
  new ResizeObserver(layout).observe($('hud'));
  layout();

  const pause = (on: boolean) => { paused = on && rules.playing; $('b-pause').textContent = paused ? 'Resume' : 'Pause'; if (paused) { sim.left = sim.right = false; charge = -1; rolling(0); } };
  const flip = (side: 0 | 1, on: boolean) => { if (paused) return; if (on && rules.playing && !(side ? sim.right : sim.left)) rules.flip(side); if (side) sim.right = on && rules.playing; else sim.left = on && rules.playing; };
  const pull = (on: boolean) => { if (on) { if (charge < 0 && !paused && rules.playing && sim.ready) charge = 0; } else if (charge >= 0) { sim.launch(charge); charge = -1; } };
  const nudge = (dx: number) => { if (paused || !rules.playing || !rules.inField) return; if (rules.nudge()) { sim.nudge(dx, 7); view.kick(0.6); } };
  const mute = () => { setMuted(!muted); $('b-mute').textContent = muted ? 'Unmute' : 'Mute'; };
  const camera = () => { view.mode = (view.mode + 1) % 3; layout(); };
  const start = () => { if ($<HTMLButtonElement>('start').disabled || $('card').hidden) return; unlock(); $('card').hidden = true; sim.clear(); queue = []; dmd.clear(); rules.newGame(); ($('start') as HTMLElement).blur(); };

  const keys: Record<string, (on: boolean) => void> = {
    KeyZ: (d) => flip(0, d), ArrowLeft: (d) => flip(0, d), ShiftLeft: (d) => flip(0, d), Slash: (d) => flip(1, d), ArrowRight: (d) => flip(1, d), ShiftRight: (d) => flip(1, d),
    Space: pull, ArrowDown: pull, KeyX: (d) => d && nudge(7), ArrowUp: (d) => d && nudge(0), Period: (d) => d && nudge(-7),
    KeyC: (d) => d && camera(), KeyM: (d) => d && mute(), KeyP: (d) => d && pause(!paused),
  };
  const key = (e: KeyboardEvent, on: boolean) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$('card').hidden) { if (on && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); start(); } return; }
    const k = keys[e.code]; if (!k) return; e.preventDefault(); if (!e.repeat) k(on);
  };
  addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false));
  const hold = (el: HTMLElement, f: (on: boolean) => void) => { el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); f(true); }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => f(false)); };
  hold($('p-left'), (d) => flip(0, d)); hold($('p-right'), (d) => flip(1, d)); hold($('go'), pull); hold($('p-nudge'), (d) => d && nudge(Math.random() < 0.5 ? -6 : 6));
  // Touching the table itself also works the flippers.
  const touches = new Map<number, 0 | 1>();
  $('view').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; const s = e.clientX > innerWidth / 2 ? 1 : 0; touches.set(e.pointerId, s); flip(s, true); });
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => { const s = touches.get(e.pointerId); if (s !== undefined) { touches.delete(e.pointerId); flip(s, false); } });
  $('start').addEventListener('click', start);
  for (const [id, f] of [['b-view', camera], ['b-mute', mute], ['b-pause', () => pause(!paused)]] as const) $(id).addEventListener('click', () => { f(); $(id).blur(); });
  addEventListener('blur', () => { sim.left = sim.right = false; charge = -1; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  const text = (id: string, s: string) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
  const title = (s: string) => s[0] + s.slice(1).toLowerCase();
  let last = performance.now(), t = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (!paused) {
      if (charge >= 0) charge = Math.min(1, charge + dt / 0.9);
      view.pull += (Math.max(0, charge) - view.pull) * Math.min(1, dt * 30);
      sim.dead = rules.tilted;
      if (queue.length && !sim.balls.some((b) => b.lane)) { const auto = queue.shift()!; sim.addBall(); autoWait = auto ? 0.7 : 0; }
      if (autoWait > 0 && (autoWait -= dt) <= 0 && !sim.launch(0.85)) autoWait = 0.1;
      rules.tick(dt);
      let v = 0; for (const b of sim.balls) if (!b.hole) { const q = b.body.linvel(); v = Math.max(v, Math.hypot(q.x, q.y)); }
      rolling(v);
      for (const e of sim.update(dt)) { rules.handle(e); view.event(e); if (e.t === 'flip') flipSound(); if (e.t === 'wall') wallHit(e.v); }
      for (const f of rules.fx.splice(0)) {
        if (f.t === 'msg') { dmd.say(f.text, f.secs); text('live', f.text); }
        else if (f.t === 'sound') play(f.s);
        else if (f.t === 'serve') queue.push(f.auto);
        else if (f.t === 'celebrate') view.flyBy(f.big);
        else { sim.left = sim.right = false; rolling(0); const record = rules.score > best; if (record) { best = rules.score; store.set(best); } setTimeout(() => { text('c-title', record ? 'New best score' : 'Game over'); text('c-text', `${rules.score.toLocaleString('en-US')} points. Rank reached: ${title(RANKS[rules.rank])}.`); text('start', 'Play again'); $('card').hidden = false; }, 1800); }
      }
    }
    dmd.draw(dt, rules.score, paused ? 'PAUSED' : rules.status, t);
    text('s-ball', `${rules.ball} of ${rules.balls}${rules.extra ? ` +${rules.extra}` : ''}`); text('s-rank', title(RANKS[rules.rank])); text('s-mult', `${rules.multiplier}x`); text('s-best', Math.max(best, rules.score).toLocaleString('en-US'));
    view.frame(paused ? 0 : dt, t, sim, rules);
  };
  (window as unknown as { nova: object }).nova = { sim, rules, view };
  requestAnimationFrame(loop);
  await view.loadModels((f) => text('start', `Loading ${Math.round(f * 100)}%`));
  text('start', 'Start game'); $<HTMLButtonElement>('start').disabled = false;
}
main().catch((e) => { console.error(e); $('c-text').textContent = 'The table could not start. It needs a browser with WebGL and WebAssembly.'; $('start').textContent = 'Not available'; });
