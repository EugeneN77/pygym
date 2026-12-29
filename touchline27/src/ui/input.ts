/** The player's thumbs: a stick that appears under the left one, and buttons under the right one that change with the play. On a computer: W A S D, Space, Q, E, F, and Z and C. */
import type { ButtonId, Buttons, Input, Press } from '../sim/types';
import { el } from './theme';

export const LABELS: Record<ButtonId, string> = {
  kickOff: 'Kick off', passL: 'Pass left', passR: 'Pass right', skipL: 'Skip left', skipR: 'Skip right', kick: 'Kick', offloadL: 'Offload left', offloadR: 'Offload right',
  tackle: 'Tackle', intercept: 'Intercept', switch: 'Switch', catch: 'Catch', secure: 'Secure', steal: 'Steal', convert: 'Convert', drive: 'Drive', jump: 'Jump',
  penaltyTap: 'Tap', penaltyTouch: 'Touch', penaltyPosts: 'Posts', shoot: 'Shoot', dropGoal: 'Drop goal', shootDrop: 'Shoot', kickOut: 'Kick out', skipReview: 'Skip',
};
const PRESSES: readonly Press[] = ['main', 'left', 'right', 'read', 'skipL', 'skipR'];
const KEYS: Record<string, Press> = { Space: 'main', KeyQ: 'left', KeyE: 'right', KeyF: 'read', KeyG: 'read', KeyZ: 'skipL', KeyC: 'skipR' };
/** The shapes: a ball for what you do with your body, arrows for the way a pass goes, with two heads if it skips somebody, and a plain one for reading the other side's ball. Width, height and outline. */
const ARROW = 'M3 38 24 8Q28 3 34 3H94Q102 3 102 11V65Q102 73 94 73H34Q28 73 24 68Z', TWICE = 'M3 28 19 6Q22 3 27 3H95Q102 3 102 10V46Q102 53 95 53H27Q22 53 19 50ZM30 14 20 28 30 42';
export const SHAPES: Record<Press, readonly [number, number, string]> = {
  main: [136, 88, 'M3 44C8 20 36 3 68 3S128 20 133 44C128 68 100 85 68 85S8 68 3 44Z'], left: [104, 76, ARROW], right: [104, 76, ARROW], read: [104, 76, 'M20 3H84Q101 3 101 38T84 73H20Q3 73 3 38T20 3Z'],
  skipL: [104, 56, TWICE], skipR: [104, 56, TWICE],
};
/** What a button looks like that is not what others in its place are: whom one plays with goes to neither side. */
const PLAIN: Partial<Record<ButtonId, Press>> = { switch: 'read' };
export const outlineOf = (press: Press, id: ButtonId | null): string => SHAPES[id && PLAIN[id] || press][2];

/** How far the thumb may go, in the page's pixels: 8 mm. */
const RADIUS = 52, DEAD = 0.12;
/** The stick belongs to the left part of the screen. A press may miss a button by half the space between two of them. */
const STICK_SIDE = 0.45, NEAR = 7;
/** When a thumb goes this many times too far, the stick comes along, so that the way back is never long. */
const DRAG = 1.5;

/** What a thumb that has moved by `dx` and `dy` pixels (down is positive) asks for. The middle 12% does nothing. */
export function stickFrom(dx: number, dy: number, radius: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  const far = Math.sqrt(dx * dx + dy * dy), share = Math.min(1, Math.max(0, (far / radius - DEAD) / (1 - DEAD)));
  out.x = share === 0 ? 0 : dx / far * share; out.y = share === 0 ? 0 : -dy / far * share;
  return out;
}

/** What these keys ask for, by their place on the keyboard, whatever is printed on them. */
export function keysHeld(codes: Iterable<string>): Input {
  const now: Input = { x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false };
  for (const code of codes) {
    if (code === 'KeyD') now.x++; else if (code === 'KeyA') now.x--; else if (code === 'KeyW') now.y++; else if (code === 'KeyS') now.y--;
    else if (KEYS[code]) now[KEYS[code]] = true;
  }
  if (now.x !== 0 && now.y !== 0) { now.x *= Math.SQRT1_2; now.y *= Math.SQRT1_2; }
  return now;
}

export interface Controls {
  /** What the player asks for now. Call it once for every step of the match: a tap shorter than a step still counts for one. */
  read(): Input;
  show(buttons: Buttons): void;
  /** Lets go of everything. */
  reset(): void;
  dispose(): void;
}

