/** What the two sides wear, and how it is painted. */
import { contrast, country, numberOn, type Kit, type Nation } from '../config/nations';

export { contrast, type Kit };
export const KITS: { readonly RSA: Kit; readonly NZL: Kit } = { RSA: country('RSA').kit, NZL: country('NZL').kit };

const WHITE = '#F4F4F1', BLACK = '#17181C';
/** A colour as the eye has it: light, green to red, blue to yellow. */
function seen(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const root = (t: number): number => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const x = root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = root(0.2126 * r + 0.7152 * g + 0.0722 * b), z = root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** How different two colours look: 2 can hardly be seen, 100 is black and white. */
export function apart(a: string, b: string): number { const p = seen(a), q = seen(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
/** Nobody mistakes one shirt for the other, not even somebody who cannot tell red from green. */
export function differ(a: string, b: string): boolean { const p = seen(a), q = seen(b); return apart(a, b) >= 40 && Math.hypot(p[0] - q[0], p[2] - q[2]) >= 25; }
/** Two shirts are alike when their colours are, or when both are half one colour and half the other. */
const alike = (a: Kit, b: Kit): boolean => !differ(a.shirt, b.shirt) || a.pattern !== 'plain' && b.pattern !== 'plain' && !differ(a.shirt, b.accent) && !differ(a.accent, b.shirt);
/** The same colours the other way round: on white, or on black. */
function change({ shirt, accent }: Kit, on: string): Kit {
  const trim = [shirt, accent].sort((a, b) => contrast(b, on) - contrast(a, on))[0], own = contrast(trim, on) >= 1.6 ? trim : on === WHITE ? BLACK : WHITE;
  return { shirt: on, accent: own, pattern: 'plain', collar: own, shorts: on, socks: own, number: numberOn(on, own) };
}
/** The user's side wears its own colours. The other one changes if the shirts are too much alike. */
export function kitsFor(us: Nation, them: Nation): [Kit, Kit] {
  const ours = country(us).kit, theirs = country(them).kit;
  return [ours, [theirs, change(theirs, WHITE), change(theirs, BLACK)].find(k => !alike(ours, k)) ?? theirs];
}

/** What referees wear, the best first: colours that no grass has. */
const REFEREES = ['#F2D21F', '#F0609E', '#35B4E6', '#F57F1F', '#B9A5F0', '#F4F4F1'];
/** Whatever nobody on the pitch can take for either side. */
export function refereeKit(kits: readonly [Kit, Kit]): Kit {
  const like = (shirt: string): number => Math.min(...kits.map(k => (differ(shirt, k.shirt) ? 100 : 0) + (k.pattern === 'plain' || differ(shirt, k.accent) ? 50 : 0) + Math.min(49, apart(shirt, k.shirt) / 4)));
  // The first that is like neither shirt nor stripes, or else the one furthest from them.
  const shirt = REFEREES.find(c => like(c) >= 150) ?? REFEREES.reduce((a, b) => (like(b) > like(a) ? b : a));
  return { shirt, accent: BLACK, pattern: 'plain', collar: BLACK, shorts: BLACK, socks: BLACK, number: BLACK };
}

/** Texels along each side of a kit. */
export const KIT_SIZE = 1024;
/** Where the shirt sits in kit space: metres to kit units, matching pipeline/players.ts. */
export const SHIRT = { across: 0.25 / 0.36, bottom: 1.002, up: 0.7 / 0.635, row: 0.3 };

/** Draws the shirt, shorts and socks as a flat front and back, in `kitUv` space. */
export function drawKitLayer(kit: Kit): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = KIT_SIZE;
  const pen = canvas.getContext('2d')!;
  const row = (from: number, to: number, colour: string) => {
    pen.fillStyle = colour;
    pen.fillRect(0, (1 - to) * KIT_SIZE, KIT_SIZE, (to - from) * KIT_SIZE);
  };
  row(0.3, 1, kit.shirt); row(0.15, 0.3, kit.shorts); row(0, 0.15, kit.socks);

  for (const back of [false, true]) {
    pen.save();
    // From here on, draw in metres on the average player: x to their right, y up from the ground.
    pen.beginPath(); pen.rect(back ? KIT_SIZE / 2 : 0, 0, KIT_SIZE / 2, KIT_SIZE * (1 - SHIRT.row)); pen.clip();
    pen.setTransform((back ? 1 : -1) * SHIRT.across * KIT_SIZE, 0, 0, -SHIRT.up * KIT_SIZE,
      (back ? 0.75 : 0.25) * KIT_SIZE, (1 - SHIRT.row + SHIRT.bottom * SHIRT.up) * KIT_SIZE);
    if (kit.pattern !== 'plain') {
      pen.fillStyle = kit.accent;
      for (let i = 0; i < 6; i++) {
        if (kit.pattern === 'hoops') pen.fillRect(-0.4, 1.02 + i * 0.11, 0.8, 0.055);
        else pen.fillRect(-0.33 + i * 0.12, 1, 0.06, 0.7);
      }
      // A plain patch, so that the number can be read.
      if (back) { pen.fillStyle = kit.shirt; pen.beginPath(); pen.roundRect(-0.15, 1.155, 0.3, 0.38, 0.02); pen.fill(); }
    }
    const stroke = (width: number, colour: string, path: () => void) => {
      pen.lineWidth = width; pen.strokeStyle = colour; pen.beginPath(); path(); pen.stroke();
    };
    const seam = contrast(kit.shirt, '#000000') < 1.6 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.22)';
    for (const s of [-1, 1]) {
      stroke(0.003, seam, () => { pen.moveTo(s * 0.105, 1.63); pen.quadraticCurveTo(s * 0.165, 1.5, s * 0.2, 1.37); });
      // Cuffs, square to the arm.
      stroke(0.036, kit.accent, () => { pen.moveTo(s * 0.254, 1.345); pen.lineTo(s * 0.372, 1.463); });
    }
    stroke(0.003, seam, () => { pen.moveTo(-0.4, 1.052); pen.lineTo(0.4, 1.052); });
    // Collar.
    if (back) { pen.fillStyle = kit.collar; pen.beginPath(); pen.ellipse(0, 1.65, 0.1, 0.042, 0, 0, Math.PI * 2); pen.fill(); }
    else { pen.fillStyle = kit.collar; pen.beginPath(); pen.ellipse(0, 1.645, 0.1, 0.078, 0, 0, Math.PI * 2); pen.fill(); }
    pen.restore();
  }
  // Trim on the shorts' side, and two bands round the sock tops.
  pen.fillStyle = kit.accent;
  for (const v of [0.141, 0.125]) pen.fillRect(0, (1 - v - 0.0065) * KIT_SIZE, KIT_SIZE, 0.0065 * KIT_SIZE);
  return canvas;
}

/** The number sheet: 8 across, 3 down, starting at 1. */
export const NUMBERS = { across: 8, down: 3, width: 1024, height: 512 };

/** Draws 1 to 23 in white. Barlow Bold must be loaded first. */
export function drawNumberAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = NUMBERS.width; canvas.height = NUMBERS.height;
  const pen = canvas.getContext('2d')!, w = NUMBERS.width / NUMBERS.across, h = NUMBERS.height / NUMBERS.down;
  pen.fillStyle = '#000'; pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic';
  pen.font = '700 168px Barlow';
  for (let n = 1; n <= 23; n++) {
    const text = String(n), i = n - 1, wide = pen.measureText(text).width, squeeze = Math.min(1, (w - 12) / wide);
    pen.save();
    pen.translate((i % NUMBERS.across + 0.5) * w, (Math.floor(i / NUMBERS.across) + 0.5) * h + 59);
    pen.scale(squeeze, 1);
    pen.fillText(text, 0, 0);
    pen.restore();
  }
  return canvas;
}
