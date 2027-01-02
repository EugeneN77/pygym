// Dot-matrix score display: a 5x7 font drawn as round dots.
const FONT: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '11111115151B11', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  '-': '0000001F000000', ':': '000C0C000C0C00', '.': '00000000000C0C', ',': '000000000C0408', '!': '04040404000004', '/': '00010204081000',
};
const W = 128, H = 32;
export class Dmd {
  private grid = new Uint8Array(W * H);
  private queue: { text: string; secs: number }[] = [];
  private scroll = 0;
  private last = '';
  constructor(private cv: HTMLCanvasElement) { cv.width = W * 5; cv.height = H * 5; }
  say(text: string, secs: number) { if (this.queue.length > 3) this.queue.shift(); this.queue.push({ text, secs }); }
  clear() { this.queue = []; }
  private text(s: string, x: number, y: number, k = 1) {
    for (const ch of s) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 7; r++) { const bits = parseInt(g.slice(r * 2, r * 2 + 2), 16); for (let c = 0; c < 5; c++) if (bits & (16 >> c)) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const px = x + c * k + a, py = y + r * k + b; if (px >= 0 && px < W && py >= 0 && py < H) this.grid[py * W + px] = 1; } }
      x += 6 * k;
    }
  }
  draw(dt: number, score: number, status: string, t: number) {
    this.grid.fill(0);
    const m = this.queue[0];
    if (m) { m.secs -= dt; if (m.secs <= 0) this.queue.shift(); }
    const s = score.toLocaleString('en-US'), k = s.length * 12 <= W ? 2 : 1;
    this.text(s, Math.round((W - s.length * 6 * k + k) / 2), k === 2 ? 2 : 5, k);
    const line = m ? m.text : status;
    if (line !== this.last) { this.last = line; this.scroll = 0; }
    const w = line.length * 6;
    if (!(m && Math.floor(t * 6) % 4 === 3)) {
      if (w <= W) this.text(line, Math.round((W - w) / 2), 22);
      else { this.scroll += dt * 34; const off = Math.max(0, this.scroll - 20) % (w + 30); this.text(line, 2 - Math.round(off), 22); this.text(line, 2 - Math.round(off) + w + 30, 22); }
    }
    const c = this.cv.getContext('2d')!;
    c.fillStyle = '#12081c'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    for (const on of [0, 1]) {
      c.fillStyle = on ? '#ff8f5a' : '#2b1638'; c.beginPath();
      for (let i = 0; i < W * H; i++) if (this.grid[i] === on) { const x = (i % W) * 5 + 2.5, y = Math.floor(i / W) * 5 + 2.5; c.moveTo(x + 2, y); c.arc(x, y, on ? 2.1 : 1.5, 0, 7); }
      c.fill();
    }
  }
}