export function createInput(root: HTMLElement): Controls {
  const layer = el('div', 'controls'), ring = el('div', 'stick'), knob = el('i'), out: Input = { x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false };
  ring.append(knob); layer.append(ring);
  const cluster = el('div', 'buttons'); layer.append(cluster);
  const slots = PRESSES.map(press => {
    const [width, height, shape] = SHAPES[press], face = el('div', press), label = el('span'); face.hidden = true;
    face.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><path d="${shape}"/></svg>`; face.append(label); cluster.append(face);
    // `finger` is the one that holds it, and `fresh` a press that nobody has read yet.
    return { press, face, label, path: face.querySelector('path')!, id: null as ButtonId | null, enabled: true, finger: -1, fresh: false };
  });
  root.append(layer);

  const keys = new Set<string>(), move = { x: 0, y: 0 }; let thumb = -1, fromX = 0, fromY = 0, typed = keysHeld(keys);
  const place = (x: number, y: number): void => { knob.style.transform = `translate(${x}px, ${y}px)`; };
  const steer = (x: number, y: number): void => {
    let dx = x - fromX, dy = y - fromY; const far = Math.sqrt(dx * dx + dy * dy);
    if (far > RADIUS * DRAG) { const over = 1 - RADIUS * DRAG / far; fromX += dx * over; fromY += dy * over; dx = x - fromX; dy = y - fromY; ring.style.transform = `translate(${fromX}px, ${fromY}px)`; }
    stickFrom(dx, dy, RADIUS, move); const shown = Math.min(1, RADIUS / Math.max(1, far)); place(dx * shown, dy * shown);
  };
  const letGo = (): void => { thumb = -1; move.x = move.y = 0; delete ring.dataset.held; ring.style.transform = ''; place(0, 0); };

  const down = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const { left, top, width } = layer.getBoundingClientRect(), x = e.clientX - left, y = e.clientY - top;
    if (x <= width * STICK_SIDE) {
      if (thumb >= 0) return;
      thumb = e.pointerId; fromX = x; fromY = y; ring.dataset.held = ''; ring.style.transform = `translate(${x}px, ${y}px)`; place(0, 0);
    } else {
      const hit = slots.find(s => { if (s.id === null) return false; const r = s.face.getBoundingClientRect(); return e.clientX >= r.left - NEAR && e.clientX <= r.right + NEAR && e.clientY >= r.top - NEAR && e.clientY <= r.bottom + NEAR; });
      if (!hit || hit.finger >= 0) return;
      hit.finger = e.pointerId; hit.fresh = true; hit.face.dataset.held = '';
    }
    layer.setPointerCapture(e.pointerId);
  };
  const moved = (e: PointerEvent): void => { if (e.pointerId !== thumb) return; const { left, top } = layer.getBoundingClientRect(); steer(e.clientX - left, e.clientY - top); };
  const up = (e: PointerEvent): void => {
    if (e.pointerId === thumb) letGo();
    for (const s of slots) if (s.finger === e.pointerId) { s.finger = -1; delete s.face.dataset.held; }
  };
  const reset = (): void => { letGo(); keys.clear(); typed = keysHeld(keys); for (const s of slots) { s.finger = -1; s.fresh = false; delete s.face.dataset.held; } };

  const stop = new AbortController(), on = { signal: stop.signal };
  layer.addEventListener('pointerdown', down, on); layer.addEventListener('pointermove', moved, on);
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) layer.addEventListener(end, up, on);
  layer.addEventListener('contextmenu', e => e.preventDefault(), on);
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
    const press = KEYS[e.code]; if (press && !keys.has(e.code)) slots.find(s => s.press === press)!.fresh = true;
    keys.add(e.code); typed = keysHeld(keys);
  }, on);
  addEventListener('keyup', e => { keys.delete(e.code); typed = keysHeld(keys); }, on);
  addEventListener('blur', reset, on); addEventListener('pagehide', reset, on);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, on);

  return {
    read() {
      const steered = thumb >= 0; out.x = steered ? move.x : typed.x; out.y = steered ? move.y : typed.y;
      for (const s of slots) { out[s.press] = s.finger >= 0 || s.fresh || typed[s.press]; s.fresh = false; }
      return out;
    },
    show(buttons) {
      for (const s of slots) {
        const now = buttons[s.press], id = now?.id ?? null, enabled = now?.enabled ?? true;
        if (id !== s.id) { s.id = id; s.face.hidden = id === null; if (id) { s.label.textContent = LABELS[id]; s.path.setAttribute('d', outlineOf(s.press, id)); s.face.toggleAttribute('data-plain', id in PLAIN); } }
        if (enabled !== s.enabled) { s.enabled = enabled; s.face.toggleAttribute('data-off', !enabled); }
      }
    },
    reset,
    dispose() { stop.abort(); layer.remove(); },
  };
}
