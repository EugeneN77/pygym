export interface Kit {
  shirt: string;
  /** Trim on cuffs, hoops or stripes. */
  accent: string;
  pattern: 'plain' | 'hoops' | 'stripes';
  collar: string;
  shorts: string;
  socks: string;
  number: string;
}

/** Fictional kits: national colours only, with no crests, sponsors or maker's marks. */
export const KITS: { RSA: Kit; NZL: Kit } = {
  RSA: { shirt: '#076A32', accent: '#FFCF48', pattern: 'plain', collar: '#FFCF48', shorts: '#F2F2EE', socks: '#076A32', number: '#FFCF48' },
  NZL: { shirt: '#111214', accent: '#F4F4F4', pattern: 'plain', collar: '#F4F4F4', shorts: '#111214', socks: '#111214', number: '#F4F4F4' },
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How far apart two colours are in brightness, 1 to 21, as the web accessibility rules define it. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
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
